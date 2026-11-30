// world.js — the floating island as plain data.
//
// Blocks, tree claims and decay stages each live in one Uint8Array over the same grid.
// The island also owns the per-column rim radii the decay compares against, the counters
// integrity is computed from, and the set of 16x16 mesh tiles a change has dirtied.
//
// A write is never just a write: it updates the ground counters, drops a stale claim or
// crack, and queues every mesh tile whose faces can see the changed cell — including the
// neighbouring tile when the cell sits on a chunk seam.

import { WORLD, BLOCK, BLOCKS } from './config.js';
import { makeRng, coastNoise, keelNoise } from './random.js';

const NX = WORLD.sx;
const NY = WORLD.sy;
const NZ = WORLD.sz;
const CHUNK = WORLD.chunk;
const TILES_X = Math.ceil(NX / CHUNK);
const TILES_Z = Math.ceil(NZ / CHUNK);
const CX = NX / 2;
const CZ = NZ / 2;

export class World {
  constructor(seed = WORLD.seed) {
    this.seed = seed;
    this.blocks = new Uint8Array(NX * NY * NZ);
    this.claimed = new Uint8Array(NX * NY * NZ);
    this.cracks = new Uint8Array(NX * NY * NZ);       // 0 intact, 1 worn, 2 burning
    this.rim = new Float32Array(NX * NZ);             // coast radius per column
    this.dirty = new Set();                           // "cx,cz" mesh tiles
    this.groundCount = 0;
    this.claimedCount = 0;
    this.startGround = 0;

    this.generate();
    this.startGround = this.groundCount;
    this.dirty.clear();
  }

  // ---------------------------------------------------------------- addressing

  slot(x, y, z) {
    return x + NX * (z + NZ * y);
  }

  inside(x, y, z) {
    return x >= 0 && y >= 0 && z >= 0 && x < NX && y < NY && z < NZ;
  }

  tileOf(x, z) {
    return `${Math.floor(x / CHUNK)},${Math.floor(z / CHUNK)}`;
  }

  // A cell on a tile edge is visible from the tile beside it too.
  markDirty(x, z) {
    const cx = Math.floor(x / CHUNK);
    const cz = Math.floor(z / CHUNK);
    this.dirty.add(`${cx},${cz}`);
    if (x % CHUNK === 0 && cx > 0) this.dirty.add(`${cx - 1},${cz}`);
    if (x % CHUNK === CHUNK - 1 && cx < TILES_X - 1) this.dirty.add(`${cx + 1},${cz}`);
    if (z % CHUNK === 0 && cz > 0) this.dirty.add(`${cx},${cz - 1}`);
    if (z % CHUNK === CHUNK - 1 && cz < TILES_Z - 1) this.dirty.add(`${cx},${cz + 1}`);
  }

  // ---------------------------------------------------------------- reading

  get(x, y, z) {
    if (!this.inside(x, y, z)) return BLOCK.AIR;
    return this.blocks[this.slot(x, y, z)];
  }

  // Collision's only question: does this cell stop a body?
  solid(x, y, z) {
    if (!this.inside(x, y, z)) return false;
    return BLOCKS[this.blocks[this.slot(x, y, z)]]?.solid === true;
  }

  // Meshing's question: does this cell hide the face looking at it?
  hides(x, y, z) {
    if (!this.inside(x, y, z)) return false;
    const kind = this.blocks[this.slot(x, y, z)];
    return kind !== BLOCK.AIR && kind !== BLOCK.FLOWER;
  }

  isGround(x, y, z) {
    if (!this.inside(x, y, z)) return false;
    return BLOCKS[this.blocks[this.slot(x, y, z)]]?.ground === true;
  }

  isAnchored(x, y, z) {
    return this.inside(x, y, z) && this.claimed[this.slot(x, y, z)] === 1;
  }

  stageAt(x, y, z) {
    return this.inside(x, y, z) ? this.cracks[this.slot(x, y, z)] : 0;
  }

