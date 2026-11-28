// The voxel world: a seeded floating island, its crystal veins and flowers, the anchored set
// that the root trees protect, and the decay stage of each block close to the rim.
// Storage is one flat Uint8Array per property; index = (y * sz + z) * sx + x.

import { WORLD, BLOCK, BLOCKS } from './config.js';
import { makeRng, fbm2 } from './random.js';

const { sx, sy, sz, surface } = WORLD;

export class World {
  constructor(seed) {
    this.seed = seed;
    this.data = new Uint8Array(sx * sy * sz);
    this.anchored = new Uint8Array(sx * sy * sz);
    this.stage = new Uint8Array(sx * sy * sz);
    this.anchoredCount = 0;
    this.groundCount = 0;
    this.initialGround = 0;
    this.dirty = new Set();
    this.rim = new Float32Array(sx * sz);
    this.generate();
    this.initialGround = this.groundCount;
  }

  index(x, y, z) {
    return (y * sz + z) * sx + x;
  }

  inside(x, y, z) {
    return x >= 0 && y >= 0 && z >= 0 && x < sx && y < sy && z < sz;
  }

  get(x, y, z) {
    if (!this.inside(x, y, z)) return BLOCK.AIR;
    return this.data[this.index(x, y, z)];
  }

  isSolid(x, y, z) {
    const block = this.get(x, y, z);
    return block !== BLOCK.AIR && !!BLOCKS[block]?.solid;
  }

  isOpaque(x, y, z) {
    const block = this.get(x, y, z);
    return block !== BLOCK.AIR && block !== BLOCK.FLOWER;
  }

  isAnchored(x, y, z) {
    if (!this.inside(x, y, z)) return false;
    return this.anchored[this.index(x, y, z)] === 1;
  }

  stageAt(x, y, z) {
    if (!this.inside(x, y, z)) return 0;
    return this.stage[this.index(x, y, z)];
  }

  setStage(x, y, z, stage) {
    if (!this.inside(x, y, z)) return;
    this.stage[this.index(x, y, z)] = stage;
  }

  markDirty(x, z) {
    this.dirty.add(`${Math.floor(x / WORLD.chunk)},${Math.floor(z / WORLD.chunk)}`);
  }

  // Writes a block and keeps the counters and dirty chunks honest.
  set(x, y, z, block) {
    if (!this.inside(x, y, z)) return;
    const i = this.index(x, y, z);
    const previous = this.data[i];
    if (previous === block) return;
    const wasGround = previous !== BLOCK.AIR && !!BLOCKS[previous]?.ground;
    const isGround = block !== BLOCK.AIR && !!BLOCKS[block]?.ground;
    if (wasGround && !isGround) {
      this.groundCount -= 1;
      if (this.anchored[i]) this.anchoredCount -= 1;
    } else if (!wasGround && isGround) {
      this.groundCount += 1;
    }
    this.anchored[i] = 0;
    this.stage[i] = 0;
    this.data[i] = block;
    this.markDirty(x, z);
  }

  topSolid(x, z) {
    for (let y = sy - 1; y >= 0; y -= 1) {
      if (this.get(x, y, z) !== BLOCK.AIR) return y;
    }
    return -1;
  }

  // Highest block that counts as island ground, ignoring trees and flowers standing on it.
  topGround(x, z) {
    for (let y = sy - 1; y >= 0; y -= 1) {
      if (BLOCKS[this.get(x, y, z)]?.ground) return y;
    }
    return -1;
  }

