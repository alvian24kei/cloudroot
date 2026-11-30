// mesher.js — voxels into triangles.
//
// Each 16 x 16 mesh tile becomes four merged surfaces: the lit terrain, the gold aura
// around a buried Sun crystal, the cyan claim of ground a tree holds, and the ember of
// ground running out of time. A face is drawn only when the cell in front of it is
// transparent, except for the Sun aura, which is deliberately drawn through rock so a
// warm patch of turf is the only hint that something is buried beneath.
//
// The six cube faces are typed out once, with corners already wound counter-clockwise as
// seen from outside, so the index buffer never depends on runtime maths.

import * as THREE from '../vendor/three.module.min.js';
import { WORLD, BLOCK, BLOCKS, TILE, WEATHER } from './config.js';
import { tileUv } from './textures.js';
import { voxelHash } from './random.js';

const NX = WORLD.sx;
const NY = WORLD.sy;
const NZ = WORLD.sz;

// key: which atlas face this quad uses. n: outward normal. corners: unit-cube offsets in
// CCW order from outside. uv: matching [u, v] on the tile. light: a baked face shade.
const QUADS = [
  {
    key: 'top', n: [0, 1, 0], light: 1,
    corners: [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]],
    uv: [[0, 0], [0, 1], [1, 1], [1, 0]],
  },
  {
    key: 'under', n: [0, -1, 0], light: 0.44,
    corners: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]],
    uv: [[0, 1], [1, 1], [1, 0], [0, 0]],
  },
  {
    key: 'side', n: [1, 0, 0], light: 0.88,
    corners: [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]],
    uv: [[0, 1], [0, 0], [1, 0], [1, 1]],
  },
  {
    key: 'side', n: [-1, 0, 0], light: 0.79,
    corners: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]],
    uv: [[0, 1], [1, 1], [1, 0], [0, 0]],
  },
  {
    key: 'side', n: [0, 0, 1], light: 0.92,
    corners: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]],
    uv: [[0, 1], [1, 1], [1, 0], [0, 0]],
  },
  {
    key: 'side', n: [0, 0, -1], light: 0.74,
    corners: [[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]],
    uv: [[1, 1], [1, 0], [0, 0], [0, 1]],
  },
];

const CLAIM_RGB = [0.16, 0.76, 0.88];
const CRACK_RGB = [0.5, 0.12, 0.03];
const BURN_RGB = [1, 0.33, 0.05];
const SUN_RGB = [1, 0.72, 0.16];

// Vertex colours for the three crack stages: intact, hairline, heated.
const STAGE_TINT = [
  [1, 1, 1],
  [1.06, 0.93, 0.86],
  [1.16, 0.68, 0.5],
];

// A geometry being written vertex by vertex. One quad is four positions, four normals,
// four colours, four UVs and two triangles.
class MeshBuffer {
  constructor() {
    this.pos = [];
    this.nrm = [];
    this.col = [];
    this.uv = [];
    this.quads = 0;
  }

  quad(face, x, y, z, tile, rgb, lift) {
    const uv = tileUv(tile);
    const [r, g, b] = rgb;
    for (let v = 0; v < 4; v += 1) {
      const corner = face.corners[v];
      this.pos.push(
        x + corner[0] + face.n[0] * lift,
        y + corner[1] + face.n[1] * lift,
        z + corner[2] + face.n[2] * lift,
      );
      this.nrm.push(face.n[0], face.n[1], face.n[2]);
      this.col.push(r, g, b);
      const [su, sv] = face.uv[v];
      this.uv.push(
        uv.u0 + (uv.u1 - uv.u0) * su,
        uv.v0 + (uv.v1 - uv.v0) * sv,
      );
    }
    this.quads += 1;
  }

  geometry() {
    if (this.quads === 0) return null;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));

    const index = new Uint32Array(this.quads * 6);
    for (let q = 0; q < this.quads; q += 1) {
      const base = q * 4;
      index[q * 6] = base;
      index[q * 6 + 1] = base + 1;
      index[q * 6 + 2] = base + 2;
      index[q * 6 + 3] = base;
      index[q * 6 + 4] = base + 2;
      index[q * 6 + 5] = base + 3;
    }
    geometry.setIndex(new THREE.BufferAttribute(index, 1));
    geometry.computeBoundingSphere();
    return geometry;
  }
}

// The face a block shows in a given condition: plain, hairline or burning.
function faceTile(kind, key, stage) {
  const base = BLOCKS[kind].faces[key];
  if (stage === 0) return base;
  const pair = WEATHER[base];
  if (!pair) return base;
  return pair[stage === 2 ? 1 : 0];
}

