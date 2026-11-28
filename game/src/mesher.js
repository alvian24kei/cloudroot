// mesher.js — voxel grid to geometry.
//
// For each 16x16 chunk this emits one merged mesh of visible block faces plus a thin
// additive shell marking anchored or soon-to-crumble blocks. A face is only emitted when
// its neighbour is transparent, so a whole 48x48 island costs a handful of draw calls.
// Crystal flowers are separate: crossed, alpha-cut quads in one mesh.

import * as THREE from '../vendor/three.module.min.js';
import { WORLD, BLOCK, BLOCKS, CRACK_TILES, GLOW_TILES, TILE } from './config.js';
import { tileUv } from './textures.js';

const { sx, sy, sz } = WORLD;

// Six faces, each with its outward normal, which texture slot it uses, how much daylight
// it catches, its four corners (counter-clockwise from outside) and the matching atlas
// corners. Order matters: normals and winding both derive from it.
const FACES = [
  { dir: [0, 0, 1],  slot: 'side',   shade: 0.78, corners: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] },
  { dir: [0, 0, -1], slot: 'side',   shade: 0.70, corners: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]] },
  { dir: [1, 0, 0],  slot: 'side',   shade: 0.88, corners: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]] },
  { dir: [-1, 0, 0], slot: 'side',   shade: 0.84, corners: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]] },
  { dir: [0, 1, 0],  slot: 'top',    shade: 1.00, corners: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]] },
  { dir: [0, -1, 0], slot: 'bottom', shade: 0.46, corners: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },
];

const UV_CORNERS = [[0, 0], [1, 0], [1, 1], [0, 1]];

// Shell colours: saved ground glows cyan, doomed ground glows ember.
const ANCHOR_GLOW = [0.16, 0.62, 0.78];
const CRUMBLE_GLOW = [0.95, 0.42, 0.12];

// A stable per-voxel jitter stops large flat faces looking like one printed sheet.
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

// Accumulates one geometry's worth of attributes and bakes them into a BufferGeometry.
class MeshBuilder {
  constructor() {
    this.position = [];
    this.normal = [];
    this.color = [];
    this.uv = [];
    this.index = [];
  }

  get empty() {
    return this.position.length === 0;
  }

  // A unit face scaled about its centre and optionally pushed out along its normal.
  quad(face, bx, by, bz, tile, rgb, inflate = 0) {
    const { u0, u1, v0, v1 } = tileUv(tile);
    const first = this.position.length / 3;

    for (let corner = 0; corner < 4; corner += 1) {
      const c = face.corners[corner];
      this.position.push(
        bx + c[0] + face.dir[0] * inflate,
        by + c[1] + face.dir[1] * inflate,
        bz + c[2] + face.dir[2] * inflate,
      );
      this.normal.push(face.dir[0], face.dir[1], face.dir[2]);
      this.color.push(rgb[0], rgb[1], rgb[2]);
      const [su, sv] = UV_CORNERS[corner];
      this.uv.push(u0 + (u1 - u0) * su, v0 + (v1 - v0) * sv);
    }

    this.index.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }

  geometry() {
    if (this.empty) return null;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(this.normal, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.color, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    geometry.setIndex(this.index);
    geometry.computeBoundingSphere();
    return geometry;
  }
}

function tintOf(block, face, jitter, anchored) {
  const hex = BLOCKS[block].tint;
  const light = face.shade * jitter;
  let r = (((hex >> 16) & 255) / 255) * light;
  let g = (((hex >> 8) & 255) / 255) * light;
  let b = ((hex & 255) / 255) * light;
  if (anchored) {
    // Anchored ground is nudged cooler so it reads as held by the roots even without glow.
    r *= 0.82;
    g *= 0.98;
    b *= 1.12;
  }
  return [r, g, b];
}

// Builds one chunk. Either half may come back null (an emptied chunk has no solid mesh).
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

        for (const face of FACES) {
          const nx = x + face.dir[0];
          const ny = y + face.dir[1];
          const nz = z + face.dir[2];
          if (world.isOpaque(nx, ny, nz)) continue;

          const tile = faceTile(block, face.slot, stage);
          solid.quad(face, x, y, z, tile, tintOf(block, face, jitter, anchored));

          if (anchored || stage === 2) {
            // A hair-thin shell over the face: cyan for saved ground, ember for doomed.
            glow.quad(face, x, y, z, tile, anchored ? ANCHOR_GLOW : CRUMBLE_GLOW, 0.006);
          }
        }
      }
    }
  }

  return { solid: solid.geometry(), glow: glow.geometry() };
}

// Crystal flowers: two crossed quads per flower, cut out by the atlas alpha.
export function buildFlowerGeometry(world) {
  const position = [];
  const normal = [];
  const color = [];
  const uv = [];
  const index = [];
  const tile = tileUv(TILE.FLOWER);
  const inset = 0.08;
  const half = 0.4;

  for (let x = 0; x < sx; x += 1) {
    for (let z = 0; z < sz; z += 1) {
      for (let y = 0; y < sy; y += 1) {
        if (world.get(x, y, z) !== BLOCK.FLOWER) continue;

        const sway = hash3(x, y, z) * 0.12;
        const top = y + 0.85 + sway;
        const px = x + 0.5;
        const pz = z + 0.5;
        // Two diagonals through the voxel centre; cheap and it hides the cross from most angles.
        const diagonals = [
          [[px - half, pz - half], [px + half, pz + half]],
          [[px - half, pz + half], [px + half, pz - half]],
        ];

        for (const [a, b] of diagonals) {
          const first = position.length / 3;
          position.push(
            a[0], y, a[1],
            b[0], y, b[1],
            b[0], top, b[1],
            a[0], top, a[1],
          );
          for (let corner = 0; corner < 4; corner += 1) {
            normal.push(0, 1, 0);
            color.push(1, 1, 1);
          }
          uv.push(tile.u0 + inset, tile.v0, tile.u1 - inset, tile.v0, tile.u1 - inset, tile.v1, tile.u0 + inset, tile.v1);
          index.push(first, first + 1, first + 2, first, first + 2, first + 3);
        }
      }
    }
  }

  if (position.length === 0) return null;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  geometry.setIndex(index);
  geometry.computeBoundingSphere();
  return geometry;
}