  // Anchors every ground block in a sphere; returns how many blocks that protected for the first time.
  anchorAround(cx, cy, cz, radius) {
    let fresh = 0;
    const r2 = radius * radius;
    for (let y = Math.max(0, Math.floor(cy - radius)); y <= Math.min(sy - 1, Math.ceil(cy + radius)); y += 1) {
      for (let z = Math.max(0, Math.floor(cz - radius)); z <= Math.min(sz - 1, Math.ceil(cz + radius)); z += 1) {
        for (let x = Math.max(0, Math.floor(cx - radius)); x <= Math.min(sx - 1, Math.ceil(cx + radius)); x += 1) {
          const dx = x + 0.5 - cx;
          const dy = y + 0.5 - cy;
          const dz = z + 0.5 - cz;
          if (dx * dx + dy * dy + dz * dz > r2) continue;
          const i = this.index(x, y, z);
          if (!BLOCKS[this.data[i]]?.ground) continue;
          if (!this.anchored[i]) {
            this.anchored[i] = 1;
            this.anchoredCount += 1;
            fresh += 1;
            this.markDirty(x, z);
          }
        }
      }
    }
    return fresh;
  }

  integrity() {
    if (this.initialGround === 0) return 1;
    return Math.max(0, Math.min(1, this.groundCount / this.initialGround));
  }

  // A column's distance from the island's centre line, used by the crumble to find the rim.
  rimDistance(x, z) {
    return Math.hypot(x + 0.5 - sx / 2, z + 0.5 - sz / 2);
  }

  generate() {
    const rng = makeRng(this.seed * 7919 + 13);
    const cx = sx / 2;
    const cz = sz / 2;

    for (let x = 0; x < sx; x += 1) {
      for (let z = 0; z < sz; z += 1) {
        const dx = x + 0.5 - cx;
        const dz = z + 0.5 - cz;
        const distance = Math.hypot(dx, dz);
        const rim = 19.4 + 2.6 * fbm2(x * 0.13, z * 0.13, this.seed + 11);
        this.rim[z * sx + x] = rim;
        if (distance > rim) continue;

        const top = surface + Math.round(2.3 * fbm2(x * 0.11, z * 0.11, this.seed + 21));
        const taper = Math.max(0, 1 - (distance / rim) ** 2);
        const depth = 2 + Math.round(14 * taper + 1.5 * fbm2(x * 0.3, z * 0.3, this.seed + 31));
        const bottom = Math.max(1, top - depth);

        for (let y = bottom; y <= top; y += 1) {
          let block = BLOCK.STONE;
          if (y === top) block = BLOCK.GRASS;
          else if (y > top - 4) block = BLOCK.DIRT;
          const i = this.index(x, y, z);
          this.data[i] = block;
          if (BLOCKS[block].ground) this.groundCount += 1;
        }
      }
    }

    // Crystal veins: small blobs of skyblue ore embedded in the rock, some just under the turf.
    for (let cluster = 0; cluster < 18; cluster += 1) {
      const angle = rng.range(0, Math.PI * 2);
      const distance = rng.range(2, 15);
      const bx = Math.floor(cx + Math.cos(angle) * distance);
      const bz = Math.floor(cz + Math.sin(angle) * distance);
      const top = this.topSolid(bx, bz);
      if (top < 0) continue;
      const by = top - rng.int(5) - 1;
      const size = 2 + rng.int(2);
      for (let k = 0; k < 4 + rng.int(4); k += 1) {
        const x = Math.max(1, Math.min(sx - 2, bx + rng.int(size + 1) - 1));
        const z = Math.max(1, Math.min(sz - 2, bz + rng.int(size + 1) - 1));
        const y = Math.max(1, Math.min(sy - 2, by + rng.int(2) - 1));
        if (this.get(x, y, z) === BLOCK.STONE) this.set(x, y, z, BLOCK.CRYSTAL);
      }
    }

    // Crystal flowers on the turf: the only source of glowseeds.
    let planted = 0;
    let guard = 0;
    while (planted < 9 && guard < 400) {
      guard += 1;
      const x = 6 + rng.int(sx - 12);
      const z = 6 + rng.int(sz - 12);
      const y = this.topSolid(x, z);
      if (y < 0 || y >= sy - 2) continue;
      if (this.get(x, y, z) !== BLOCK.GRASS || this.get(x, y + 1, z) !== BLOCK.AIR) continue;
      this.set(x, y + 1, z, BLOCK.FLOWER);
      planted += 1;
    }

    this.dirty.clear();
  }
}