// Shade + block tint + a little per-voxel jitter. Held ground leans cooler, so saved
// blocks read differently even before their cyan shell is seen.
function shade(kind, faceLight, jitter, held) {
  const tint = BLOCKS[kind].tint;
  let r = (((tint >> 16) & 255) / 255) * faceLight * jitter;
  let g = (((tint >> 8) & 255) / 255) * faceLight * jitter;
  let b = ((tint & 255) / 255) * faceLight * jitter;
  if (held) {
    r *= 0.78;
    g *= 1.0;
    b *= 1.16;
  }
  return [r, g, b];
}

// Build one mesh tile. Any of the four surfaces may come back null.
export function buildChunk(world, tx, tz) {
  const body = new MeshBuffer();
  const aura = new MeshBuffer();
  const claim = new MeshBuffer();
  const ember = new MeshBuffer();

  const x0 = tx * WORLD.chunk;
  const z0 = tz * WORLD.chunk;
  const x1 = Math.min(NX, x0 + WORLD.chunk);
  const z1 = Math.min(NZ, z0 + WORLD.chunk);

  for (let x = x0; x < x1; x += 1) {
    for (let z = z0; z < z1; z += 1) {
      for (let y = 0; y < NY; y += 1) {
        const kind = world.get(x, y, z);
        if (kind === BLOCK.AIR || kind === BLOCK.FLOWER) continue;

        const stage = world.stageAt(x, y, z);
        const held = world.isAnchored(x, y, z);
        const jitter = 0.91 + 0.09 * voxelHash(x, y, z);
        const warm = STAGE_TINT[stage] ?? STAGE_TINT[0];

        for (const face of QUADS) {
          const [nx, ny, nz] = face.n;

          // The Sun's aura is painted on all six faces, through anything.
          if (kind === BLOCK.SUN) {
            aura.quad(face, x, y, z, faceTile(kind, face.key, stage), SUN_RGB, 0.035);
          }

          if (world.hides(x + nx, y + ny, z + nz)) continue;

          const tile = faceTile(kind, face.key, stage);
          const base = shade(kind, face.light, jitter, held);
          body.quad(face, x, y, z, tile, [
            base[0] * warm[0], base[1] * warm[1], base[2] * warm[2],
          ], 0);

          if (held) claim.quad(face, x, y, z, tile, CLAIM_RGB, 0.008);
          if (stage > 0) {
            ember.quad(face, x, y, z, tile, stage === 2 ? BURN_RGB : CRACK_RGB, 0.018);
          }
        }
      }
    }
  }

  return {
    solid: body.geometry(),
    sun: aura.geometry(),
    held: claim.geometry(),
    dying: ember.geometry(),
  };
}

// Crystal blooms are two crossed cut-out quads. Each leans a slightly different way, so a
// field of them never looks stamped from one die.
export function buildFlowers(world) {
  const pos = [];
  const nrm = [];
  const uv = [];
  const art = tileUv(TILE.FLOWER);
  const inset = 0.1;
  const reach = 0.4;

  for (let x = 0; x < NX; x += 1) {
    for (let z = 0; z < NZ; z += 1) {
      for (let y = 0; y < NY; y += 1) {
        if (world.get(x, y, z) !== BLOCK.FLOWER) continue;
        const lean = voxelHash(x, y, z) * 0.15;
        const mx = x + 0.5;
        const mz = z + 0.5;
        const top = y + 0.86 + lean;
        const crosses = [
          [[mx - reach, mz - reach], [mx + reach, mz + reach]],
          [[mx - reach, mz + reach], [mx + reach, mz - reach]],
        ];
        for (const [a, b] of crosses) {
          pos.push(a[0], y, a[1], b[0], y, b[1], b[0], top, b[1], a[0], top, a[1]);
          for (let v = 0; v < 4; v += 1) nrm.push(0, 1, 0);
          uv.push(
            art.u0 + inset, art.v0,
            art.u1 - inset, art.v0,
            art.u1 - inset, art.v1,
            art.u0 + inset, art.v1,
          );
        }
      }
    }
  }

  if (pos.length === 0) return null;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));

  const count = pos.length / 12;
  const index = new Uint32Array(count * 6);
  for (let q = 0; q < count; q += 1) {
    const base = q * 4;
    index[q * 6] = base;
    index[q * 6 + 1] = base + 1;
    index[q * 6 + 2] = base + 2;
    index[q * 6 + 3] = base;
    index[q * 6 + 4] = base + 2;
    index[q * 6 + 5] = base + 3;
  }
  geometry.setIndex(new THREE.BufferAttribute(index, 1));
  geometry.computeBoundingSphere();
  return geometry;
}
