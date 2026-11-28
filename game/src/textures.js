// textures.js — all of Cloudroot's art, painted at load.
//
// One canvas holds an 8x4 grid of 16px tiles: turf, loam, skyrock, rootplank, crystal,
// leaves, bark, the cracked and heated variants the crumble swaps in, and the crystal
// flower cutout. Pixel art is written a pixel at a time from a seeded stream, so the atlas
// is identical on every run and there is no image file to fetch.

import { TILE } from './config.js';

const PX = 16;      // tile size in pixels
const COLS = 8;
const ROWS = 4;

// A per-tile PRNG: tile 3 looks the same on every load and differs from tile 4.
function tileStream(index) {
  let state = (index * 2654435761 + 0x9e3779b9) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function dot(g, x, y, color, alpha = 1) {
  g.globalAlpha = alpha;
  g.fillStyle = color;
  g.fillRect(x, y, 1, 1);
  g.globalAlpha = 1;
}

// Fills a tile with palette[0] and scatters the rest over it.
function noiseFill(g, rng, palette, density = 0.35) {
  for (let y = 0; y < PX; y += 1) {
    for (let x = 0; x < PX; x += 1) {
      const color = rng() < density
        ? palette[1 + Math.floor(rng() * (palette.length - 1))]
        : palette[0];
      dot(g, x, y, color);
    }
  }
}

// A wandering one-pixel line: the fracture used by both decay stages.
function fracture(g, rng, color, lines = 3) {
  for (let line = 0; line < lines; line += 1) {
    let x = Math.floor(rng() * PX);
    let y = Math.floor(rng() * PX);
    const steps = 7 + Math.floor(rng() * 7);
    for (let step = 0; step < steps; step += 1) {
      dot(g, x, y, color);
      if (rng() < 0.5) x = Math.max(0, Math.min(PX - 1, x + (rng() < 0.5 ? -1 : 1)));
      else y = Math.max(0, Math.min(PX - 1, y + (rng() < 0.5 ? -1 : 1)));
    }
  }
}

// ---------------------------------------------------------------- base tiles

function grassTop(g, rng) {
  noiseFill(g, rng, ['#5aa347', '#6cb456', '#4c8f3c', '#7fc665', '#8fd274'], 0.5);
  for (let i = 0; i < 10; i += 1) dot(g, Math.floor(rng() * PX), Math.floor(rng() * PX), '#3f7a33');
}

function grassSide(g, rng) {
  noiseFill(g, rng, ['#8b6242', '#7a5438', '#9a704c', '#6d4a31'], 0.45);
  // A ragged band of turf spilling over the top edge of the loam.
  const lip = 4 + Math.floor(rng() * 2);
  for (let x = 0; x < PX; x += 1) {
    const height = lip + (rng() < 0.4 ? 1 : 0);
    for (let y = 0; y < height; y += 1) {
      const color = y === height - 1 ? '#3f7a33' : rng() < 0.5 ? '#5aa347' : '#6cb456';
      dot(g, x, y, color);
    }
  }
}

function loam(g, rng) {
  noiseFill(g, rng, ['#8b6242', '#7a5438', '#9a704c', '#6d4a31', '#a67b55'], 0.5);
  for (let i = 0; i < 6; i += 1) dot(g, Math.floor(rng() * PX), Math.floor(rng() * PX), '#5c3e28');
}

function skyrock(g, rng) {
  noiseFill(g, rng, ['#8d919c', '#7c808c', '#9ba0ab', '#6c707b', '#a7acb6'], 0.5);
  // Horizontal strata, broken up so they do not read as a barcode.
  for (let band = 0; band < 4; band += 1) {
    const y = Math.floor(rng() * PX);
    for (let x = 0; x < PX; x += 1) if (rng() < 0.5) dot(g, x, y, '#5f636d');
  }
}

function rootplank(g, rng) {
  noiseFill(g, rng, ['#c69a62', '#b98c55', '#d2a870', '#a87f4d'], 0.4);
  // Four boards: dark seam, pale highlight, then the seam nails.
  for (let y = 0; y < PX; y += 1) {
    if (y % 5 === 0) for (let x = 0; x < PX; x += 1) dot(g, x, y, '#7d5a33');
    else if (y % 5 === 4) for (let x = 0; x < PX; x += 1) dot(g, x, y, '#e0bd8b');
  }
  for (let nail = 0; nail < 4; nail += 1) {
    const x = 2 + Math.floor(rng() * 12);
    const y = Math.floor(rng() * 4) * 5;
    for (let k = 0; k < 4; k += 1) dot(g, x, y + k, '#7d5a33');
  }
}

function crystal(g, rng) {
  noiseFill(g, rng, ['#5fe0d8', '#49c9c6', '#8ff3e8', '#37a8b3'], 0.5);
  // Faceted shards, each a bright top edge over a darker underside.
  for (let shard = 0; shard < 5; shard += 1) {
    const x = Math.floor(rng() * 14) + 1;
    const y = Math.floor(rng() * 14) + 1;
    const length = 2 + Math.floor(rng() * 3);
    for (let k = 0; k < length; k += 1) {
      dot(g, x + k, y, k % 2 === 0 ? '#d8fffb' : '#b6f7f0');
      dot(g, x + k, y + 1, '#2f95a6');
    }
  }
}

function leaves(g, rng) {
  noiseFill(g, rng, ['#2f7a3f', '#3f9450', '#276b37', '#4aa35a'], 0.6);
  for (let i = 0; i < 14; i += 1) dot(g, Math.floor(rng() * PX), Math.floor(rng() * PX), '#1c4c28');
}

function bark(g, rng) {
  noiseFill(g, rng, ['#e8cd9c', '#d8b884', '#f6e2bb', '#c9a771'], 0.45);
  // Offset vertical grains: living root reads as pale wood, not another soil.
  for (let x = 0; x < PX; x += 3) {
    for (let y = 0; y < PX; y += 1) {
      if (rng() < 0.7) dot(g, x + (y % 2), y, '#a5854f');
    }
  }
}

function flower(g) {
  g.clearRect(0, 0, PX, PX);
  for (let y = 6; y < PX; y += 1) dot(g, 7, y, '#3d8a52');
  dot(g, 6, 11, '#5dbd6c');
  dot(g, 8, 9, '#5dbd6c');

  const petals = [
    [7, 2], [6, 3], [8, 3], [5, 4], [9, 4], [6, 5], [8, 5], [7, 4], [7, 3],
  ];
  for (let i = 0; i < petals.length; i += 1) {
    const [x, y] = petals[i];
    dot(g, x, y, i % 2 === 0 ? '#bdf8ff' : '#8fe9ff');
  }
  dot(g, 5, 3, '#e8ffff');
  dot(g, 10, 4, '#e8ffff');
  dot(g, 7, 6, '#5fe0d8');
}

function sprout(g) {
  g.clearRect(0, 0, PX, PX);
  for (let y = 7; y < PX; y += 1) dot(g, 7, y, '#4c9a5c');
  for (const [x, y] of [[6, 8], [5, 7], [8, 8], [9, 7], [7, 6]]) dot(g, x, y, '#7fe08a');
  dot(g, 7, 5, '#d8fff2');
  dot(g, 7, 4, '#8ff3e8');
}

// ---------------------------------------------------------------- atlas

function paintTile(g, index, draw) {
  const col = index % COLS;
  const row = Math.floor(index / COLS);
  g.save();
  g.translate(col * PX, row * PX);
  draw(g, tileStream(index));
  g.restore();
}

const BASE_TILES = [
  [TILE.GRASS_TOP, grassTop],
  [TILE.GRASS_SIDE, grassSide],
  [TILE.DIRT, loam],
  [TILE.STONE, skyrock],
  [TILE.PLANKS, rootplank],
  [TILE.CRYSTAL, crystal],
  [TILE.LEAVES, leaves],
  [TILE.ROOT, bark],
  [TILE.FLOWER, flower],
  [TILE.SPROUT, sprout],
  [TILE.BARK, bark],
];

// Stage 1 fractures, stage 2 fractures lit as if the block is heating from inside.
const CRACKED = [
  [TILE.GRASS_TOP_CRACK, TILE.GRASS_TOP],
  [TILE.GRASS_SIDE_CRACK, TILE.GRASS_SIDE],
  [TILE.DIRT_CRACK, TILE.DIRT],
  [TILE.STONE_CRACK, TILE.STONE],
];

const HEATED = [
  [TILE.GRASS_TOP_GLOW, TILE.GRASS_TOP],
  [TILE.GRASS_SIDE_GLOW, TILE.GRASS_SIDE],
  [TILE.DIRT_GLOW, TILE.DIRT],
  [TILE.STONE_GLOW, TILE.STONE],
];

const basePainters = new Map(BASE_TILES);

export function createAtlasCanvas() {
  const canvas = document.createElement('canvas');
  canvas.width = COLS * PX;
  canvas.height = ROWS * PX;
  const g = canvas.getContext('2d');
  g.imageSmoothingEnabled = false;
  // An opaque backdrop keeps mipmaps from bleeding transparent gaps between tiles.
  g.fillStyle = '#6a6f78';
  g.fillRect(0, 0, canvas.width, canvas.height);

  for (const [index, draw] of BASE_TILES) paintTile(g, index, draw);

  for (const [target, base] of CRACKED) {
    paintTile(g, target, (gg, rng) => {
      basePainters.get(base)(gg, rng);
      fracture(gg, rng, 'rgba(30,22,16,0.55)', 2);
      fracture(gg, rng, 'rgba(78,58,40,0.45)', 2);
    });
  }

  for (const [target, base] of HEATED) {
    paintTile(g, target, (gg, rng) => {
      basePainters.get(base)(gg, rng);
      fracture(gg, rng, 'rgba(255,229,150,0.95)', 4);
      fracture(gg, rng, 'rgba(255,140,60,0.8)', 3);
    });
  }

  return canvas;
}

export function createAtlasTexture(THREE) {
  const texture = new THREE.CanvasTexture(createAtlasCanvas());
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

// The single source of block UVs: a slot in, an inset rectangle out.
export function tileUv(index) {
  const col = index % COLS;
  const row = Math.floor(index / COLS);
  const inset = 1.2 / (COLS * PX);
  return {
    u0: col / COLS + inset,
    u1: (col + 1) / COLS - inset,
    v0: 1 - (row + 1) / ROWS + inset,
    v1: 1 - row / ROWS - inset,
  };
}
