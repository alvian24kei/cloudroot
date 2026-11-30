// random.js — deterministic rolls and soft noise.
//
// One number in, one identical island out: the coast, the buried veins, the flowers and
// every staged screenshot all draw from these functions. The generator is a mulberry32
// stream, and the terrain is value noise read through rotated octaves with a cubic
// (not quintic) fade, which keeps large bays while rounding the lattice corners.

// mulberry32, exposed as a plain float source.
export function seededFloats(seed) {
  let a = (seed >>> 0) || 0x1a2b3c4d;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// The stream with the little verbs world generation wants.
export function makeRng(seed) {
  const next = seededFloats(seed);
  return {
    next,
    range: (lo, hi) => lo + (hi - lo) * next(),
    int: (count) => Math.floor(next() * count),
    chance: (odds) => next() < odds,
    sign: () => (next() < 0.5 ? -1 : 1),
    pick: (items) => items[Math.floor(next() * items.length)],
  };
}

// Lattice hash: three integers and a salt to a float in [0, 1).
export function lattice(x, y, z, salt) {
  let h = Math.imul(x | 0, 0x27d4eb2d);
  h ^= Math.imul(y | 0, 0x165667b1);
  h ^= Math.imul(z | 0, 0x9e3779b1);
  h = (h ^ (salt | 0)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// Per-voxel jitter with no lattice structure at all.
export function voxelHash(x, y, z) {
  let h = Math.imul(x | 0, 0x165667b1) ^ Math.imul(y | 0, 0x9e3779b1) ^ Math.imul(z | 0, 0x85ebca77);
  h = Math.imul(h ^ (h >>> 15), 0x2545f491) | 0;
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

// Cubic fade: zero slope at the lattice points, cheap and creaseless.
function fade(t) {
  return t * t * (3 - 2 * t);
}

// Value noise on the xz plane, in [-1, 1].
export function cellNoise(x, z, salt) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = fade(x - ix);
  const fz = fade(z - iz);
  const nw = lattice(ix, 0, iz, salt);
  const ne = lattice(ix + 1, 0, iz, salt);
  const sw = lattice(ix, 0, iz + 1, salt);
  const se = lattice(ix + 1, 0, iz + 1, salt);
  const north = nw + (ne - nw) * fx;
  const south = sw + (se - sw) * fx;
  return (north + (south - north) * fz) * 2 - 1;
}

// Two octaves; the fine one is rotated 45 degrees so its grid never aligns with the
// broad one. Returns roughly [-1, 1]: the coastline's big sweeps plus a ragged edge.
export function coastNoise(x, z, salt) {
  const broad = cellNoise(x * 0.112, z * 0.112, salt + 5);
  const fine = cellNoise(x * 0.31 + z * 0.12, z * 0.31 - x * 0.12, salt + 73);
  return broad * 0.73 + fine * 0.27;
}

// Three octaves hung under the island, so its keel looks like broken rock rather than a
// cone. Used only by the column-depth pass.
export function keelNoise(x, z, salt) {
  const a = cellNoise(x * 0.2, z * 0.2, salt + 11);
  const b = cellNoise(x * 0.5 - z * 0.18, z * 0.5 + x * 0.18, salt + 41);
  const c = cellNoise(x * 1.05, z * 1.05, salt + 67);
  return a * 0.54 + b * 0.31 + c * 0.15;
}
