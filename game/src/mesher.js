// Turns the voxel grid into a handful of merged meshes: one solid mesh and one faint
// glow shell per 16x16 chunk, plus a single mesh for the crystal flowers.
// Faces between two blocks are never emitted, so the draw calls stay in single digits.

import * as THREE from '../vendor/three.module.min.js';
import { WORLD, BLOCK, BLOCKS, CRACK_TILES, GLOW_TILES, TILE } from './config.js';
import { tileUv } from './textures.js';

const { sx, sy, sz } = WORLD;

// Corners are counter-clockwise seen from outside, so front faces point outward.
const FACES = [
  { dir: [0, 0, 1], slot: 'side', shade: 0.78, corners: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], uvs: [[0, 0], [1, 0], [1, 1], [0, 1]] },
  { dir: [0, 0, -1], slot: 'side', shade: 0.7, corners: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], uvs: [[0, 0], [1, 0], [1, 1], [0, 1]] },
  { dir: [1, 0, 0], slot: 'side', shade: 0.88, corners: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], uvs: [[0, 0], [1, 0], [1, 1], [0, 1]] },
  { dir: [-1, 0, 0], slot: 'side', shade: 0.84, corners: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], uvs: [[0, 0], [1, 0], [1, 1], [0, 1]] },
  { dir: [0, 1, 0], slot: 'top', shade: 1, corners: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], uvs: [[0, 0], [1, 0], [1, 1], [0, 1]] },
  { dir: [0, -1, 0], slot: 'bottom', shade: 0.46, corners: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], uvs: [[0, 0], [1, 0], [1, 1], [0, 1]] },
];

function hash3(x, y, z) {
  let h = Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function faceTile(block, slot, stage) {
  const base = BLOCKS[block].tiles[slot];
  if (stage === 1) return CRACK_TILES[base] ?? base;
  if (stage === 2) return GLOW_TILES[base] ?? base;
  return base;
}

class MeshBuilder {
  constructor() {
    this.positions = [];
    this.normals = [];
    this.colors = [];
    this.uvs = [];
    this.indices = [];
  }

  quad(face, ox, oy, oz, scale, tile, color, offset = 0) {
    const uv = tileUv(tile);
    const start = this.positions.length / 3;
    for (let i = 0; i < 4; i += 1) {
      const c = face.corners[i];
      this.positions.push(
        ox + 0.5 + (c[0] - 0.5) * scale + face.dir[0] * offset,
        oy + 0.5 + (c[1] - 0.5) * scale + face.dir[1] * offset,
        oz + 0.5 + (c[2] - 0.5) * scale + face.dir[2] * offset,
      );
      this.normals.push(face.dir[0], face.dir[1], face.dir[2]);
      this.colors.push(color[0], color[1], color[2]);
      const t = face.uvs[i];
      this.uvs.push(uv.u0 + (uv.u1 - uv.u0) * t[0], uv.v0 + (uv.v1 - uv.v0) * t[1]);
    }
    this.indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
  }

  build() {
    if (this.positions.length === 0) return null;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2));
    geometry.setIndex(this.indices);
    geometry.computeBoundingSphere();
    return geometry;
  }
}

// One chunk's solid terrain and the glow shell that marks anchored or warning blocks.
// A face is skipped whenever its neighbour is opaque, which is what keeps the island cheap.
export function buildChunk(world, cx, cz) {
  const solid = new MeshBuilder();
  const glow = new MeshBuilder();
  const x0 = cx * WORLD.chunk;
  const z0 = cz * WORLD.chunk;
  const x1 = Math.min(sx, x0 + WORLD.chunk);
  const z1 = Math.min(sz, z0 + WORLD.chunk);

  for (let x = x0; x < x1; x += 1) {
    for (let z = z0; z < z1; z += 1) {
      for (let y = 0; y < sy; y += 1) {
        const block = world.get(x, y, z);
        if (block === BLOCK.AIR || block === BLOCK.FLOWER) continue;
        const stage = world.stageAt(x, y, z);
        const anchored = world.isAnchored(x, y, z);
        const jitter = 0.92 + 0.08 * hash3(x, y, z);
        const tint = BLOCKS[block].tint;

        for (const face of FACES) {
          const nx = x + face.dir[0];
          const ny = y + face.dir[1];
          const nz = z + face.dir[2];
          if (world.isOpaque(nx, ny, nz)) continue;

          const tile = faceTile(block, face.slot, stage);
          let r = ((tint >> 16) & 255) / 255;
          let g = ((tint >> 8) & 255) / 255;
          let b = (tint & 255) / 255;
          const light = face.shade * jitter;
          r *= light;
          g *= light;
          b *= light;
          if (anchored) {
            r *= 0.82;
            g *= 0.98;
            b *= 1.12;
          }
          solid.quad(face, x, y, z, 1, tile, [r, g, b]);

          if (anchored || stage === 2) {
            const gc = anchored ? [0.16, 0.62, 0.78] : [0.95, 0.42, 0.12];
            glow.quad(face, x, y, z, 1, tile, gc, 0.006);
          }
        }
      }
    }
  }

  return { solid: solid.build(), glow: glow.build() };
}

// The crystal flowers: two crossed quads each, cut out by the atlas alpha.
export function buildFlowerGeometry(world) {
  const positions = [];
  const normals = [];
  const uvs = [];
  const colors = [];
  const indices = [];
  const uv = tileUv(TILE.FLOWER);
  const inset = 0.08;

  for (let x = 0; x < sx; x += 1) {
    for (let z = 0; z < sz; z += 1) {
      for (let y = 0; y < sy; y += 1) {
        if (world.get(x, y, z) !== BLOCK.FLOWER) continue;
        const sway = hash3(x, y, z) * 0.12;
        const quads = [
          [[0.5 - 0.4, y, 0.5 - 0.4], [0.5 + 0.4, y, 0.5 + 0.4]],
          [[0.5 - 0.4, y, 0.5 + 0.4], [0.5 + 0.4, y, 0.5 - 0.4]],
        ];
        for (const [a, b] of quads) {
          const start = positions.length / 3;
          const top = y + 0.85 + sway;
          positions.push(a[0] + x, y, a[2] + z, b[0] + x, y, b[2] + z, b[0] + x, top, b[2] + z, a[0] + x, top, a[2] + z);
          for (let i = 0; i < 4; i += 1) {
            normals.push(0, 1, 0);
            colors.push(1, 1, 1);
          }
          uvs.push(uv.u0 + inset, uv.v0, uv.u1 - inset, uv.v0, uv.u1 - inset, uv.v1, uv.u0 + inset, uv.v1);
          indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
        }
      }
    }
  }

  if (positions.length === 0) return null;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();
  return geometry;
}
