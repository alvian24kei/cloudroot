// game.js — Cloudroot's rules and its loop.
//
// The only module that knows how the pieces fit together. It owns the state machine
// (title, play, pause, win, end), turns input into mining, placing and planting, steps the
// decay and the trees, keeps the mesh tiles current, and decides when a run is over.
//
// Per-frame order is deliberate: clock, look, keys, movement, actions, world systems,
// meshing, particles, sky, HUD, win/lose checks, input flush.

import * as THREE from '../vendor/three.module.min.js';
import { WORLD, BLOCK, BLOCKS, HOTBAR, PLAYER, RULES } from './config.js';
import { World } from './world.js';
import { View } from './render.js';
import { buildChunk, buildFlowers } from './mesher.js';
import { Player } from './player.js';
import { Input } from './input.js';
import { Sound } from './audio.js';
import { Particles } from './particles.js';
import { Crumble } from './crumble.js';
import { Roots } from './roots.js';
import { Hud } from './hud.js';
import { Screens } from './screens.js';
import { createAtlasCanvas, createFeatherCanvas, createHaloCanvas } from './textures.js';
import { makeRng } from './random.js';

// Debris colour per block; anything unlisted falls back to pale grey.
const DEBRIS = {
  [BLOCK.GRASS]: 0x7fc665,
  [BLOCK.DIRT]: 0x9a704c,
  [BLOCK.STONE]: 0x9ba0ab,
  [BLOCK.PLANK]: 0xc69a62,
  [BLOCK.CRYSTAL]: 0x8ff3e8,
  [BLOCK.LEAF]: 0x3f9450,
  [BLOCK.ROOT]: 0xe8cd9c,
  [BLOCK.FLOWER]: 0x8fe9ff,
  [BLOCK.SUN]: 0xffd479,
};

