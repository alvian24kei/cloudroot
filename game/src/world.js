// world.js — the island itself.
//
// One flat Uint8Array holds block ids; two parallel arrays hold the two extra facts the
// crumble needs: whether a cell is anchored by a root tree, and which decay stage a
// crumbling column has reached. index = (y * sz + z) * sx + x throughout.
//
// The world also owns the counters that integrity is derived from, and the set of
// chunks that changed, which is what keeps meshing incremental.

import { WORLD, BLOCK, BLOCKS } from './config.js';
import { makeRng, fbm2 } from './random.js';

const { sx, sy, sz, surface } = WORLD;

export class World {
  constructor(seed) {
    this.seed = seed;
    this.data = new Uint8Array(sx * sy * sz);
    this.anchored = new Uint8Array(sx * sy * sz);
    this.stage = new Uint8Array(sx * sy * sz);
    this.groundCount = 0;
    this.anchoredCount = 0;
    this.initialGround = 0;
    this.dirty = new Set();
    this.rim = new Float32Array(sx * sz); // per-column rim radius, used by the crumble
    this.generate();
    this.initialGround = this.groundCount;
  }

  // ------------------------------------------------------------- addressing

  index(x, y, z) {
    return (y * sz + z) * sx + x;
  }

  inside(x, y, z) {
    return x >= 0 && y >= 0 && z >= 0 && x < sx && y < sy && z < sz;
  }

  // ------------------------------------------------------------- reading

  get(x, y, z) {
    return this.inside(x, y, z) ? this.data[this.index(x, y, z)] : BLOCK.AIR;
  }

  isSolid(x, y, z) {
    const block = this.get(x, y, z);
    return block !== BLOCK.AIR && BLOCKS[block].solid === true;
  }

  // Opaque means "hides the face of its neighbour": flowers are drawn as cutouts.
  isOpaque(x, y, z) {
    const block = this.get(x, y, z);
    return block !== BLOCK.AIR && block !== BLOCK.FLOWER;
  }

  isAnchored(x, y, z) {
    return this.inside(x, y, z) && this.anchored[this.index(x, y, z)] === 1;
  }

  stageAt(x, y, z) {
    return this.inside(x, y, z) ? this.stage[this.index(x, y, z)] : 0;
  }

  setStage(x, y, z, stage) {
    if (this.inside(x, y, z)) this.stage[this.index(x, y, z)] = stage;
  }

  markDirty(x, z) {
    this.dirty.add(`${Math.floor(x / WORLD.chunk)},${Math.floor(z / WORLD.chunk)}`);
  }

  // ------------------------------------------------------------- writing

  // The single write path. Keeps ground/anchored counters and the dirty set in step,
  // and clears any decay state that belonged to the old block.
  set(x, y, z, block) {
    if (!this.inside(x, y, z)) return;
    const i = this.index(x, y, z);
    const previous = this.data[i];
    if (previous === block) return;

    const wasGround = previous !== BLOCK.AIR && BLOCKS[previous].ground === true;
    const nowGround = block !== BLOCK.AIR && BLOCKS[block].ground === true;
    if (wasGround && !nowGround) {
      this.groundCount -= 1;
      if (this.anchored[i] === 1) this.anchoredCount -= 1;
    } else if (!wasGround && nowGround) {
      this.groundCount += 1;
    }

    this.anchored[i] = 0;
    this.stage[i] = 0;
    this.data[i] = block;
    this.markDirty(x, z);
  }

  // ------------------------------------------------------------- queries

  topSolid(x, z) {
    for (let y = sy - 1; y >= 0; y -= 1) {
      if (this.get(x, y, z) !== BLOCK.AIR) return y;
    }
    return -1;
  }

  // The highest block that counts as island ground, so trees and flowers standing on
  // the turf do not shadow the column they grow from.
  topGround(x, z) {
    for (let y = sy - 1; y >= 0; y -= 1) {
      const block = this.get(x, y, z);
      if (block !== BLOCK.AIR && BLOCKS[block].ground === true) return y;
    }
    return -1;
  }

