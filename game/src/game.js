// game.js — Cloudroot's rules and its loop.
//
// This is the only module that knows how the pieces fit: it owns the state machine
// (title, play, pause, win, end), turns input into mining, placing and planting, updates
// the crumble and the trees, keeps chunks meshed, and decides when a run is over.
// Update order per frame is deliberate: clock, look, keys, movement, actions, systems,
// meshing, particles, view, HUD, win/lose checks.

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

// Debris colour per block; falls back to pale grey for anything unlisted.
const CHIP_COLORS = {
  [BLOCK.GRASS]: 0x7fc665,
  [BLOCK.DIRT]: 0x9a704c,
  [BLOCK.STONE]: 0x9ba0ab,
  [BLOCK.PLANKS]: 0xc69a62,
  [BLOCK.CRYSTAL]: 0x8ff3e8,
  [BLOCK.LEAVES]: 0x3f9450,
  [BLOCK.ROOT]: 0xe8cd9c,
};

const MINE_REPEAT = 0.24; // seconds between held-click hits

export class Game {
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.seed = options.seed ?? WORLD.seed;
    this.shot = options.shot ?? null;
    this.frozen = false;

    this.view = new View(canvas);
    this.input = new Input(canvas);
    this.sound = new Sound();
    this.screens = new Screens();
    this.hud = new Hud(createAtlasCanvas());

    // Trees, sprouts and tendrils live in their own group so a reset can clear them all.
    this.floraGroup = new THREE.Group();
    this.view.scene.add(this.floraGroup);

    this.chunks = new Map();
    this.flowerMesh = null;
    this.particles = new Particles(this.view.scene);

