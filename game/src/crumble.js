// crumble.js — the island coming apart at the rim.
//
// Every ground column whose top sits inside the current rim band gets a fuse. The fuse
// has three visible stages: intact, hairline cracks, then a heated ember glow. When it
// runs out the column's ground falls away as rubble. Ground a Root Tree holds is never a
// candidate, and mining nearby shortens every fuse in reach.
//
// The band creeps inward with time and with lost integrity, so a run that plants nothing
// always ends the same way. Newly exposed columns join the countdown on a throttled
// rescan, never per frame.

import { WORLD, BLOCK, BLOCKS, RULES } from './config.js';

// Where on a fuse each visual stage begins. The HUD reads these too.
export const WORN_AT = 0.4;
export const BURN_AT = 0.72;

// A stable per-column jitter, so neighbours never fall on the same beat.
function fuseNoise(x, z) {
  let h = Math.imul(x + 1, 374761393) ^ Math.imul(z + 1, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export class Crumble {
  constructor(world, callbacks = {}) {
    this.world = world;
    this.onCollapse = callbacks.onCollapse ?? (() => {});
    this.onStage = callbacks.onStage ?? (() => {});
    this.candidates = new Map();   // "x,z" -> { x, y, z, t, total, stage }
    this.digPressure = 0;          // recent mining hurries the whole rim
    this.band = 0;
    this.clock = 0;
    this.scanDelay = 0;
    this.rescan();
  }

  // How far in from the coast the decay has reached, in blocks.
  reach() {
    const loss = 1 - this.world.integrity();
    return Math.min(26, 2 + this.clock * 0.065 + loss * 22);
  }

  // Rebuilds the candidate list. A column already counting keeps its fuse, so a widening
  // band only adds work; it never restarts a crack.
  rescan() {
    const world = this.world;
    const reach = this.reach();
    this.band = reach;
    const next = new Map();

    for (let x = 0; x < WORLD.sx; x += 1) {
      for (let z = 0; z < WORLD.sz; z += 1) {
        if (world.rimDistance(x, z) > reach) continue;
        const y = world.topGround(x, z);
        if (y < 0) continue;
        if (!world.isGround(x, y, z)) continue;

        if (world.isAnchored(x, y, z)) {
          if (world.stageAt(x, y, z) !== 0) world.setStage(x, y, z, 0);
          continue;
        }

        const key = `${x},${z}`;
        const previous = this.candidates.get(key);
        next.set(key, {
          x, y, z,
          t: previous ? previous.t : 0,
          total: previous ? previous.total : 26 + 42 * fuseNoise(x, z),
          stage: previous ? previous.stage : 0,
        });
      }
    }
    this.candidates = next;
  }

  candidateAt(x, z) {
    return this.candidates.get(`${x},${z}`) ?? null;
  }

  // Progress along a column's fuse, 0..1.
  threat(x, z) {
    const candidate = this.candidateAt(x, z);
    if (!candidate) return 0;
    return Math.min(1, candidate.t / candidate.total);
  }

  // A pick swing shakes the ground loose around it.
  disturb(x, y, z, radius = 5) {
    this.digPressure = Math.min(2.5, this.digPressure + 0.18);
    const r2 = radius * radius;
    for (const candidate of this.candidates.values()) {
      const dx = candidate.x - x;
      const dy = candidate.y - y;
      const dz = candidate.z - z;
      if (dx * dx + dy * dy + dz * dz <= r2) candidate.t += 9;
    }
  }

  update(dt) {
    this.clock += dt;
    this.digPressure = Math.max(0, this.digPressure - dt * 0.05);
    this.scanDelay -= dt;

    const pace = 1 + this.digPressure * 0.8 + this.clock * 0.004;
    const falling = [];

    for (const candidate of this.candidates.values()) {
      // A tree grown since this column joined the list saves it outright.
      if (this.world.isAnchored(candidate.x, candidate.y, candidate.z)) {
        if (candidate.stage !== 0) {
          this.world.setStage(candidate.x, candidate.y, candidate.z, 0);
        }
        falling.push(candidate);
        continue;
      }

      candidate.t += dt * pace;
      const ratio = candidate.t / candidate.total;
      const stage = ratio > BURN_AT ? 2 : ratio > WORN_AT ? 1 : 0;
      if (stage !== candidate.stage) {
        candidate.stage = stage;
        this.world.setStage(candidate.x, candidate.y, candidate.z, stage);
        this.onStage(candidate);
      }
      if (ratio >= 1) falling.push(candidate);
    }

    let collapsed = false;
    for (const candidate of falling) {
      this.candidates.delete(`${candidate.x},${candidate.z}`);
      if (this.world.isAnchored(candidate.x, candidate.y, candidate.z)) continue;
      if (this.dropColumn(candidate)) collapsed = true;
    }

    if (this.scanDelay > 0) return;
    if (collapsed) {
      this.scanDelay = 0.35;
      this.rescan();
      return;
    }
    if (this.reach() > this.band + 2) {
      this.scanDelay = 1.5;
      this.rescan();
    }
  }

  // Removes a column's ground from the turf down, stopping at the first block a tree
  // holds. Flowers standing on vanished turf fall with it.
  dropColumn(candidate) {
    const world = this.world;
    const removed = [];

    for (let y = candidate.y; y >= 0; y -= 1) {
      if (!world.isGround(candidate.x, y, candidate.z)) break;
      if (world.isAnchored(candidate.x, y, candidate.z)) break;
      const block = world.get(candidate.x, y, candidate.z);
      world.set(candidate.x, y, candidate.z, BLOCK.AIR);
      removed.push({ x: candidate.x, y, z: candidate.z, block });
    }
    if (removed.length === 0) return false;

    for (let y = candidate.y + 1; y <= candidate.y + 4; y += 1) {
      const above = world.get(candidate.x, y, candidate.z);
      if (above !== BLOCK.FLOWER) continue;
      world.set(candidate.x, y, candidate.z, BLOCK.AIR);
      removed.push({ x: candidate.x, y, z: candidate.z, block: above });
    }

    this.onCollapse(candidate, removed);
    return true;
  }
}