  // Protects every ground block inside a sphere. Returns how many were newly anchored,
  // which is what the score counts.
  anchorAround(cx, cy, cz, radius) {
    let fresh = 0;
    const r2 = radius * radius;
    const y0 = Math.max(0, Math.floor(cy - radius));
    const y1 = Math.min(sy - 1, Math.ceil(cy + radius));
    const z0 = Math.max(0, Math.floor(cz - radius));
    const z1 = Math.min(sz - 1, Math.ceil(cz + radius));
    const x0 = Math.max(0, Math.floor(cx - radius));
    const x1 = Math.min(sx - 1, Math.ceil(cx + radius));

    for (let y = y0; y <= y1; y += 1) {
      for (let z = z0; z <= z1; z += 1) {
        for (let x = x0; x <= x1; x += 1) {
          const ox = x + 0.5 - cx;
          const oy = y + 0.5 - cy;
          const oz = z + 0.5 - cz;
          if (ox * ox + oy * oy + oz * oz > r2) continue;
          const i = this.index(x, y, z);
          const block = this.data[i];
          if (block === BLOCK.AIR || BLOCKS[block].ground !== true) continue;
          if (this.anchored[i] === 1) continue;
          this.anchored[i] = 1;
          this.anchoredCount += 1;
          fresh += 1;
          this.markDirty(x, z);
        }
      }
    }
    return fresh;
  }

  // 1 is a whole island, 0 is one with no ground left.
  integrity() {
    if (this.initialGround === 0) return 1;
    return Math.max(0, Math.min(1, this.groundCount / this.initialGround));
  }

  // Distance from the island's centre line; the crumble compares it with the rim radius.
  rimDistance(x, z) {
    return Math.hypot(x + 0.5 - sx / 2, z + 0.5 - sz / 2);
  }

  // ------------------------------------------------------------- generation

  generate() {
    const rng = makeRng(this.seed * 7919 + 13);
    const cx = sx / 2;
    const cz = sz / 2;

    // 1. The coast: a noisy radius per column, with a jagged, tapering underside so the
    //    island reads as a rock hanging in the sky rather than a flat slab.
    for (let x = 0; x < sx; x += 1) {
      for (let z = 0; z < sz; z += 1) {
        const distance = Math.hypot(x + 0.5 - cx, z + 0.5 - cz);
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

    // 2. Crystal veins: small pockets of sky-blue ore buried in the rock, a few of them
    //    just under the turf so a shallow dig pays off.
    for (let vein = 0; vein < 18; vein += 1) {
      const angle = rng.range(0, Math.PI * 2);
      const distance = rng.range(2, 15);
      const bx = Math.floor(cx + Math.cos(angle) * distance);
      const bz = Math.floor(cz + Math.sin(angle) * distance);
      const top = this.topSolid(bx, bz);
      if (top < 0) continue;

      const by = top - rng.int(5) - 1;
      const size = 2 + rng.int(2);
      const pieces = 4 + rng.int(4);
      for (let piece = 0; piece < pieces; piece += 1) {
        const x = Math.max(1, Math.min(sx - 2, bx + rng.int(size + 1) - 1));
        const z = Math.max(1, Math.min(sz - 2, bz + rng.int(size + 1) - 1));
        const y = Math.max(1, Math.min(sy - 2, by + rng.int(2) - 1));
        if (this.get(x, y, z) === BLOCK.STONE) this.set(x, y, z, BLOCK.CRYSTAL);
      }
    }

    // 3. Crystal flowers on the turf: the only source of glowseeds, so the island always
    //    starts with a handful of them spread out from the middle.
    let planted = 0;
    let attempts = 0;
    while (planted < 9 && attempts < 400) {
      attempts += 1;
      const x = 6 + rng.int(sx - 12);
      const z = 6 + rng.int(sz - 12);
      const y = this.topSolid(x, z);
      if (y < 0 || y >= sy - 2) continue;
      if (this.get(x, y, z) !== BLOCK.GRASS || this.get(x, y + 1, z) !== BLOCK.AIR) continue;
      this.set(x, y + 1, z, BLOCK.FLOWER);
      planted += 1;
    }

    // Generation is not a change the mesher needs to hear about: everything is built at once.
    this.dirty.clear();
  }
}
