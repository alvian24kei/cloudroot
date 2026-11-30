// textures.js — Cloudroot's art, painted pixel by pixel at load.
//
// One 128 x 48 canvas holds the whole 8 x 3 atlas: nineteen 16-pixel tiles for the turf,
// stone, planks, crystals, bark, canopy, the cut-out bloom and sprout, the gold Sun
// crystal, and the worn/burning faces the decay swaps in. Each tile paints from its own
// deterministic stream, so the look never changes between loads and nothing is fetched.
//
// The same canvas feeds the terrain material, the flower cut-outs and the hotbar icons.

import { TILE } from './config.js';

const CELL = 16;
const ACROSS = 8;
const DOWN = 3;

// A tiny independent stream per tile, so slot n always looks like slot n.
function paintStream(tile) {
  let s = (tile * 0x9e3779b1 + 0x51ed270b) >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const px = (ctx, x, y, colour) => {
  ctx.fillStyle = colour;
  ctx.fillRect(x, y, 1, 1);
};

// A tile of coloured speckle. shades[0] is the base; the rest are sprinkled over it.
function speckle(ctx, roll, shades, density = 0.5) {
  for (let y = 0; y < CELL; y += 1) {
    for (let x = 0; x < CELL; x += 1) {
      const pick = roll() < density
        ? shades[1 + Math.floor(roll() * (shades.length - 1))]
        : shades[0];
      px(ctx, x, y, pick);
    }
  }
}

// A one-pixel random walk: the shared skeleton of both fracture styles.
function crackle(ctx, roll, colour, strands, span) {
  for (let s = 0; s < strands; s += 1) {
    let x = Math.floor(roll() * CELL);
    let y = Math.floor(roll() * CELL);
    for (let step = 0; step < span; step += 1) {
      px(ctx, x, y, colour);
      const turn = roll();
      if (turn < 0.44) x = Math.max(0, Math.min(CELL - 1, x + (roll() < 0.5 ? -1 : 1)));
      else if (turn < 0.88) y = Math.max(0, Math.min(CELL - 1, y + (roll() < 0.5 ? -1 : 1)));
    }
  }
}

// ------------------------------------------------------------- plain faces

function grassTop(ctx, roll) {
  speckle(ctx, roll, ['#569f45', '#65ad51', '#478a37', '#77bd5e', '#8ccd73'], 0.58);
  for (let blade = 0; blade < 11; blade += 1) {
    const x = 1 + Math.floor(roll() * 14);
    const y = 1 + Math.floor(roll() * 13);
    px(ctx, x, y - 1, '#98dc7e');
    px(ctx, x, y, '#386f2c');
    if (roll() < 0.4) px(ctx, x + 1, y, '#70b658');
  }
  for (let dot = 0; dot < 5; dot += 1) {
    px(ctx, Math.floor(roll() * CELL), Math.floor(roll() * CELL), '#2d6124');
  }
}

function grassSide(ctx, roll) {
  speckle(ctx, roll, ['#855d3e', '#735032', '#966b48', '#67442b'], 0.52);
  const lip = 3 + Math.floor(roll() * 3);
  for (let x = 0; x < CELL; x += 1) {
    const height = lip + (roll() < 0.28 ? 1 : 0);
    for (let y = 0; y < height; y += 1) {
      px(ctx, x, y, y === height - 1 ? '#34692a' : (roll() < 0.5 ? '#549c43' : '#68b253'));
    }
  }
  if (roll() < 0.6) {
    const x = 2 + Math.floor(roll() * 12);
    px(ctx, x, lip, '#d6b782');
    px(ctx, x, lip + 1, '#b1915f');
  }
}

function loam(ctx, roll) {
  speckle(ctx, roll, ['#855d3e', '#745033', '#966b48', '#67442b', '#9e7652'], 0.55);
  for (let pebble = 0; pebble < 4; pebble += 1) {
    const x = Math.floor(roll() * 14);
    const y = Math.floor(roll() * 14);
    px(ctx, x, y, '#baa58d');
    px(ctx, x + 1, y, '#a38f7a');
    px(ctx, x, y + 1, '#8b7864');
  }
}

function bedrock(ctx, roll) {
  speckle(ctx, roll, ['#8a8e99', '#787c88', '#989da8', '#696d78', '#a4a9b3'], 0.52);
  for (let seam = 0; seam < 4; seam += 1) {
    const y = Math.floor(roll() * CELL);
    for (let x = 0; x < CELL; x += 1) {
      if (roll() < 0.5) px(ctx, x, y, '#595d66');
    }
  }
  for (let chip = 0; chip < 5; chip += 1) {
    const x = Math.floor(roll() * CELL);
    const y = Math.floor(roll() * CELL);
    px(ctx, x, y, '#c3ccd6');
    px(ctx, x + 1, y, '#afb7c1');
  }
}

function planks(ctx, roll) {
  speckle(ctx, roll, ['#c49861', '#b78a53', '#d0a66e', '#a67d4b'], 0.44);
  for (let y = 0; y < CELL; y += 1) {
    if (y % 5 === 0) for (let x = 0; x < CELL; x += 1) px(ctx, x, y, '#79572e');
    else if (y % 5 === 4) for (let x = 0; x < CELL; x += 1) px(ctx, x, y, '#e1bd8b');
  }
  for (let knot = 0; knot < 2; knot += 1) {
    const kx = 3 + Math.floor(roll() * 10);
    const ky = Math.floor(roll() * 3) * 5 + 2;
    px(ctx, kx, ky, '#86613a');
    px(ctx, kx + 1, ky, '#86613a');
    px(ctx, kx, ky + 1, '#c79d64');
    px(ctx, kx + 1, ky + 1, '#86613a');
  }
}

function shardFace(ctx, roll) {
  speckle(ctx, roll, ['#57ddd6', '#42c5c3', '#89f2e8', '#32a3af'], 0.52);
  for (let facet = 0; facet < 8; facet += 1) {
    const x = 1 + Math.floor(roll() * 11);
    const y = 1 + Math.floor(roll() * 11);
    const length = 2 + Math.floor(roll() * 3);
    for (let step = 0; step < length; step += 1) {
      px(ctx, x + step, y, step % 2 === 0 ? '#d9fffb' : '#aef5ef');
      px(ctx, x + step, y + 1, '#2b8d9e');
    }
    px(ctx, x, y, '#ffffff');
  }
}

function canopy(ctx, roll) {
  speckle(ctx, roll, ['#2c7540', '#3b8d4d', '#236436', '#479d59'], 0.66);
  for (let dark = 0; dark < 16; dark += 1) {
    px(ctx, Math.floor(roll() * CELL), Math.floor(roll() * CELL), '#184424');
  }
  for (let glint = 0; glint < 9; glint += 1) {
    px(ctx, Math.floor(roll() * CELL), Math.floor(roll() * CELL), '#60bd72');
  }
}

function bark(ctx, roll) {
  speckle(ctx, roll, ['#e6c99a', '#d3b17f', '#f5e0b9', '#c49f6a'], 0.48);
  for (let x = 0; x < CELL; x += 3) {
    for (let y = 0; y < CELL; y += 1) {
      if (roll() < 0.66) px(ctx, x + (y % 2), y, '#9e7f4a');
    }
  }
}

function sunFace(ctx, roll) {
  speckle(ctx, roll, ['#e7a737', '#cd8c27', '#ffcd66', '#b4771d'], 0.52);
  for (let facet = 0; facet < 7; facet += 1) {
    const x = 1 + Math.floor(roll() * 11);
    const y = 1 + Math.floor(roll() * 10);
    const length = 2 + Math.floor(roll() * 3);
    for (let step = 0; step < length; step += 1) {
      px(ctx, x + step, y, step % 2 === 0 ? '#fff7d4' : '#ffe38e');
      px(ctx, x + step, y + 1, '#9f5b0e');
    }
  }
  // The one bright sun at the centre of the sheet.
  px(ctx, 7, 7, '#ffffff');
  px(ctx, 8, 7, '#fff1bb');
  px(ctx, 7, 8, '#ffd274');
  px(ctx, 8, 8, '#f8bc4b');
}

// ------------------------------------------------------------- cut-outs

function bloomCutout(ctx) {
  ctx.clearRect(0, 0, CELL, CELL);
  for (let y = 6; y < CELL; y += 1) px(ctx, 7, y, '#3a8850');
  px(ctx, 6, 11, '#5cbb6b');
  px(ctx, 5, 12, '#48a157');
  px(ctx, 8, 9, '#5cbb6b');
  px(ctx, 9, 10, '#48a157');
  const petals = [[7, 2], [6, 3], [8, 3], [5, 4], [9, 4], [6, 5], [8, 5], [7, 4], [7, 3]];
  petals.forEach(([x, y], index) => px(ctx, x, y, index % 2 === 0 ? '#bbf8ff' : '#8be8ff'));
  px(ctx, 5, 3, '#e9ffff');
  px(ctx, 10, 4, '#e9ffff');
  px(ctx, 7, 6, '#57ddd6');
}

function sproutCutout(ctx) {
  ctx.clearRect(0, 0, CELL, CELL);
  for (let y = 7; y < CELL; y += 1) px(ctx, 7, y, '#488f57');
  for (const [x, y] of [[6, 8], [5, 7], [8, 8], [9, 7], [7, 6]]) px(ctx, x, y, '#7add87');
  px(ctx, 7, 5, '#d5fff1');
  px(ctx, 7, 4, '#89f1e5');
}

// ------------------------------------------------------------- assembly

const PLAIN = new Map([
  [TILE.GRASS_TOP, grassTop],
  [TILE.GRASS_SIDE, grassSide],
  [TILE.DIRT, loam],
  [TILE.STONE, bedrock],
  [TILE.PLANK, planks],
  [TILE.CRYSTAL, shardFace],
  [TILE.LEAF, canopy],
  [TILE.BARK, bark],
  [TILE.FLOWER, bloomCutout],
  [TILE.SPROUT, sproutCutout],
  [TILE.SUN, sunFace],
]);

// worn and burning versions reuse the plain painter, then weather it.
const WEATHERED = [
  [TILE.GRASS_TOP_WORN, TILE.GRASS_TOP, 1],
  [TILE.GRASS_SIDE_WORN, TILE.GRASS_SIDE, 1],
  [TILE.DIRT_WORN, TILE.DIRT, 1],
  [TILE.STONE_WORN, TILE.STONE, 1],
  [TILE.GRASS_TOP_BURN, TILE.GRASS_TOP, 2],
  [TILE.GRASS_SIDE_BURN, TILE.GRASS_SIDE, 2],
  [TILE.DIRT_BURN, TILE.DIRT, 2],
  [TILE.STONE_BURN, TILE.STONE, 2],
];

function atTile(ctx, tile, paint) {
  ctx.save();
  ctx.translate((tile % ACROSS) * CELL, Math.floor(tile / ACROSS) * CELL);
  paint(ctx, paintStream(tile));
  ctx.restore();
}

export function createAtlasCanvas() {
  const canvas = document.createElement('canvas');
  canvas.width = ACROSS * CELL;
  canvas.height = DOWN * CELL;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  // An opaque backdrop, so nothing transparent can leak into the mipmaps.
  ctx.fillStyle = '#6b707a';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  for (const [tile, paint] of PLAIN) atTile(ctx, tile, paint);

  for (const [tile, base, stage] of WEATHERED) {
    atTile(ctx, tile, (c, roll) => {
      PLAIN.get(base)(c, roll);
      if (stage === 1) {
        crackle(c, roll, 'rgba(26,18,12,0.62)', 3, 9);
        crackle(c, roll, 'rgba(86,62,40,0.48)', 2, 7);
        crackle(c, roll, 'rgba(218,204,178,0.3)', 1, 6);
        return;
      }
      c.globalAlpha = 0.36;
      c.fillStyle = '#33130a';
      c.fillRect(0, 0, CELL, CELL);
      c.globalAlpha = 1;
      crackle(c, roll, 'rgba(255,98,30,0.96)', 4, 10);
      crackle(c, roll, 'rgba(255,200,112,0.9)', 2, 8);
      px(c, Math.floor(roll() * CELL), Math.floor(roll() * CELL), 'rgba(255,247,210,1)');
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

// A soft gold halo. The same canvas marks the buried Sun crystal through rock and lights
// the Feather pickup.
export function createHaloCanvas() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const glow = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
  glow.addColorStop(0, 'rgba(255,250,222,0.96)');
  glow.addColorStop(0.2, 'rgba(255,214,118,0.74)');
  glow.addColorStop(0.56, 'rgba(255,178,68,0.22)');
  glow.addColorStop(1, 'rgba(255,150,40,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 128, 128);
  return canvas;
}

// The Feather pickup: a gold quill drawn once into a sprite.
export function createFeatherCanvas() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 64, 64);
  ctx.translate(32, 32);
  ctx.rotate(-Math.PI / 5);
  ctx.strokeStyle = '#fff1c8';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(0, 26);
  ctx.lineTo(0, -26);
  ctx.stroke();

  for (let barb = 0; barb < 13; barb += 1) {
    const y = 20 - barb * 3.2;
    const spread = 7.2 * Math.sin(((barb + 2) / 15) * Math.PI);
    for (const side of [-1, 1]) {
      ctx.strokeStyle = side < 0 ? 'rgba(255,204,106,0.95)' : 'rgba(255,239,188,0.95)';
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(side * spread, y - 3.1);
      ctx.stroke();
    }
  }

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = 'rgba(255,251,224,0.95)';
  ctx.beginPath();
  ctx.arc(32, 32, 2.4, 0, Math.PI * 2);
  ctx.fill();
  return canvas;
}

// An atlas slot in, an inset UV rectangle out. The inset keeps nearest-neighbour sampling
// off a neighbouring tile's edge.
export function tileUv(tile) {
  const column = tile % ACROSS;
  const row = Math.floor(tile / ACROSS);
  const inset = 1.3 / (ACROSS * CELL);
  return {
    u0: column / ACROSS + inset,
    u1: (column + 1) / ACROSS - inset,
    v0: 1 - (row + 1) / DOWN + inset,
    v1: 1 - row / DOWN - inset,
  };
}