  // ---------------------------------------------------------------- writing

  setStage(x, y, z, stage) {
    if (!this.inside(x, y, z)) return;
    const i = this.slot(x, y, z);
    if (this.cracks[i] === stage) return;
    this.cracks[i] = stage;
    this.markDirty(x, z);
  }

  // Every write goes through set(). Returns true when the cell actually changed.
  set(x, y, z, kind) {
    if (!this.inside(x, y, z)) return false;
    const i = this.slot(x, y, z);
    const before = this.blocks[i];
    if (before === kind) return false;

    const wasGround = BLOCKS[before]?.ground === true;
    const isGround = BLOCKS[kind]?.ground === true;
    if (wasGround !== isGround) this.groundCount += isGround ? 1 : -1;
    // A replaced cell loses its claim whatever the new block is. Ground swapped for other
    // ground still has to release the old claim, or the held counter drifts upward.
    if (this.claimed[i] === 1) this.claimedCount -= 1;

    this.blocks[i] = kind;
    this.claimed[i] = 0;
    this.cracks[i] = 0;
    this.markDirty(x, z);
    return true;
  }

  // ---------------------------------------------------------------- column queries

  topAny(x, z) {
    if (x < 0 || z < 0 || x >= NX || z >= NZ) return -1;
    for (let y = NY - 1; y >= 0; y -= 1) {
      if (this.blocks[this.slot(x, y, z)] !== BLOCK.AIR) return y;
    }
    return -1;
  }

  // The highest solid cell: where the body would stand.
  topSolid(x, z) {
    if (x < 0 || z < 0 || x >= NX || z >= NZ) return -1;
    for (let y = NY - 1; y >= 0; y -= 1) {
      if (this.solid(x, y, z)) return y;
    }
    return -1;
  }

  // The highest cell that counts as ground, so a trunk or a flower never hides the turf
  // it sprouted from.
  topGround(x, z) {
    if (x < 0 || z < 0 || x >= NX || z >= NZ) return -1;
    for (let y = NY - 1; y >= 0; y -= 1) {
      if (this.isGround(x, y, z)) return y;
    }
    return -1;
  }

  // Radius of the coast at this column.
  rimAt(x, z) {
    if (x < 0 || z < 0 || x >= NX || z >= NZ) return 0;
    return this.rim[z * NX + x];
  }

  // How far inside the coast the column sits. Negative is open sky.
  rimDistance(x, z) {
    return this.rimAt(x, z) - Math.hypot(x + 0.5 - CX, z + 0.5 - CZ);
  }

  // Claims every ground cell inside a sphere; returns how many were newly held.
  anchorAround(cx, cy, cz, radius) {
    const r2 = radius * radius;
    const x0 = Math.max(0, Math.floor(cx - radius));
    const x1 = Math.min(NX - 1, Math.ceil(cx + radius));
    const y0 = Math.max(0, Math.floor(cy - radius));
    const y1 = Math.min(NY - 1, Math.ceil(cy + radius));
    const z0 = Math.max(0, Math.floor(cz - radius));
    const z1 = Math.min(NZ - 1, Math.ceil(cz + radius));
    let fresh = 0;

    for (let y = y0; y <= y1; y += 1) {
      for (let z = z0; z <= z1; z += 1) {
        for (let x = x0; x <= x1; x += 1) {
          const dx = x + 0.5 - cx;
          const dy = y + 0.5 - cy;
          const dz = z + 0.5 - cz;
          if (dx * dx + dy * dy + dz * dz > r2) continue;
          const i = this.slot(x, y, z);
          if (this.claimed[i] === 1) continue;
          const kind = this.blocks[i];
          if (BLOCKS[kind]?.ground !== true) continue;
          this.claimed[i] = 1;
          this.claimedCount += 1;
          fresh += 1;
          this.markDirty(x, z);
        }
      }
    }
    return fresh;
  }

  // 1 for an untouched island, 0 when no ground is left.
  integrity() {
    if (this.startGround === 0) return 1;
    return Math.max(0, Math.min(1, this.groundCount / this.startGround));
  }