    // The wireframe cube around whatever the crosshair is on.
    const edges = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.004, 1.004, 1.004));
    this.highlight = new THREE.LineSegments(
      edges,
      new THREE.LineBasicMaterial({ color: 0xeafcff, transparent: true, opacity: 0.6 }),
    );
    this.highlight.visible = false;
    this.view.scene.add(this.highlight);

    this.state = 'title';
    this.reset(this.seed);
    this.bindUi();
    this.bindPointer();

    this.hud.setVisible(false);
    this.screens.show('title');
  }

  // ------------------------------------------------------------------ setup

  // Builds a fresh island in place, reusing the renderer and the HUD.
  reset(seed) {
    this.seed = seed;
    this.rng = makeRng(seed * 104729 + 29);
    this.rngFn = () => this.rng.next();

    for (const entry of this.chunks.values()) this.removeChunkMesh(entry);
    this.chunks.clear();
    this.floraGroup.clear();
    this.flowerMesh = null;

    this.particles.clear();
    this.world = new World(seed);
    this.crumble = new Crumble(this.world, {
      onBreak: (candidate, removed) => this.onCrumbled(candidate, removed),
      onStage: () => {},
    });
    this.roots = new Roots(this.world, this.floraGroup, this.sound, (fresh) => this.onRooted(fresh));
    this.player = new Player(this.world);

    // Stand on the middle of the island, facing out at a three-quarter angle.
    const cx = WORLD.sx / 2;
    const cz = WORLD.sz / 2;
    const top = this.world.topSolid(cx, cz);
    this.player.placeAt(cx + 0.5, Math.max(top + 1.02, 2), cz + 0.5);
    this.player.yaw = Math.PI * 0.25;
    this.player.pitch = -0.12;

    this.crystals = 0;
    this.seeds = 2;
    this.anchored = 0;
    this.stabilized = false;
    this.time = 0;
    this.selected = 0;
    this.miningCooldown = 0;
    this.targetName = '';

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
    // A click on the canvas takes the mouse; the browser requires the call in a gesture.
    this.canvas.addEventListener('click', () => {
      if (this.state === 'play' && !this.shot && document.pointerLockElement !== this.canvas) {
        this.canvas.requestPointerLock?.();
      }
    });

    document.addEventListener('pointerlockchange', () => {
      // Losing the pointer mid-run is the player asking to stop. A shot page never
      // locks in the first place, so it must not react here either.
      if (document.pointerLockElement !== this.canvas && this.state === 'play' && !this.shot) {
        this.pause();
      }
    });

    this.input.onMine = () => {
      if (this.state === 'play' && this.miningCooldown <= 0) {
        this.mine();
        this.miningCooldown = MINE_REPEAT;
      }
    };
    this.input.onPlace = () => {
      if (this.state === 'play') this.place();
    };
  }

  // ------------------------------------------------------------------ states

  begin() {
    this.sound.ensure();
    this.enterPlay();
    this.hud.toast('Root the ground before the rim gives way');
  }

  // Shared by start, resume, endless and restart.
  enterPlay() {
    this.state = 'play';
    this.screens.hideAll();
    this.hud.setVisible(true);
    if (!this.shot) this.canvas.requestPointerLock?.();
  }

  pause() {
    if (this.state !== 'play') return;
    this.state = 'pause';
    // Keys pressed during the pause must not fire on resume.
    this.input.endFrame();
    // Release the mouse: while the pointer is locked, clicks never reach the menu buttons.
    this.releasePointer();
    this.screens.show('pause');
  }

  releasePointer() {
    if (document.pointerLockElement === this.canvas) document.exitPointerLock?.();
  }

  resume() {
    if (this.state !== 'pause') return;
    this.enterPlay();
  }

  endless() {
    if (this.state !== 'win') return;
    this.enterPlay();
    this.hud.toast('Endless: keep anchoring what is left');
  }

  restart() {
    this.reset(this.seed);
    this.enterPlay();
    this.hud.toast('A new island, same story');
  }

  endRun(cause) {
    this.state = 'end';
    this.hud.setVisible(false);
    const fell = cause === 'fall';
    this.screens.fillEnd({
      title: fell ? 'You fell into the sky' : 'The island is gone',
      reason: fell ? 'Gravity kept its promise.' : 'The rim ate the last block.',
      score: this.score(),
      crystals: this.crystals,
      anchored: this.anchored,
      time: formatTime(this.time),
    });
    this.screens.show('end');
    this.releasePointer();
    this.sound.lose();
  }

  win() {
    this.stabilized = true;
    this.state = 'win';
    this.screens.fillWin({ score: this.score(), anchored: this.anchored, time: formatTime(this.time) });
    this.screens.show('win');
    this.releasePointer();
    this.sound.win();
  }

  score() {
    return this.crystals * 10 + this.anchored;
  }

  // ------------------------------------------------------------------ input

  look() {
    if (document.pointerLockElement !== this.canvas) return;
    const { dx, dy } = this.input.consumeLook();
    this.player.yaw -= dx * 0.0022;
    this.player.pitch = Math.max(-1.5, Math.min(1.5, this.player.pitch - dy * 0.0022));
  }

  handleKeys() {
    // R restarts from any state, including the end screen.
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

  // ------------------------------------------------------------------ actions

  // The unit vector the camera looks along.
  lookDirection() {
    const cos = Math.cos(this.player.pitch);
    return {
      x: -Math.sin(this.player.yaw) * cos,
      y: Math.sin(this.player.pitch),
      z: -Math.cos(this.player.yaw) * cos,
    };
  }

  // Amanatides-Woo voxel walk: steps cell to cell along the ray and returns the first
  // non-air block, with the normal of the face it entered through (needed for placing).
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

    let tMaxX = dir.x === 0 ? Infinity : (stepX > 0 ? x + 1 - eye.x : eye.x - x) * invX;
    let tMaxY = dir.y === 0 ? Infinity : (stepY > 0 ? y + 1 - eye.y : eye.y - y) * invY;
    let tMaxZ = dir.z === 0 ? Infinity : (stepZ > 0 ? z + 1 - eye.z : eye.z - z) * invZ;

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

    // Flowers are not blocks of terrain: breaking one is how you harvest seeds.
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
    this.particles.spawn(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5, CHIP_COLORS[block] ?? 0xffffff, {
      count: 9,
      rng: this.rngFn,
    });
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

    const block = PLACEABLE[this.selected];
    this.world.set(x, y, z, block);
    this.particles.spawn(x + 0.5, y + 0.5, z + 0.5, CHIP_COLORS[block], {
      count: 4,
      rng: this.rngFn,
      speed: 1.4,
    });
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

  // Placing must not seal the player inside a block.
  overlapsPlayer(bx, by, bz) {
    const p = this.player.position;
    const half = PLAYER.half;
    return bx + 1 > p.x - half && bx < p.x + half
      && by + 1 > p.y && by < p.y + PLAYER.height
      && bz + 1 > p.z - half && bz < p.z + half;
  }

  // ------------------------------------------------------------------ events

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

  // ------------------------------------------------------------------ meshing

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
    const span = Math.ceil(WORLD.sx / WORLD.chunk);
    const depth = Math.ceil(WORLD.sz / WORLD.chunk);
    for (let cx = 0; cx < span; cx += 1) {
      for (let cz = 0; cz < depth; cz += 1) this.rebuildChunk(cx, cz);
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

  // Only the chunks a change marked dirty get remeshed.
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

  // ------------------------------------------------------------------ frame

  syncCamera() {
    const eye = this.player.eye();
    this.view.camera.position.set(eye.x, eye.y, eye.z);
    this.view.camera.rotation.set(this.player.pitch, this.player.yaw, 0, 'YXZ');
  }

  update(dt) {
    if (this.frozen) return;
    this.hud.tick(dt);

    if (this.state === 'title') {
      // Slow orbit around the island behind the title text.
      this.time += dt;
      const angle = this.time * 0.05 + 0.6;
      this.view.camera.position.set(
        WORLD.sx / 2 + Math.cos(angle) * 40,
        36 + Math.sin(this.time * 0.1) * 2,
        WORLD.sz / 2 + Math.sin(angle) * 40,
      );
      this.view.camera.lookAt(WORLD.sx / 2, 19, WORLD.sz / 2);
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

    // Holding the button keeps mining, throttled to a steady rhythm.
    this.miningCooldown -= dt;
    if (this.input.mineHeld && this.miningCooldown <= 0) {
      this.mine();
      this.miningCooldown = MINE_REPEAT;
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
      this.targetName = BLOCKS[hit.block]?.name ?? '';
    } else {
      this.highlight.visible = false;
      this.targetName = '';
    }

    this.hud.update({
      crystals: this.crystals,
      seeds: this.seeds,
      integrity: this.world.integrity(),
      seconds: this.time,
      selected: this.selected,
      targetName: this.targetName,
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
