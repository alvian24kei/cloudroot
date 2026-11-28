// Every texture in Cloudroot is drawn here, pixel by pixel, into one atlas canvas.
// No image files, no borrowed art: grass, loam, skyrock, planks, crystal, leaves, root
// plus the cracked and glowing variants the crumble uses, and the crystal flower.
// The atlas is 8x4 tiles of 16 pixels; tileUv() below is the single source of block UVs.

import { TILE as ATLAS_TILES } from './config.js';

const TILE_PX = 16;
const COLS = 8;
const ROWS = 4;

function tileRng(index) {
  let t = (index * 2654435761 + 0x9e3779b9) >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function pixel(g, x, y, color, alpha = 1) {
  g.globalAlpha = alpha;
  g.fillStyle = color;
  g.fillRect(x, y, 1, 1);
  g.globalAlpha = 1;
}

function speckle(g, rng, palette, density = 0.35) {
  for (let y = 0; y < TILE_PX; y += 1) {
    for (let x = 0; x < TILE_PX; x += 1) {
      const color = rng() < density ? palette[1 + Math.floor(rng() * (palette.length - 1))] : palette[0];
      pixel(g, x, y, color);
    }
  }
}

function crackLines(g, rng, color, count = 3) {
  for (let i = 0; i < count; i += 1) {
    let x = Math.floor(rng() * TILE_PX);
    let y = Math.floor(rng() * TILE_PX);
    const steps = 7 + Math.floor(rng() * 7);
    for (let s = 0; s < steps; s += 1) {
      pixel(g, x, y, color);
      if (rng() < 0.5) x = Math.max(0, Math.min(TILE_PX - 1, x + (rng() < 0.5 ? -1 : 1)));
      else y = Math.max(0, Math.min(TILE_PX - 1, y + (rng() < 0.5 ? -1 : 1)));
    }
  }
}

function drawGrassTop(g, rng) {
  speckle(g, rng, ['#5aa347', '#6cb456', '#4c8f3c', '#7fc665', '#8fd274'], 0.5);
  for (let i = 0; i < 10; i += 1) pixel(g, Math.floor(rng() * 16), Math.floor(rng() * 16), '#3f7a33');
}

function drawGrassSide(g, rng) {
  speckle(g, rng, ['#8b6242', '#7a5438', '#9a704c', '#6d4a31'], 0.45);
  const lip = 4 + Math.floor(rng() * 2);
  for (let x = 0; x < 16; x += 1) {
    const h = lip + (rng() < 0.4 ? 1 : 0);
    for (let y = 0; y < h; y += 1) {
      pixel(g, x, y, y === h - 1 ? '#3f7a33' : rng() < 0.5 ? '#5aa347' : '#6cb456');
    }
  }
}

function drawDirt(g, rng) {
  speckle(g, rng, ['#8b6242', '#7a5438', '#9a704c', '#6d4a31', '#a67b55'], 0.5);
  for (let i = 0; i < 6; i += 1) pixel(g, Math.floor(rng() * 16), Math.floor(rng() * 16), '#5c3e28');
}

function drawStone(g, rng) {
  speckle(g, rng, ['#8d919c', '#7c808c', '#9ba0ab', '#6c707b', '#a7acb6'], 0.5);
  for (let i = 0; i < 4; i += 1) {
    const y = Math.floor(rng() * 16);
    for (let x = 0; x < 16; x += 1) if (rng() < 0.5) pixel(g, x, y, '#5f636d');
  }
}

function drawPlanks(g, rng) {
  speckle(g, rng, ['#c69a62', '#b98c55', '#d2a870', '#a87f4d'], 0.4);
  for (let y = 0; y < 16; y += 1) {
    if (y % 5 === 0) for (let x = 0; x < 16; x += 1) pixel(g, x, y, '#7d5a33');
    else if (y % 5 === 4) for (let x = 0; x < 16; x += 1) pixel(g, x, y, '#e0bd8b');
  }
  for (let i = 0; i < 4; i += 1) {
    const x = 2 + Math.floor(rng() * 12);
    const y = Math.floor(rng() * 4) * 5;
    for (let k = 0; k < 4; k += 1) pixel(g, x, y + k, '#7d5a33');
  }
}

function drawCrystal(g, rng) {
  speckle(g, rng, ['#5fe0d8', '#49c9c6', '#8ff3e8', '#37a8b3'], 0.5);
  for (let i = 0; i < 5; i += 1) {
    const x = Math.floor(rng() * 14) + 1;
    const y = Math.floor(rng() * 14) + 1;
    const len = 2 + Math.floor(rng() * 3);
    for (let k = 0; k < len; k += 1) {
      pixel(g, x + k, y, k % 2 === 0 ? '#d8fffb' : '#b6f7f0');
      pixel(g, x + k, y + 1, '#2f95a6');
    }
  }
}

function drawLeaves(g, rng) {
  speckle(g, rng, ['#2f7a3f', '#3f9450', '#276b37', '#4aa35a'], 0.6);
  for (let i = 0; i < 14; i += 1) pixel(g, Math.floor(rng() * 16), Math.floor(rng() * 16), '#1c4c28');
}

function drawBark(g, rng) {
  speckle(g, rng, ['#e8cd9c', '#d8b884', '#f6e2bb', '#c9a771'], 0.45);
  for (let x = 0; x < 16; x += 3) {
    for (let y = 0; y < 16; y += 1) if (rng() < 0.7) pixel(g, x + (y % 2), y, '#a5854f');
  }
}

function drawFlower(g, rng) {
  g.clearRect(0, 0, 16, 16);
  for (let y = 6; y < 16; y += 1) pixel(g, 7, y, '#3d8a52');
  pixel(g, 6, 11, '#5dbd6c');
  pixel(g, 8, 9, '#5dbd6c');
  const petals = [
    [7, 2], [6, 3], [8, 3], [5, 4], [9, 4], [6, 5], [8, 5], [7, 4], [7, 3],
  ];
  for (const [x, y] of petals) pixel(g, x, y, rng() < 0.5 ? '#bdf8ff' : '#8fe9ff');
  pixel(g, 5, 3, '#e8ffff');
  pixel(g, 10, 4, '#e8ffff');
  pixel(g, 7, 6, '#5fe0d8');
}

function drawSprout(g) {
  g.clearRect(0, 0, 16, 16);
  for (let y = 7; y < 16; y += 1) pixel(g, 7, y, '#4c9a5c');
  for (const [x, y] of [[6, 8], [5, 7], [8, 8], [9, 7], [7, 6]]) pixel(g, x, y, '#7fe08a');
  pixel(g, 7, 5, '#d8fff2');
  pixel(g, 7, 4, '#8ff3e8');
}

// Draws one 16x16 tile at its atlas slot.
function paintTile(g, index, draw) {
  const col = index % COLS;
  const row = Math.floor(index / COLS);
  g.save();
  g.translate(col * TILE_PX, row * TILE_PX);
  draw(g, tileRng(index));
  g.restore();
}

export function createAtlasCanvas() {
  const canvas = document.createElement('canvas');
  canvas.width = COLS * TILE_PX;
  canvas.height = ROWS * TILE_PX;
  const g = canvas.getContext('2d');
  g.imageSmoothingEnabled = false;
  // An opaque base stops mipmaps from bleeding transparent gaps between tiles.
  g.fillStyle = '#6a6f78';
  g.fillRect(0, 0, canvas.width, canvas.height);

  const bases = {
    [ATLAS_TILES.GRASS_TOP]: drawGrassTop,
    [ATLAS_TILES.GRASS_SIDE]: drawGrassSide,
    [ATLAS_TILES.DIRT]: drawDirt,
    [ATLAS_TILES.STONE]: drawStone,
    [ATLAS_TILES.PLANKS]: drawPlanks,
    [ATLAS_TILES.CRYSTAL]: drawCrystal,
    [ATLAS_TILES.LEAVES]: drawLeaves,
    [ATLAS_TILES.ROOT]: drawBark,
    [ATLAS_TILES.FLOWER]: drawFlower,
    [ATLAS_TILES.SPROUT]: drawSprout,
    [ATLAS_TILES.BARK]: drawBark,
  };

  for (const [index, draw] of Object.entries(bases)) paintTile(g, Number(index), draw);

  // Cracked variants: the base with dark fractures cutting across it.
  const cracked = [
    [ATLAS_TILES.GRASS_TOP_CRACK, ATLAS_TILES.GRASS_TOP],
    [ATLAS_TILES.GRASS_SIDE_CRACK, ATLAS_TILES.GRASS_SIDE],
    [ATLAS_TILES.DIRT_CRACK, ATLAS_TILES.DIRT],
    [ATLAS_TILES.STONE_CRACK, ATLAS_TILES.STONE],
  ];
  for (const [target, base] of cracked) {
    paintTile(g, target, (gg, rng) => {
      bases[base](gg, rng);
      crackLines(gg, rng, 'rgba(30,22,16,0.55)', 2);
      crackLines(gg, rng, 'rgba(78,58,40,0.45)', 2);
    });
  }

  // Warning variants: same fractures, lit from inside like heated stone.
  const glowing = [
    [ATLAS_TILES.GRASS_TOP_GLOW, ATLAS_TILES.GRASS_TOP],
    [ATLAS_TILES.GRASS_SIDE_GLOW, ATLAS_TILES.GRASS_SIDE],
    [ATLAS_TILES.DIRT_GLOW, ATLAS_TILES.DIRT],
    [ATLAS_TILES.STONE_GLOW, ATLAS_TILES.STONE],
  ];
  for (const [target, base] of glowing) {
    paintTile(g, target, (gg, rng) => {
      bases[base](gg, rng);
      crackLines(gg, rng, 'rgba(255,229,150,0.95)', 4);
      crackLines(gg, rng, 'rgba(255,140,60,0.8)', 3);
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

export function tileUv(index) {
  const col = index % COLS;
  const row = Math.floor(index / COLS);
  const inset = 1.2 / (COLS * TILE_PX);
  return {
    u0: col / COLS + inset,
    u1: (col + 1) / COLS - inset,
    v0: 1 - (row + 1) / ROWS + inset,
    v1: 1 - row / ROWS - inset,
  };
}