  // Nearest crystal of either kind, for the moth that points the way. Scans each column
  // from the top down, so the answer is the first one a digger would reach.
  nearestCrystal(x, z, reach = 64) {
    let best = null;
    let bestDistance = reach * reach;
    for (let bx = 0; bx < NX; bx += 1) {
      const dx = bx + 0.5 - x;
      for (let bz = 0; bz < NZ; bz += 1) {
        const dz = bz + 0.5 - z;
        const flat = dx * dx + dz * dz;
        if (flat >= bestDistance) continue;
        for (let y = NY - 1; y >= 0; y -= 1) {
          const kind = this.blocks[this.slot(bx, y, bz)];
          if (kind !== BLOCK.CRYSTAL && kind !== BLOCK.SUN) continue;
          bestDistance = flat;
          best = { x: bx + 0.5, y: y + 0.5, z: bz + 0.5, sun: kind === BLOCK.SUN };
          break;
        }
      }
    }
    return best;
  }

  firstOf(kind) {
    for (let y = 0; y < NY; y += 1) {
      for (let z = 0; z < NZ; z += 1) {
        for (let x = 0; x < NX; x += 1) {
          if (this.blocks[this.slot(x, y, z)] === kind) return { x, y, z };
        }
      }
    }
    return null;
  }

  // ---------------------------------------------------------------- generation

  generate() {
    const rng = makeRng(this.seed * 7919 + 13);
    this.coast(rng);
    this.veins(rng);
    this.crystalCrowns(rng);
    this.sunCrystal(rng);
    this.flowers(rng);
  }

  // The coastline, the turf line and the tapering keel under it.
  coast(rng) {
    for (let x = 0; x < NX; x += 1) {
      for (let z = 0; z < NZ; z += 1) {
        const dist = Math.hypot(x + 0.5 - CX, z + 0.5 - CZ);
        const radius = 18.4 + 3.5 * coastNoise(x * 0.165, z * 0.165, this.seed + 3);
        this.rim[z * NX + x] = radius;
        if (dist > radius) continue;

        const rise = Math.round(2.3 * coastNoise(x * 0.095, z * 0.095, this.seed + 19));
        const sag = Math.round(2.4 * (dist / radius) ** 2);
        const top = WORLD.crown + rise - sag;
        const taper = Math.max(0, 1 - (dist / radius) ** 2);
        const depth = 3 + Math.round(15 * taper + 1.8 * keelNoise(x * 0.28, z * 0.28, this.seed));
        const bottom = Math.max(1, top - depth);

        for (let y = bottom; y <= top; y += 1) {
          let kind = BLOCK.STONE;
          if (y === top) kind = BLOCK.GRASS;
          else if (y > top - 4) kind = BLOCK.DIRT;
          this.blocks[this.slot(x, y, z)] = kind;
          this.groundCount += 1;
        }
      }
    }

    // A couple of stone spurs off the rim, so the silhouette is not a clean disc.
    for (let spur = 0; spur < 3; spur += 1) {
      const angle = rng.range(0, Math.PI * 2);
      const start = 10 + rng.range(0, 3);
      for (let step = 0; step < 5; step += 1) {
        const r = start + step * 1.5;
        const x = Math.round(CX + Math.cos(angle + step * 0.12) * r);
        const z = Math.round(CZ + Math.sin(angle + step * 0.12) * r);
        const top = this.topAny(x, z);
        if (top < 1) continue;
        for (let y = Math.max(1, top - 2); y <= top; y += 1) {
          if (this.blocks[this.slot(x, y, z)] !== BLOCK.AIR) continue;
          this.blocks[this.slot(x, y, z)] = y === top ? BLOCK.GRASS : BLOCK.STONE;
          this.groundCount += 1;
        }
      }
    }
  }

