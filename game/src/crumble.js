// The twist: the island is falling apart. Each exposed column near the rim gets a countdown
// in three visible stages — hairline cracks, then a heated glow, then it drops away as a
// column of rubble. Working near the edge hurries it along. Anchored blocks are immune:
// a column whose top block is anchored leaves the list before its countdown can finish.

import { WORLD, BLOCK, BLOCKS } from './config.js';

function hashOf(x, z, salt) {
  let h = Math.imul(x, 374761393) ^ Math.imul(z, 2147483647) ^ salt;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export class Crumble {
  constructor(world, { onBreak, onStage }) {
    this.world = world;
    this.onBreak = onBreak || (() => {});
    this.onStage = onStage || (() => {});
    this.candidates = new Map();
    this.pressure = 0;
    this.band = 0;
    this.elapsed = 0;
    this.cooldown = 0;
    this.rebuild();
  }

  // The band of crumbling ground widens as time passes and the island thins out.
  currentBand() {
    const integrity = this.world.integrity();
    return Math.min(26, 2 + this.elapsed * 0.07 + (1 - integrity) * 22);
  }

  rebuild() {
    const world = this.world;
    const band = this.currentBand();
    this.band = band;
    const next = new Map();
    for (let x = 0; x < WORLD.sx; x += 1) {
      for (let z = 0; z < WORLD.sz; z += 1) {
        const rim = world.rim[z * WORLD.sx + x];
        if (!rim) continue;
        if (rim - world.rimDistance(x, z) > band) continue;
        const y = world.topGround(x, z);
        if (y < 0) continue;
        const block = world.get(x, y, z);
        if (!BLOCKS[block]?.ground) continue;
        if (world.isAnchored(x, y, z)) continue;
        const key = `${x},${z}`;
        const previous = this.candidates.get(key);
        next.set(key, {
          x, y, z,
          t: previous ? previous.t : 0,
          total: previous ? previous.total : 28 + 40 * hashOf(x, z, 17),
          stage: previous ? previous.stage : 0,
        });
      }
    }
    this.candidates = next;
  }

  // Mining near the edge shakes the ground loose.
  disturb(x, y, z, radius = 5) {
    this.pressure = Math.min(2.5, this.pressure + 0.18);
    for (const c of this.candidates.values()) {
      const dx = c.x - x;
      const dy = c.y - y;
      const dz = c.z - z;
      if (dx * dx + dy * dy + dz * dz <= radius * radius) c.t += 9;
    }
  }

  update(dt) {
    this.elapsed += dt;
    this.pressure = Math.max(0, this.pressure - dt * 0.05);
    this.cooldown -= dt;

    const rate = 1 + this.pressure * 0.8 + this.elapsed * 0.004;
    const falling = [];
    for (const c of this.candidates.values()) {
      if (this.world.isAnchored(c.x, c.y, c.z)) {
        falling.push(c);
        continue;
      }
      c.t += dt * rate;
      const ratio = c.t / c.total;
      const stage = ratio > 0.86 ? 2 : ratio > 0.55 ? 1 : 0;
      if (stage !== c.stage) {
        c.stage = stage;
        this.world.setStage(c.x, c.y, c.z, stage);
        this.world.markDirty(c.x, c.z);
        this.onStage(c);
      }
      if (ratio >= 1) falling.push(c);
    }

    let broke = false;
    for (const c of falling) {
      this.candidates.delete(`${c.x},${c.z}`);
      if (this.world.isAnchored(c.x, c.y, c.z)) continue;
      const removed = [];
      for (let y = c.y; y >= 0; y -= 1) {
        const block = this.world.get(c.x, y, c.z);
        if (!BLOCKS[block]?.ground) continue;
        if (this.world.isAnchored(c.x, y, c.z)) break;
        this.world.set(c.x, y, c.z, BLOCK.AIR);
        removed.push({ x: c.x, y, z: c.z, block });
      }
      if (removed.length > 0) {
        broke = true;
        this.onBreak(c, removed);
      }
    }

    // Newly exposed columns join the countdown, occasionally rather than every frame.
    if (broke && this.cooldown <= 0) {
      this.cooldown = 0.35;
      this.rebuild();
    } else if (this.cooldown <= 0) {
      const band = this.currentBand();
      if (band > this.band + 2) {
        this.cooldown = 1.5;
        this.rebuild();
      }
    }
  }
}
