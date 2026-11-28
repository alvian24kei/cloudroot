// random.js — deterministic numbers.
//
// The island, its veins, its flowers and every staged screenshot frame come from these
// functions, so the same seed always builds the same world. mulberry32 is the stream;
// hash noise and fbm2 shape the coastline and the turf heights.

// The seed is stored as text because every generator here is a fresh stream.
export function mulberry32(seed) {
  let state = seed >>> 0;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A small helper bundle around the raw stream; range/int/pick/chance read better at
// the generation site than arithmetic on a bare next().
export function makeRng(seed) {
  const next = mulberry32(seed >>> 0);
  return {
    next,
    range(min, max) {
      return min + (max - min) * next();
    },
    int(count) {
      return Math.floor(next() * count);
    },
    pick(list) {
      return list[Math.floor(next() * list.length)];
    },
    chance(probability) {
      return next() < probability;
    },
  };
}

// Hash of an integer lattice point to a value in [-1, 1]. Cheap, stable, and seeded.
function lattice(x, z, seed) {
  let h = (seed ^ Math.imul(x, 374761393) ^ Math.imul(z, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (((h ^ (h >>> 16)) >>> 0) / 4294967295) * 2 - 1;
}

function ease(t) {
  return t * t * (3 - 2 * t);
}

// Smoothly interpolated value noise.
export function noise2(x, z, seed) {
  const x0 = Math.floor(x);
  const z0 = Math.floor(z);
  const tx = ease(x - x0);
  const tz = ease(z - z0);
  const a = lattice(x0, z0, seed);
  const b = lattice(x0 + 1, z0, seed);
  const c = lattice(x0, z0 + 1, seed);
  const d = lattice(x0 + 1, z0 + 1, seed);
  const near = a + (b - a) * tx;
  const far = c + (d - c) * tx;
  return near + (far - near) * tz;
}

// Octave sum of noise2, normalised to [-1, 1]: three octaves is plenty for a 48-block island.
export function fbm2(x, z, seed, octaves = 3) {
  let sum = 0;
  let amplitude = 1;
  let weight = 0;
  for (let i = 0; i < octaves; i += 1) {
    sum += noise2(x * 2 ** i, z * 2 ** i, seed + i * 101) * amplitude;
    weight += amplitude;
    amplitude *= 0.5;
  }
  return sum / weight;
}