const MINE_RHYTHM = 0.24;
const COMPASS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];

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

    // Seeds, trees, tendrils and pickups all live here, so a reset can clear them at once.
    this.flora = new THREE.Group();
    this.view.scene.add(this.flora);

    this.featherTexture = new THREE.CanvasTexture(createFeatherCanvas());
    this.featherTexture.colorSpace = THREE.SRGBColorSpace;
    this.glowTexture = new THREE.CanvasTexture(createHaloCanvas());
    this.glowTexture.colorSpace = THREE.SRGBColorSpace;

    this.tiles = new Map();
    this.flowerMesh = null;
    this.particles = new Particles(this.view.scene);

    // The wireframe cube around whatever the crosshair is on.
    this.highlight = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(1.004, 1.004, 1.004)),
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

  reset(seed) {
    this.seed = seed;
    this.rng = makeRng(seed * 104729 + 29);
    this.rngFn = () => this.rng.next();

    for (const entry of this.tiles.values()) this.disposeTile(entry);
    this.tiles.clear();
    this.flora.clear();
    this.flowerMesh = null;
    this.particles.clear();

    this.world = new World(seed);
    this.crumble = new Crumble(this.world, {
      onCollapse: (candidate, removed) => this.onCrumbled(candidate, removed),
    });
    this.roots = new Roots(this.world, this.flora, this.sound, (fresh, tree) => this.onRooted(fresh, tree));
    this.player = new Player(this.world);

    // Stand in the middle of the island, facing out at a three-quarter angle.
    const mx = WORLD.sx / 2;
    const mz = WORLD.sz / 2;
    const ground = this.world.topSolid(mx, mz);
    this.player.placeAt(mx + 0.5, Math.max(ground + 1.02, 2), mz + 0.5);
    this.player.yaw = Math.PI * 0.25;
    this.player.pitch = -0.12;

    this.crystals = 0;
    this.seeds = 2;
    this.anchored = 0;
    this.stabilized = false;
    this.time = 0;
    this.selected = 0;
    this.mineDelay = 0;
    this.targetName = '';
    this.points = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.multiplier = 1;
    this.doubleJump = 0;
    this.danger = 0;
    this.surgeClock = 0;
    this.mothHint = '';
    this.mothScan = 0;
    this.feather = this.spawnFeather();
    this.sunGlow = this.spawnSunGlow();
    this.moth = this.spawnMoth();

    this.buildAllTiles();
    this.rebuildFlowers();
    this.view.setIntegrity(this.world.integrity());
    this.syncCamera();
  }

  // One Feather floats over the turf a short walk from the middle: a reason to explore.
  spawnFeather() {
    const mx = WORLD.sx / 2;
    const mz = WORLD.sz / 2;
    let spot = { x: mx + 6.5, y: WORLD.crown + 4, z: mz + 0.5 };

    for (let ring = 9; ring >= 3; ring -= 1) {
      let placed = false;
      for (let step = 0; step < 12 && !placed; step += 1) {
        const angle = this.seed * 0.7 + (step * Math.PI * 2) / 12 + ring * 0.31;
        const x = Math.floor(mx + Math.cos(angle) * ring);
        const z = Math.floor(mz + Math.sin(angle) * ring);
        const top = this.world.topGround(x, z);
        if (top < 0) continue;
        if (this.world.get(x, top + 1, z) !== BLOCK.AIR) continue;
        if (this.world.get(x, top + 2, z) !== BLOCK.AIR) continue;
        spot = { x: x + 0.5, y: top + 1 + RULES.featherHeight, z: z + 0.5 };
        placed = true;
      }
      if (placed) break;
    }

    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: this.featherTexture,
      transparent: true,
      depthWrite: false,
      fog: false,
    }));
    sprite.scale.set(1.15, 1.15, 1);
    sprite.position.set(spot.x, spot.y, spot.z);
    sprite.renderOrder = 3;
    this.flora.add(sprite);

    return { ...spot, baseY: spot.y, sprite, taken: false };
  }

  // A soft gold halo hangs over the buried Sun crystal. It draws through rock, so the
  // warm patch of turf is the invitation to dig.
  spawnSunGlow() {
    const sun = this.world.firstOf(BLOCK.SUN);
    if (!sun) return null;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: this.glowTexture,
      color: 0xffdf9a,
      transparent: true,
      opacity: 0.7,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    }));
    sprite.position.set(sun.x + 0.5, sun.y + 0.9, sun.z + 0.5);
    sprite.scale.set(4, 4, 1);
    sprite.renderOrder = 4;
    this.flora.add(sprite);
    return sprite;
  }

  // The compass moth: a small bright flier that circles the player and leans toward the
  // nearest crystal still in the ground. It is a hint, never a requirement.
  spawnMoth() {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: this.glowTexture,
      color: 0xbfe8ff,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    }));
    sprite.scale.set(0.55, 0.55, 1);
    sprite.renderOrder = 5;
    this.flora.add(sprite);
    return { sprite, angle: 0, target: null, scan: 0 };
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
        this.lockPointer();
      }
    });

    document.addEventListener('pointerlockchange', () => {
      // Losing the pointer mid-run is the player asking to stop. A screenshot page never
      // locks in the first place, so it must not react here.
      if (document.pointerLockElement !== this.canvas && this.state === 'play' && !this.shot) {
        this.pause();
      }
    });

    this.input.onMine = () => {
      if (this.state !== 'play' || this.mineDelay > 0) return;
      this.mine();
      this.mineDelay = MINE_RHYTHM;
    };
    this.input.onPlace = () => {
      if (this.state === 'play') this.place();
    };
  }

  // ------------------------------------------------------------------ states

  begin() {
    this.sound.ensure();
    this.enterPlay();
    this.hud.toast('Plant a glowseed before the rim gives way');
  }

  enterPlay() {
    this.state = 'play';
    this.screens.hideAll();
    this.hud.setVisible(true);
    this.lockPointer();
  }

  // Pointer lock is a nice-to-have: a refused request must never become an uncaught
  // rejection in the console.
  lockPointer() {
    if (this.shot) return;
    try {
      const request = this.canvas.requestPointerLock?.();
      if (request && typeof request.catch === 'function') request.catch(() => {});
    } catch {
      // Some embedded browsers throw synchronously; mouse look simply stays off.
    }
  }

  releasePointer() {
    if (document.pointerLockElement === this.canvas) document.exitPointerLock?.();
  }

  pause() {
    if (this.state !== 'play') return;
    this.state = 'pause';
    this.input.endFrame();
    this.releasePointer();
    this.screens.show('pause');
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
      time: stamp(this.time),
    });
    this.screens.show('end');
    this.releasePointer();
    this.sound.lose();
  }

  win() {
    this.stabilized = true;
    this.state = 'win';
    this.hud.setVisible(false);
    this.screens.fillWin({
      score: this.score(),
      anchored: this.anchored,
      time: stamp(this.time),
    });
    this.screens.show('win');
    this.releasePointer();
    this.sound.win();
    this.celebrate();
  }

  // Gold and cyan sparks climbing off the island behind the win screen.
  celebrate() {
    const mx = WORLD.sx / 2;
    const mz = WORLD.sz / 2;
    for (let burst = 0; burst < 10; burst += 1) {
      const angle = (burst / 10) * Math.PI * 2;
      const radius = 5 + (burst % 3) * 4;
      this.particles.spawn(
        mx + Math.cos(angle) * radius,
        27 + (burst % 4) * 3,
        mz + Math.sin(angle) * radius,
        burst % 2 === 0 ? 0xffd479 : 0x8ff3e8,
        {
          count: 22, rng: this.rngFn, speed: 3.4, gravity: 2.2,
          life: 3.6, rise: 3.6, spread: 1.2,
        },
      );
    }
    this.sound.fanfare();
  }

  score() {
    return this.points + this.anchored;
  }

  // ------------------------------------------------------------------ input

  look() {
    if (document.pointerLockElement !== this.canvas) return;
    const { dx, dy } = this.input.takeLook();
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

    for (let index = 0; index < HOTBAR.length; index += 1) {
      if (this.input.consume(`Digit${index + 1}`)) this.selected = index;
    }
    const wheel = this.input.takeWheel();
    if (wheel !== 0) {
      this.selected = (this.selected + (wheel > 0 ? 1 : -1) + HOTBAR.length) % HOTBAR.length;
    }
    if (this.input.consume('KeyE')) this.plant();
  }

  // ------------------------------------------------------------------ actions

  lookDirection() {
    const flat = Math.cos(this.player.pitch);
    return {
      x: -Math.sin(this.player.yaw) * flat,
      y: Math.sin(this.player.pitch),
      z: -Math.cos(this.player.yaw) * flat,
    };
  }

  // Amanatides-Woo voxel walk: step cell by cell and return the first non-air block with
  // the normal of the face it was entered through (placing needs that normal).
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

    let farX = dir.x === 0 ? Infinity : (stepX > 0 ? x + 1 - eye.x : eye.x - x) * invX;
    let farY = dir.y === 0 ? Infinity : (stepY > 0 ? y + 1 - eye.y : eye.y - y) * invY;
    let farZ = dir.z === 0 ? Infinity : (stepZ > 0 ? z + 1 - eye.z : eye.z - z) * invZ;

    let nx = 0;
    let ny = 0;
    let nz = 0;

    for (let guard = 0; guard < 140; guard += 1) {
      if (this.world.inside(x, y, z)) {
        const block = this.world.get(x, y, z);
        if (block !== BLOCK.AIR) return { x, y, z, block, nx, ny, nz };
      }

      if (farX < farY && farX < farZ) {
        if (farX > maxDistance) break;
        x += stepX;
        farX += invX;
        nx = -stepX; ny = 0; nz = 0;
      } else if (farY < farZ) {
        if (farY > maxDistance) break;
        y += stepY;
        farY += invY;
        nx = 0; ny = -stepY; nz = 0;
      } else {
        if (farZ > maxDistance) break;
        z += stepZ;
        farZ += invZ;
        nx = 0; ny = 0; nz = -stepZ;
      }
    }
    return null;
  }

  mine() {
    const hit = this.raycast();
    if (!hit) return;

    // A bloom is not terrain: breaking one is how glowseeds are gathered.
    if (hit.block === BLOCK.FLOWER) {
      this.world.set(hit.x, hit.y, hit.z, BLOCK.AIR);
      this.seeds += 2;
      this.sound.seed();
      this.rebuildFlowers();
      this.particles.spawn(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5, DEBRIS[BLOCK.FLOWER], {
        count: 8, rng: this.rngFn, speed: 1.8, life: 1.1, rise: 1.6,
      });
      this.hud.toast(`Glowseed gathered +2 (${this.seeds} held)`);
      this.pushHud();
      return;
    }

    const block = hit.block;
    this.world.set(hit.x, hit.y, hit.z, BLOCK.AIR);
    // Digging the turf out from under a bloom takes the bloom with it.
    if (this.world.get(hit.x, hit.y + 1, hit.z) === BLOCK.FLOWER) {
      this.world.set(hit.x, hit.y + 1, hit.z, BLOCK.AIR);
      this.rebuildFlowers();
    }

    const burst = DEBRIS[block] ?? 0xffffff;
    const isSun = block === BLOCK.SUN;
    this.particles.spawn(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5, burst, {
      count: isSun ? 24 : 9,
      rng: this.rngFn,
      speed: isSun ? 4.2 : 2.6,
      life: isSun ? 1.8 : 0.9,
    });
    this.crumble.disturb(hit.x, hit.y, hit.z);

    if (block === BLOCK.CRYSTAL || isSun) {
      this.collect(block, hit);
      if (isSun && this.sunGlow) {
        this.flora.remove(this.sunGlow);
        this.sunGlow.material.dispose();
        this.sunGlow = null;
      }
    } else {
      this.sound.mine();
    }
    this.rebuildDirtyTiles();
  }

  // A crystal strike: chains the combo, pays score, and announces itself.
  collect(block, hit) {
    const isSun = block === BLOCK.SUN;
    this.combo = this.comboTimer > 0 ? this.combo + 1 : 1;
    this.comboTimer = RULES.comboWindow;
    this.multiplier = Math.min(3, this.combo);

    if (isSun) {
      this.crystals += RULES.sunValue;
      this.points += RULES.sunScore * this.multiplier;
      this.sound.sun();
      this.hud.toast(`Sun crystal +${RULES.sunValue} shards · ×${this.multiplier}`);
      this.particles.spawn(hit.x + 0.5, hit.y + 1.3, hit.z + 0.5, 0xfff0b8, {
        count: 20, rng: this.rngFn, speed: 2.2, gravity: 1.4,
        life: 2.6, rise: 2.6, spread: 0.6,
      });
    } else {
      this.crystals += 1;
      this.points += RULES.crystalScore * this.multiplier;
      this.sound.crystal();
      this.hud.toast(
        this.multiplier > 1
          ? `Crystal ${this.crystals}/${RULES.crystalsToWin} · chain ×${this.multiplier}`
          : `Crystal ${this.crystals}/${RULES.crystalsToWin}`,
      );
    }

    if (this.multiplier > 1) this.sound.combo(this.multiplier);

    // Every fifth shard of one chain detonates: a resonance blast pays bonus shards.
    if (this.combo > 0 && this.combo % RULES.chainBlastEvery === 0) {
      this.crystals += RULES.chainBlastBonus;
      this.points += 30 * this.multiplier;
      this.surgeClock = 1.8;
      this.sound.resonance();
      this.hud.toast(`RESONANCE! +${RULES.chainBlastBonus} shards · chain ×${this.multiplier}`);
      for (let ring = 0; ring < 2; ring += 1) {
        this.particles.spawn(hit.x + 0.5, hit.y + 0.6, hit.z + 0.5, ring === 0 ? 0xfff2c0 : 0x9ff7e4, {
          count: 26, rng: this.rngFn, speed: 4.2, gravity: 3,
          life: 2.2, rise: 2.4, spread: 0.7,
        });
      }
    }

    // A strike must show in the HUD on this frame, not the next one: the chain bar is
    // feedback you act on, so it cannot lag the pick.
    this.pushHud();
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

    const block = HOTBAR[this.selected];
    this.world.set(x, y, z, block);
    this.particles.spawn(x + 0.5, y + 0.5, z + 0.5, DEBRIS[block] ?? 0xffffff, {
      count: 4, rng: this.rngFn, speed: 1.4,
    });
    this.sound.place();
    this.rebuildDirtyTiles();
  }

  plant() {
    if (this.seeds <= 0) {
      this.hud.toast('No glowseeds — break a crystal bloom');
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
    this.hud.toast(`Glowseed planted — roots in ${RULES.growSeconds}s`);
  }

  // Placing must never seal the player inside a block.
  overlapsPlayer(bx, by, bz) {
    const p = this.player.position;
    const half = PLAYER.half;
    return bx + 1 > p.x - half && bx < p.x + half
      && by + 1 > p.y && by < p.y + PLAYER.height
      && bz + 1 > p.z - half && bz < p.z + half;
  }

  // ------------------------------------------------------------------ pickups & helpers

  // The Feather bobs and turns just out of reach; walking through it grants the jump.
  updateFeather(dt) {
    const feather = this.feather;
    if (!feather || feather.taken) return;

    feather.sprite.position.y = feather.baseY + Math.sin(this.time * 2.1) * 0.22;
    feather.sprite.material.rotation += dt * 0.35;

    const dx = feather.x - this.player.position.x;
    const dy = feather.y - (this.player.position.y + 0.9);
    const dz = feather.z - this.player.position.z;
    if (dx * dx + dy * dy + dz * dz > 2.1) return;

    feather.taken = true;
    this.flora.remove(feather.sprite);
    feather.sprite.material.dispose();
    this.doubleJump = RULES.featherSeconds;
    this.sound.feather();
    this.hud.toast(`Feather found — double jump for ${RULES.featherSeconds}s`);
    this.particles.spawn(feather.x, feather.y, feather.z, 0xffe9a8, {
      count: 20, rng: this.rngFn, speed: 2.4, gravity: 2.4,
      life: 1.6, rise: 2.2, spread: 0.5,
    });
  }

  // The moth circles at the player's shoulder and points toward the nearest remaining
  // crystal. It refreshes its target a few times a second, not every frame.
  updateMoth(dt) {
    const moth = this.moth;
    if (!moth) return;
    const p = this.player.position;

    moth.scan -= dt;
    if (moth.scan <= 0 || !moth.target) {
      moth.scan = 0.4;
      moth.target = this.world.nearestCrystal(p.x, p.z);
      if (moth.target) {
        const dx = moth.target.x - p.x;
        const dz = moth.target.z - p.z;
        const distance = Math.max(1, Math.round(Math.hypot(dx, dz)));
        const bearing = (Math.atan2(dx, -dz) / (Math.PI * 2) + 1) % 1;
        const sector = COMPASS[Math.round(bearing * 8) % 8];
        const depth = moth.target.y < this.world.topGround(Math.floor(moth.target.x), Math.floor(moth.target.z))
          ? 'buried '
          : '';
        const gold = moth.target.sun ? 'gold ' : '';
        this.mothHint = `moth points ${sector} · ${gold}${depth}crystal ${distance} blocks`;
      } else {
        this.mothHint = 'the island has no crystals left';
      }
    }

    const goal = moth.target
      ? Math.atan2(moth.target.x - p.x, -(moth.target.z - p.z))
      : this.time * 0.4;
    moth.angle += (goal - moth.angle) * Math.min(1, dt * 1.6);
    const orbit = this.time * 0.9;
    const radius = 1.9;
    moth.sprite.position.set(
      p.x + Math.sin(moth.angle) * radius + Math.cos(orbit) * 0.35,
      p.y + 2.35 + Math.sin(this.time * 2.3) * 0.22,
      p.z - Math.cos(moth.angle) * radius + Math.sin(orbit) * 0.35,
    );
    moth.sprite.material.opacity = 0.62 + Math.sin(this.time * 3.4) * 0.23;
  }

  // ------------------------------------------------------------------ events

  onRooted(fresh, tree) {
    this.anchored += fresh;
    this.crumble.rescan();
    this.rebuildDirtyTiles();
    this.hud.toast(`Root Tree grown — ${fresh} blocks anchored`);
    if (tree) {
      this.particles.spawn(tree.x + 0.5, tree.y + 2.2, tree.z + 0.5, 0xa8ffd2, {
        count: 26, rng: this.rngFn, speed: 2.2, gravity: 2.4,
        life: 1.9, rise: 2.8, spread: 0.9,
      });
    }
  }

  onCrumbled(candidate, removed) {
    this.rebuildFlowers();
    // One rim collapse can drop many columns in the same frame; one rumble is enough.
    if (this.time - (this.lastRumble ?? -10) > 0.22) {
      this.lastRumble = this.time;
      this.sound.crumble();
    }
    for (const cell of removed.slice(0, 6)) {
      this.particles.spawn(cell.x + 0.5, cell.y + 0.5, cell.z + 0.5, DEBRIS[cell.block] ?? 0xcccccc, {
        count: 3, rng: this.rngFn, speed: 1.5, gravity: 13,
        life: 1.9, rise: 0.35, spread: 0.55,
      });
    }
  }

  // ------------------------------------------------------------------ meshing

  disposeTile(entry) {
    for (const key of ['solid', 'sun', 'held', 'dying']) {
      const mesh = entry[key];
      if (!mesh) continue;
      this.view.worldGroup.remove(mesh);
      mesh.geometry.dispose();
      entry[key] = null;
    }
  }

  buildAllTiles() {
    const across = Math.ceil(WORLD.sx / WORLD.chunk);
    const down = Math.ceil(WORLD.sz / WORLD.chunk);
    for (let cx = 0; cx < across; cx += 1) {
      for (let cz = 0; cz < down; cz += 1) this.buildTile(cx, cz);
    }
    this.rebuildFlowers();
    this.world.dirty.clear();
  }

  buildTile(cx, cz) {
    const key = `${cx},${cz}`;
    const previous = this.tiles.get(key);
    if (previous) this.disposeTile(previous);

    const built = buildChunk(this.world, cx, cz);
    const entry = { solid: null, sun: null, held: null, dying: null };
    const attach = (geometry, material, order, slot) => {
      if (!geometry) return;
      const mesh = new THREE.Mesh(geometry, material);
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
      mesh.renderOrder = order;
      this.view.worldGroup.add(mesh);
      entry[slot] = mesh;
    };

    attach(built.solid, this.view.terrainMaterial, 0, 'solid');
    attach(built.sun, this.view.sunMaterial, 1, 'sun');
    attach(built.held, this.view.heldMaterial, 2, 'held');
    attach(built.dying, this.view.dyingMaterial, 3, 'dying');
    this.tiles.set(key, entry);
  }

  // Only the tiles a write marked dirty are remeshed.
  rebuildDirtyTiles() {
    if (this.world.dirty.size === 0) return;
    const pending = [...this.world.dirty];
    this.world.dirty.clear();
    for (const key of pending) {
      const [cx, cz] = key.split(',').map(Number);
      this.buildTile(cx, cz);
    }
  }

  rebuildFlowers() {
    if (this.flowerMesh) {
      this.flora.remove(this.flowerMesh);
      this.flowerMesh.geometry.dispose();
      this.flowerMesh = null;
    }
    const geometry = buildFlowers(this.world);
    if (!geometry) return;
    this.flowerMesh = new THREE.Mesh(geometry, this.view.flowerMaterial);
    this.flowerMesh.frustumCulled = false;
    this.flora.add(this.flowerMesh);
  }

  // ------------------------------------------------------------------ frame

  syncCamera() {
    const eye = this.player.eye();
    this.view.camera.position.set(eye.x, eye.y, eye.z);
    this.view.camera.rotation.set(this.player.pitch, this.player.yaw, 0, 'YXZ');
  }

  // What the crosshair is on, written the way it would be said out loud. Aiming at turf
  // with a seed in hand also names the action, so the twist is legible in play.
  describeTarget(hit) {
    if (!hit) return '';
    const name = BLOCKS[hit.block]?.name ?? '';
    if (hit.block === BLOCK.FLOWER) return `${name} — mine for glowseeds`;
    if (hit.block === BLOCK.SUN) return `${name} — worth ${RULES.sunValue} shards`;
    if (this.seeds > 0 && this.roots.canPlant(hit.x + hit.nx, hit.y + hit.ny, hit.z + hit.nz)) {
      return `${name} — E plants a glowseed`;
    }
    return name;
  }

  update(dt) {
    if (this.frozen) return;
    this.hud.tick(dt);

    if (this.state === 'title') {
      // A slow orbit around the island behind the title text.
      this.time += dt;
      const angle = this.time * 0.05 + 0.6;
      this.view.camera.position.set(
        WORLD.sx / 2 + Math.cos(angle) * 40,
        36 + Math.sin(this.time * 0.1) * 2,
        WORLD.sz / 2 + Math.sin(angle) * 40,
      );
      this.view.camera.lookAt(WORLD.sx / 2, 19, WORLD.sz / 2);
      this.view.tick(dt, this.time);
      return;
    }

    if (this.state !== 'play') {
      // Win and game-over screens keep their sparks alive behind the overlay.
      this.particles.update(dt);
      this.time += dt * 0.5;
      this.view.tick(dt, this.time);
      return;
    }

    this.time += dt;
    this.look();
    this.handleKeys();

    // The chain lapses when no crystal is struck inside the window.
    if (this.comboTimer > 0) {
      this.comboTimer = Math.max(0, this.comboTimer - dt);
      if (this.comboTimer === 0) {
        this.combo = 0;
        this.multiplier = 1;
      }
    }
    this.doubleJump = Math.max(0, this.doubleJump - dt);
    this.surgeClock = Math.max(0, this.surgeClock - dt);

    const forward = (this.input.down('KeyW') ? 1 : 0) - (this.input.down('KeyS') ? 1 : 0);
    const strafe = (this.input.down('KeyD') ? 1 : 0) - (this.input.down('KeyA') ? 1 : 0);
    const sprint = this.input.down('ShiftLeft') || this.input.down('ShiftRight');
    const jumpHeld = this.input.down('Space');
    const jumpPressed = this.input.consume('Space');
    const airJumped = this.player.update(
      dt,
      { forward, strafe },
      jumpHeld,
      sprint,
      this.doubleJump > 0,
      jumpPressed,
    );

    if (airJumped) {
      this.sound.tone({ freq: 880, to: 1320, type: 'triangle', duration: 0.22, gain: 0.08 });
      this.particles.spawn(
        this.player.position.x,
        this.player.position.y + 0.2,
        this.player.position.z,
        0xffe9a8,
        { count: 8, rng: this.rngFn, speed: 1.6, gravity: 5, life: 0.7, rise: 0.8, spread: 0.3 },
      );
    }
    if (this.player.justLanded) {
      this.particles.spawn(
        this.player.position.x,
        this.player.position.y + 0.05,
        this.player.position.z,
        0xd8e6f0,
        { count: 4, rng: this.rngFn, speed: 0.9, gravity: 8, life: 0.5, rise: 0.2, spread: 0.35 },
      );
    }
    this.syncCamera();

    // Holding the button keeps mining, throttled to a steady rhythm.
    this.mineDelay -= dt;
    if (this.input.mineHeld && this.mineDelay <= 0) {
      this.mine();
      this.mineDelay = MINE_RHYTHM;
    }

    this.roots.update(dt);
    this.crumble.update(dt);
    this.updateFeather(dt);
    this.updateMoth(dt);
    if (this.sunGlow) {
      this.sunGlow.material.opacity = 0.62 + Math.sin(this.time * 2.6) * 0.16;
      const size = 3.7 + Math.sin(this.time * 2.2) * 0.35;
      this.sunGlow.scale.set(size, size, 1);
    }
    this.rebuildDirtyTiles();
    this.particles.update(dt);
    this.view.tick(dt, this.time);
    this.view.setIntegrity(this.world.integrity());

    const hit = this.raycast();
    if (hit) {
      this.highlight.visible = true;
      this.highlight.position.set(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5);
      this.targetName = this.describeTarget(hit);
    } else {
      this.highlight.visible = false;
      this.targetName = '';
    }

    this.danger = this.groundThreat();
    this.pushHud();

    if (this.player.position.y < -14) {
      this.endRun('fall');
    } else if (this.world.integrity() <= 0.001) {
      this.endRun('gone');
    } else if (this.crystals >= RULES.crystalsToWin && !this.stabilized) {
      this.win();
    }

    this.input.endFrame();
  }

  // One place assembles the readout, so a strike, a place or a frame can all refresh it.
  pushHud() {
    this.hud.update({
      crystals: this.crystals,
      seeds: this.seeds,
      held: this.anchored,
      integrity: this.world.integrity(),
      seconds: this.time,
      selected: this.selected,
      targetName: this.targetName,
      score: this.score(),
      multiplier: this.multiplier,
      comboTimer: this.comboTimer,
      feather: this.doubleJump,
      danger: this.danger,
      mothHint: this.mothHint,
      surge: this.surgeClock,
    });
  }

  // 0 on solid ground; higher as the column under the player burns toward collapse. This
  // is what turns the HUD warning on.
  groundThreat() {
    const fx = Math.floor(this.player.position.x);
    const fz = Math.floor(this.player.position.z);
    const candidate = this.crumble.candidateAt(fx, fz);
    if (!candidate) return 0;
    if (Math.abs(this.player.position.y - (candidate.y + 1)) > 0.7) return 0;
    return this.crumble.threat(fx, fz);
  }

  render() {
    this.view.render();
  }
}

export function stamp(seconds) {
  const minutes = Math.floor(seconds / 60);
  const rest = Math.floor(seconds % 60);
  return `${minutes}:${String(rest).padStart(2, '0')}`;
}
