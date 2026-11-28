// crumble.js — the island coming apart.
//
// Every column whose top ground sits inside the current rim band gets a countdown with
// three visible stages: 0 intact, 1 hairline fractures, 2 heated warning glow. When the
// countdown runs out the column's ground blocks drop away as rubble. Anchored ground is
// never a candidate, and mining near a candidate shortens its fuse.
//
// The band widens with time and with lost integrity, so a long run always ends the same way.

import { WORLD, BLOCK, BLOCKS } from './config.js';

// Stable per-column jitter so two neighbouring columns never fall on the same beat.
function columnHash(x, z, salt) {
  let h = Math.imul(x, 374761393) ^ Math.imul(z, 2147483647) ^ salt;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export class Crumble {
  constructor(world, handlers = {}) {
    this.world = world;
    this.onBreak = handlers.onBreak ?? (() => {});
    this.onStage = handlers.onStage ?? (() => {});
    this.candidates = new Map(); // "x,z" -> { x, y, z, t, total, stage }
    this.pressure = 0;           // recent digging, shortens every fuse
    this.band = 0;
    this.elapsed = 0;
    this.cooldown = 0;
    this.rebuild();
  }

  // How far in from the rim the decay has reached, in blocks.
  currentBand() {
    const loss = 1 - this.world.integrity();
    return Math.min(26, 2 + this.elapsed * 0.07 + loss * 22);
  }

  // Rebuilds the candidate list from the world. Existing entries keep their countdown,
  // so widening the band adds columns without restarting the ones already cracking.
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
        if (BLOCKS[world.get(x, y, z)]?.ground !== true) continue;
        if (world.isAnchored(x, y, z)) continue;

        const key = `${x},${z}`;
        const previous = this.candidates.get(key);
        next.set(key, {
          x, y, z,
          t: previous ? previous.t : 0,
          total: previous ? previous.total : 28 + 40 * columnHash(x, z, 17),
          stage: previous ? previous.stage : 0,
        });
      }
    }
    this.candidates = next;
  }

  // A pickaxe swing shakes the ground loose within a radius.
  disturb(x, y, z, radius = 5) {
    this.pressure = Math.min(2.5, this.pressure + 0.18);
    const r2 = radius * radius;
    for (const c of this.candidates.values()) {
      const dx = c.x - x;
      const dy = c.y - y;
      const dz = c.z - z;
      if (dx * dx + dy * dy + dz * dz <= r2) c.t += 9;
    }
  }

  update(dt) {
    this.elapsed += dt;
    this.pressure = Math.max(0, this.pressure - dt * 0.05);
    this.cooldown -= dt;

    const rate = 1 + this.pressure * 0.8 + this.elapsed * 0.004;
    const doomed = [];

    for (const c of this.candidates.values()) {
      // A tree grown since this column joined the list saves it outright.
      if (this.world.isAnchored(c.x, c.y, c.z)) {
        doomed.push(c);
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
      if (ratio >= 1) doomed.push(c);
    }

    let collapsed = false;
    for (const c of doomed) {
      this.candidates.delete(`${c.x},${c.z}`);
      if (this.world.isAnchored(c.x, c.y, c.z)) continue;

      // The whole ground column goes, stopping at the first anchored block.
      const removed = [];
      for (let y = c.y; y >= 0; y -= 1) {
        const block = this.world.get(c.x, y, c.z);
        if (BLOCKS[block]?.ground !== true) continue;
        if (this.world.isAnchored(c.x, y, c.z)) break;
        this.world.set(c.x, y, c.z, BLOCK.AIR);
        removed.push({ x: c.x, y, z: c.z, block });
      }
      if (removed.length > 0) {
        collapsed = true;
        this.onBreak(c, removed);
      }
    }

    // Newly exposed columns join the countdown; throttled so rebuild is not per-frame.
    if (this.cooldown <= 0) {
      if (collapsed) {
        this.cooldown = 0.35;
        this.rebuild();
      } else {
        const band = this.currentBand();
        if (band > this.band + 2) {
          this.cooldown = 1.5;
          this.rebuild();
        }
      }
    }
  }
}
