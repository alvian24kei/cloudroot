// Cloudroot's rules, in one place: the state machine (title, play, pause, win, game over),
// mining and placing, glowseed planting, the crumble, the clock, the score and the loop.
// Voxel geometry is rebuilt only for the chunks a change marked dirty.

import * as THREE from '../vendor/three.module.min.js';
import { WORLD, BLOCK, BLOCKS, PLACEABLE, PLAYER } from './config.js';
import { World } from './world.js';
import { View } from './render.js';
import { buildChunk, buildFlowerGeometry } from './mesher.js';
import { Player } from './player.js';
import { Input } from './input.js';
import { Sound } from './audio.js';
import { Particles } from './particles.js';
import { Crumble } from './crumble.js';
import { Roots } from './roots.js';
import { Hud } from './hud.js';
import { Screens } from './screens.js';
import { createAtlasCanvas } from './textures.js';
import { makeRng } from './random.js';

const CHIP_COLORS = {
  [BLOCK.GRASS]: 0x7fc665,
  [BLOCK.DIRT]: 0x9a704c,
  [BLOCK.STONE]: 0x9ba0ab,
  [BLOCK.PLANKS]: 0xc69a62,
  [BLOCK.CRYSTAL]: 0x8ff3e8,
  [BLOCK.LEAVES]: 0x3f9450,
  [BLOCK.ROOT]: 0xe8cd9c,
};

export class Game {
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.seed = options.seed ?? WORLD.seed;
    this.shot = options.shot ?? null;
    this.view = new View(canvas);
    this.input = new Input(canvas);
    this.sound = new Sound();
    this.screens = new Screens();
    this.hud = new Hud(createAtlasCanvas());
    this.floraGroup = new THREE.Group();
    this.view.scene.add(this.floraGroup);
    this.chunks = new Map();
    this.particles = new Particles(this.view.scene);
    this.flowerMesh = null;
    this.frozen = false;