  // Buried crystal seams: short random walks that prefer to sink.
  veins(rng) {
    for (let vein = 0; vein < 18; vein += 1) {
      const angle = rng.range(0, Math.PI * 2);
      const distance = rng.range(3, 15);
      let x = Math.round(CX + Math.cos(angle) * distance);
      let z = Math.round(CZ + Math.sin(angle) * distance);
      const top = this.topAny(x, z);
      if (top < 3) continue;
      let y = Math.max(2, top - 3 - rng.int(6));
      const steps = 5 + rng.int(7);

      for (let step = 0; step < steps; step += 1) {
        if (this.get(x, y, z) === BLOCK.STONE) {
          this.blocks[this.slot(x, y, z)] = BLOCK.CRYSTAL;
        }
        x = Math.min(NX - 2, Math.max(1, x + rng.int(3) - 1));
        z = Math.min(NZ - 2, Math.max(1, z + rng.int(3) - 1));
        y = Math.max(1, Math.min(NY - 2, y + (rng.chance(0.6) ? -1 : 0) + (rng.chance(0.16) ? 1 : 0)));
      }
    }
  }

  // Crystals breaking the turf: the first shards are visible, so nobody has to guess
  // that mining is the point.
  crystalCrowns(rng) {
    let made = 0;
    for (let attempt = 0; attempt < 360 && made < 7; attempt += 1) {
      const angle = rng.range(0, Math.PI * 2);
      const distance = rng.range(4.5, 13);
      const x = Math.round(CX + Math.cos(angle) * distance);
      const z = Math.round(CZ + Math.sin(angle) * distance);
      const y = this.topGround(x, z);
      if (y < 2) continue;
      if (this.get(x, y, z) !== BLOCK.GRASS || this.get(x, y + 1, z) !== BLOCK.AIR) continue;
      this.blocks[this.slot(x, y, z)] = BLOCK.CRYSTAL;

      const ox = x + (rng.chance(0.5) ? -1 : 1);
      const oz = z + (rng.chance(0.5) ? -1 : 1);
      if (this.topGround(ox, oz) === y
        && this.get(ox, y, oz) === BLOCK.GRASS
        && this.get(ox, y + 1, oz) === BLOCK.AIR) {
        this.blocks[this.slot(ox, y, oz)] = BLOCK.CRYSTAL;
      }
      made += 1;
    }
  }

  // One gold prize near the core, buried deep enough that digging is the only way.
  sunCrystal(rng) {
    let x = Math.round(CX) + 2;
    let z = Math.round(CZ) - 2;
    let y = Math.max(3, this.topGround(x, z) - 8);
    for (let probe = 0; probe < 14; probe += 1) {
      if (this.get(x, y, z) === BLOCK.STONE) {
        this.blocks[this.slot(x, y, z)] = BLOCK.SUN;
        return;
      }
      y -= 1;
      if (y < 2) break;
    }
    // A dead column would be unlucky; fall back to any stone near the core.
    for (let attempt = 0; attempt < 60; attempt += 1) {
      x = Math.round(CX) + rng.int(5) - 2;
      z = Math.round(CZ) + rng.int(5) - 2;
      const top = this.topGround(x, z);
      if (top < 6) continue;
      const probe = top - 5 - rng.int(5);
      if (this.get(x, probe, z) === BLOCK.STONE) {
        this.blocks[this.slot(x, probe, z)] = BLOCK.SUN;
        return;
      }
    }
  }

  // Glowseed blooms. They are the only seed source, so there are always at least ten.
  flowers(rng) {
    let grown = 0;
    for (let attempt = 0; attempt < 500 && grown < 12; attempt += 1) {
      const x = 5 + rng.int(NX - 10);
      const z = 5 + rng.int(NZ - 10);
      const y = this.topAny(x, z);
      if (y < 1 || y >= NY - 2) continue;
      if (this.get(x, y, z) !== BLOCK.GRASS || this.get(x, y + 1, z) !== BLOCK.AIR) continue;
      this.blocks[this.slot(x, y + 1, z)] = BLOCK.FLOWER;
      grown += 1;
    }
  }
}