    const edges = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.004, 1.004, 1.004));
    this.highlight = new THREE.LineSegments(edges, new THREE.LineBasicMaterial({ color: 0xeafcff, transparent: true, opacity: 0.6 }));
    this.highlight.visible = false;
    this.view.scene.add(this.highlight);

    this.state = 'title';
    this.time = 0;
    this.selected = 0;
    this.reset(this.seed);
    this.bindUi();
    this.bindPointer();
    this.hud.setVisible(false);
    this.screens.show('title');
  }

  // ---------------------------------------------------------------- setup

  reset(seed) {
    this.seed = seed;
    this.rng = makeRng(seed * 104729 + 29);
    this.rngFn = () => this.rng.next();

    for (const entry of this.chunks.values()) this.removeChunkMesh(entry);
    this.chunks.clear();
    this.floraGroup.clear();

    this.particles.clear();
    this.world = new World(seed);
    this.crumble = new Crumble(this.world, {
      onBreak: (candidate, block) => this.onCrumbled(candidate, block),
      onStage: () => {},
    });
    this.roots = new Roots(this.world, this.floraGroup, this.sound, (fresh) => this.onRooted(fresh));
    this.player = new Player(this.world);

    const top = this.world.topSolid(WORLD.sx / 2, WORLD.sz / 2);
    this.player.placeAt(WORLD.sx / 2 + 0.5, Math.max(top + 1.02, 2), WORLD.sz / 2 + 0.5);
    this.player.yaw = Math.PI * 0.25;
    this.player.pitch = -0.12;

    this.crystals = 0;
    this.seeds = 2;
    this.anchored = 0;
    this.stabilized = false;
    this.time = 0;
    this.selected = 0;
    this.miningCooldown = 0;
    this.lastTarget = null;

    this.rebuildAllChunks();
    this.rebuildFlowers();
    this.view.setIntegrity(this.world.integrity());
    this.syncCamera();
  }

  bindUi() {
    this.screens.on('start-button', () => this.begin());
    this.screens.on('resume-button', () => this.resume());
    this.screens.on('pause-restart', () => this.restart());
    this.screens.on('win-continue', () => this.endless());
    this.screens.on('win-restart', () => this.restart());
    this.screens.on('end-restart', () => this.restart());
  }

  bindPointer() {
    this.canvas.addEventListener('click', () => {
      if (this.state === 'play' && !this.shot && document.pointerLockElement !== this.canvas) {
        this.canvas.requestPointerLock?.();
      }
    });
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === this.canvas;
      if (!this.locked && this.state === 'play' && !this.shot) this.pause();
    });
    this.input.onMine = () => {
      if (this.state === 'play' && this.miningCooldown <= 0) {
        this.mine();
        this.miningCooldown = 0.24;
      }
    };
    this.input.onPlace = () => {
      if (this.state === 'play') this.place();
    };
  }

  // ---------------------------------------------------------------- state

  begin() {
    this.sound.ensure();
    this.state = 'play';
    this.screens.hideAll();
    this.hud.setVisible(true);
    if (!this.shot) this.canvas.requestPointerLock?.();
    this.hud.toast('Root the ground before the rim gives way');
  }

  pause() {
    if (this.state !== 'play') return;
    this.state = 'pause';
    // Keys pressed while paused must not fire the moment play resumes.
    this.input.endFrame();
    this.screens.show('pause');
  }

  resume() {
    if (this.state !== 'pause') return;
    this.state = 'play';
    this.screens.hideAll();
    if (!this.shot) this.canvas.requestPointerLock?.();
  }

  endless() {
    this.state = 'play';
    this.screens.hideAll();
    this.hud.setVisible(true);
    if (!this.shot) this.canvas.requestPointerLock?.();
    this.hud.toast('Endless: keep anchoring what is left');
  }

  restart() {
    this.reset(this.seed);
    this.state = 'play';
    this.screens.hideAll();
    this.hud.setVisible(true);
    if (!this.shot) this.canvas.requestPointerLock?.();
    this.hud.toast('A new island, same story');
  }

  endRun(reasonStyle) {
    this.state = 'end';
    this.hud.setVisible(false);
    this.screens.fillEnd({
      title: reasonStyle === 'fall' ? 'You fell into the sky' : 'The island is gone',
      reason: reasonStyle === 'fall' ? 'Gravity kept its promise.' : 'The rim ate the last block.',
      score: this.score(),
      crystals: this.crystals,
      anchored: this.anchored,
      time: formatTime(this.time),
    });
    this.screens.show('end');
    document.exitPointerLock?.();
    this.sound.lose();
  }

  win() {
    this.stabilized = true;
    this.state = 'win';
    this.screens.fillWin({ score: this.score(), anchored: this.anchored, time: formatTime(this.time) });
    this.screens.show('win');
    document.exitPointerLock?.();
    this.sound.win();
  }

  score() {
    return this.crystals * 10 + this.anchored;
  }

  // ---------------------------------------------------------------- input

  look() {
    if (document.pointerLockElement !== this.canvas) return;
    const { dx, dy } = this.input.consumeMouse();
    this.player.yaw -= dx * 0.0022;
    this.player.pitch = Math.max(-1.5, Math.min(1.5, this.player.pitch - dy * 0.0022));
  }

  handleKeys() {
    if (this.input.consume('KeyR')) {
      this.restart();
      return;
    }
    if (this.state !== 'play') return;

    if (this.input.consume('KeyP') || this.input.consume('Escape')) {
      this.pause();
      return;
    }
    for (let i = 0; i < PLACEABLE.length; i += 1) {
      if (this.input.consume(`Digit${i + 1}`)) this.selected = i;
    }
    const wheel = this.input.consumeWheel();
    if (wheel !== 0) {
      this.selected = (this.selected + (wheel > 0 ? 1 : -1) + PLACEABLE.length) % PLACEABLE.length;
    }
    if (this.input.consume('KeyE')) this.plant();
  }

  // ---------------------------------------------------------------- actions

  lookDirection() {
    const cos = Math.cos(this.player.pitch);
    return { x: -Math.sin(this.player.yaw) * cos, y: Math.sin(this.player.pitch), z: -Math.cos(this.player.yaw) * cos };
  }

  // Voxel DDA: walks the grid face by face and returns the first block the crosshair meets.
  raycast(maxDistance = PLAYER.reach) {
    const eye = this.player.eye();
    const dir = this.lookDirection();
    let x = Math.floor(eye.x);
    let y = Math.floor(eye.y);
    let z = Math.floor(eye.z);
    const stepX = Math.sign(dir.x);
    const stepY = Math.sign(dir.y);
    const stepZ = Math.sign(dir.z);
    const invX = dir.x === 0 ? Infinity : Math.abs(1 / dir.x);
    const invY = dir.y === 0 ? Infinity : Math.abs(1 / dir.y);
    const invZ = dir.z === 0 ? Infinity : Math.abs(1 / dir.z);
    let tMaxX = dir.x === 0 ? Infinity : ((stepX > 0 ? x + 1 - eye.x : eye.x - x) * invX);
    let tMaxY = dir.y === 0 ? Infinity : ((stepY > 0 ? y + 1 - eye.y : eye.y - y) * invY);
    let tMaxZ = dir.z === 0 ? Infinity : ((stepZ > 0 ? z + 1 - eye.z : eye.z - z) * invZ);
    let nx = 0;
    let ny = 0;
    let nz = 0;

    for (let guard = 0; guard < 128; guard += 1) {
      if (this.world.inside(x, y, z)) {
        const block = this.world.get(x, y, z);
        if (block !== BLOCK.AIR) return { x, y, z, block, nx, ny, nz };
      }
      if (tMaxX < tMaxY && tMaxX < tMaxZ) {
        if (tMaxX > maxDistance) break;
        x += stepX;
        tMaxX += invX;
        nx = -stepX; ny = 0; nz = 0;
      } else if (tMaxY < tMaxZ) {
        if (tMaxY > maxDistance) break;
        y += stepY;
        tMaxY += invY;
        nx = 0; ny = -stepY; nz = 0;
      } else {
        if (tMaxZ > maxDistance) break;
        z += stepZ;
        tMaxZ += invZ;
        nx = 0; ny = 0; nz = -stepZ;
      }
    }
    return null;
  }

  mine() {
    const hit = this.raycast();
    if (!hit) return;
    if (hit.block === BLOCK.FLOWER) {
      this.world.set(hit.x, hit.y, hit.z, BLOCK.AIR);
      this.seeds += 2;
      this.sound.seed();
      this.rebuildFlowers();
      this.hud.toast('Glowseed harvested');
      return;
    }
    const block = hit.block;
    this.world.set(hit.x, hit.y, hit.z, BLOCK.AIR);
    this.particles.spawn(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5, CHIP_COLORS[block] ?? 0xffffff, { count: 9, rng: this.rngFn });
    this.crumble.disturb(hit.x, hit.y, hit.z);
    if (block === BLOCK.CRYSTAL) {
      this.crystals += 1;
      this.sound.crystal();
      this.hud.toast(`Crystal ${this.crystals} / ${WORLD.crystalsToWin}`);
    } else {
      this.sound.mine();
    }
    this.rebuildDirtyChunks();
  }

  place() {
    const hit = this.raycast();
    if (!hit) return;
    const x = hit.x + hit.nx;
    const y = hit.y + hit.ny;
    const z = hit.z + hit.nz;
    if (!this.world.inside(x, y, z)) return;
    if (this.world.get(x, y, z) !== BLOCK.AIR) return;
    if (this.overlapsPlayer(x, y, z)) return;
    this.world.set(x, y, z, PLACEABLE[this.selected]);
    this.particles.spawn(x + 0.5, y + 0.5, z + 0.5, CHIP_COLORS[PLACEABLE[this.selected]], { count: 4, rng: this.rngFn, speed: 1.4 });
    this.sound.place();
    this.rebuildDirtyChunks();
  }

  plant() {
    if (this.seeds <= 0) {
      this.hud.toast('No glowseeds — break a crystal flower');
      return;
    }
    const hit = this.raycast();
    if (!hit) {
      this.hud.toast('Aim at bare turf');
      return;
    }
    const sprout = this.roots.plant(hit.x + hit.nx, hit.y + hit.ny, hit.z + hit.nz);
    if (!sprout) {
      this.hud.toast('Glowseeds take root in turf only');
      return;
    }
    this.seeds -= 1;
    this.sound.seed();
    this.hud.toast('Glowseed planted — twenty seconds');
  }

  overlapsPlayer(bx, by, bz) {
    const p = this.player.position;
    const half = PLAYER.half;
    return bx + 1 > p.x - half && bx < p.x + half
      && by + 1 > p.y && by < p.y + PLAYER.height
      && bz + 1 > p.z - half && bz < p.z + half;
  }

  onRooted(fresh) {
    this.anchored += fresh;
    this.crumble.rebuild();
    this.rebuildDirtyChunks();
    this.hud.toast(`${fresh} blocks anchored`);
  }

  onCrumbled(candidate, removed) {
    for (const cell of removed.slice(0, 6)) {
      this.particles.spawn(cell.x + 0.5, cell.y + 0.5, cell.z + 0.5, CHIP_COLORS[cell.block] ?? 0xcccccc, {
        count: 3,
        rng: this.rngFn,
        speed: 1.5,
        gravity: 13,
        life: 1.9,
        rise: 0.35,
        spread: 0.55,
      });
    }
    this.sound.crumble();
  }

  // ---------------------------------------------------------------- chunks

  // A chunk that the crumble has emptied has no solid mesh (and a glow shell may outlive it),
  // so both halves are optional here; restart would throw otherwise.
  removeChunkMesh(entry) {
    if (entry.solid) {
      this.view.worldGroup.remove(entry.solid);
      entry.solid.geometry.dispose();
      entry.solid = null;
    }
    if (entry.glow) {
      this.view.worldGroup.remove(entry.glow);
      entry.glow.geometry.dispose();
      entry.glow = null;
    }
  }

  rebuildAllChunks() {
    const size = WORLD.chunk;
    for (let cx = 0; cx < Math.ceil(WORLD.sx / size); cx += 1) {
      for (let cz = 0; cz < Math.ceil(WORLD.sz / size); cz += 1) {
        this.rebuildChunk(cx, cz);
      }
    }
    this.rebuildFlowers();
    this.world.dirty.clear();
  }

  rebuildChunk(cx, cz) {
    const key = `${cx},${cz}`;
    const previous = this.chunks.get(key);
    if (previous) this.removeChunkMesh(previous);
    const { solid, glow } = buildChunk(this.world, cx, cz);
    const entry = { solid: null, glow: null };
    if (solid) {
      entry.solid = new THREE.Mesh(solid, this.view.terrainMaterial);
      entry.solid.matrixAutoUpdate = false;
      entry.solid.updateMatrix();
      this.view.worldGroup.add(entry.solid);
    }
    if (glow) {
      entry.glow = new THREE.Mesh(glow, this.view.glowMaterial);
      entry.glow.matrixAutoUpdate = false;
      entry.glow.updateMatrix();
      entry.glow.renderOrder = 2;
      this.view.worldGroup.add(entry.glow);
    }
    this.chunks.set(key, entry);
  }

  rebuildDirtyChunks() {
    if (this.world.dirty.size === 0) return;
    const pending = [...this.world.dirty];
    this.world.dirty.clear();
    for (const key of pending) {
      const [cx, cz] = key.split(',').map(Number);
      this.rebuildChunk(cx, cz);
    }
  }

  rebuildFlowers() {
    if (this.flowerMesh) {
      this.floraGroup.remove(this.flowerMesh);
      this.flowerMesh.geometry.dispose();
      this.flowerMesh = null;
    }
    const geometry = buildFlowerGeometry(this.world);
    if (!geometry) return;
    this.flowerMesh = new THREE.Mesh(geometry, this.view.flowerMaterial);
    this.flowerMesh.frustumCulled = false;
    this.floraGroup.add(this.flowerMesh);
  }

  // ---------------------------------------------------------------- per frame

  syncCamera() {
    const eye = this.player.eye();
    this.view.camera.position.set(eye.x, eye.y, eye.z);
    this.view.camera.rotation.set(this.player.pitch, this.player.yaw, 0, 'YXZ');
  }

  update(dt) {
    if (this.frozen) return;
    this.hud.tick(dt);

    if (this.state === 'title') {
      this.time += dt;
      const angle = this.time * 0.05 + 0.6;
      this.view.camera.position.set(24 + Math.cos(angle) * 40, 36 + Math.sin(this.time * 0.1) * 2, 24 + Math.sin(angle) * 40);
      this.view.camera.lookAt(24, 19, 24);
      this.view.update(dt, this.time);
      return;
    }

    if (this.state !== 'play') {
      this.view.update(dt, this.time);
      return;
    }

    this.time += dt;
    this.look();
    this.handleKeys();

    const forward = (this.input.down('KeyW') ? 1 : 0) - (this.input.down('KeyS') ? 1 : 0);
    const strafe = (this.input.down('KeyD') ? 1 : 0) - (this.input.down('KeyA') ? 1 : 0);
    const sprint = this.input.down('ShiftLeft') || this.input.down('ShiftRight');
    const jump = this.input.down('Space');
    this.player.update(dt, { forward, strafe }, jump, sprint);
    this.syncCamera();

    this.miningCooldown -= dt;
    if (this.input.mineHeld && this.miningCooldown <= 0) {
      this.mine();
      this.miningCooldown = 0.24;
    }

    this.roots.update(dt);
    this.crumble.update(dt);
    this.rebuildDirtyChunks();
    this.particles.update(dt);
    this.view.update(dt, this.time);
    this.view.setIntegrity(this.world.integrity());

    const hit = this.raycast();
    if (hit) {
      this.highlight.visible = true;
      this.highlight.position.set(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5);
      this.lastTarget = BLOCKS[hit.block]?.name ?? '';
    } else {
      this.highlight.visible = false;
      this.lastTarget = '';
    }

    this.hud.update({
      crystals: this.crystals,
      seeds: this.seeds,
      integrity: this.world.integrity(),
      seconds: this.time,
      selected: this.selected,
      targetName: this.lastTarget,
    });

    if (this.player.position.y < -14) {
      this.endRun('fall');
    } else if (this.world.integrity() <= 0.001) {
      this.endRun('gone');
    } else if (this.crystals >= WORLD.crystalsToWin && !this.stabilized) {
      this.win();
    }
    this.input.endFrame();
  }

  render() {
    this.view.render();
  }
}

export function formatTime(seconds) {
  const minutes = Math.floor(seconds / 60);
  const rest = Math.floor(seconds % 60);
  return `${minutes}:${String(rest).padStart(2, '0')}`;
}
