// config.js — the numbers and tables the whole island is built from.
//
// Every module reads its policy here: the world grid, the block catalogue, the atlas
// slots, the player's body, the rules of a run, the sky palette and the words the HUD
// uses. One voxel is one unit, +y is up, the turf rests around y = 23.

export const WORLD = {
  sx: 48,
  sy: 44,
  sz: 48,
  chunk: 16,
  crown: 23,
  seed: 7,
};

// Air must stay 0: a fresh typed array is an empty sky.
export const BLOCK = {
  AIR: 0,
  GRASS: 1,
  DIRT: 2,
  STONE: 3,
  PLANK: 4,
  CRYSTAL: 5,
  LEAF: 6,
  ROOT: 7,
  FLOWER: 8,
  SUN: 9,
};

// Atlas slots. An 8 x 3 sheet of 16 px tiles: the plain faces first, then the two
// weathered variants that a doomed column swaps in as its fuse burns.
export const TILE = {
  GRASS_TOP: 0,
  GRASS_SIDE: 1,
  DIRT: 2,
  STONE: 3,
  PLANK: 4,
  CRYSTAL: 5,
  LEAF: 6,
  BARK: 7,
  FLOWER: 8,
  SPROUT: 9,
  SUN: 10,
  GRASS_TOP_WORN: 11,
  GRASS_SIDE_WORN: 12,
  DIRT_WORN: 13,
  STONE_WORN: 14,
  GRASS_TOP_BURN: 15,
  GRASS_SIDE_BURN: 16,
  DIRT_BURN: 17,
  STONE_BURN: 18,
};

// For a plain slot, the [first, second] weathering art. Slots without an entry keep
// their face through every stage.
export const WEATHER = {
  [TILE.GRASS_TOP]: [TILE.GRASS_TOP_WORN, TILE.GRASS_TOP_BURN],
  [TILE.GRASS_SIDE]: [TILE.GRASS_SIDE_WORN, TILE.GRASS_SIDE_BURN],
  [TILE.DIRT]: [TILE.DIRT_WORN, TILE.DIRT_BURN],
  [TILE.STONE]: [TILE.STONE_WORN, TILE.STONE_BURN],
};

// One row per block: what the readout calls it, which three faces it paints, whether it
// stops a body, whether it counts as island ground, and the colour its vertices take.
export const BLOCKS = {
  [BLOCK.GRASS]: {
    name: 'Cloudgrass',
    faces: { top: TILE.GRASS_TOP, side: TILE.GRASS_SIDE, under: TILE.DIRT },
    solid: true, ground: true, tint: 0xffffff,
  },
  [BLOCK.DIRT]: {
    name: 'Loam',
    faces: { top: TILE.DIRT, side: TILE.DIRT, under: TILE.DIRT },
    solid: true, ground: true, tint: 0xf0e2ce,
  },
  [BLOCK.STONE]: {
    name: 'Skyrock',
    faces: { top: TILE.STONE, side: TILE.STONE, under: TILE.STONE },
    solid: true, ground: true, tint: 0xffffff,
  },
  [BLOCK.PLANK]: {
    name: 'Rootplank',
    faces: { top: TILE.PLANK, side: TILE.PLANK, under: TILE.PLANK },
    solid: true, ground: false, tint: 0xfff2dd,
  },
  [BLOCK.CRYSTAL]: {
    name: 'Star shard',
    faces: { top: TILE.CRYSTAL, side: TILE.CRYSTAL, under: TILE.CRYSTAL },
    solid: true, ground: true, tint: 0xd6feff,
  },
  [BLOCK.LEAF]: {
    name: 'Canopy',
    faces: { top: TILE.LEAF, side: TILE.LEAF, under: TILE.LEAF },
    solid: false, ground: false, tint: 0xffffff,
  },
  [BLOCK.ROOT]: {
    name: 'Living root',
    faces: { top: TILE.BARK, side: TILE.BARK, under: TILE.BARK },
    solid: false, ground: false, tint: 0xffeed4,
  },
  [BLOCK.FLOWER]: {
    name: 'Crystal bloom',
    faces: { top: TILE.FLOWER, side: TILE.FLOWER, under: TILE.FLOWER },
    solid: false, ground: false, tint: 0xffffff,
  },
  [BLOCK.SUN]: {
    name: 'Sun crystal',
    faces: { top: TILE.SUN, side: TILE.SUN, under: TILE.SUN },
    solid: true, ground: true, tint: 0xfff2c6,
  },
};

// The hotbar, in 1-5 order.
export const HOTBAR = [BLOCK.GRASS, BLOCK.DIRT, BLOCK.STONE, BLOCK.PLANK, BLOCK.CRYSTAL];

// The camera's body: a box 0.6 wide and 1.8 tall.
export const PLAYER = {
  half: 0.3,
  height: 1.8,
  eye: 1.62,
  walk: 5.6,
  sprint: 8.6,
  gravity: 28,
  jump: 9.3,
  reach: 6.5,
};

export const RULES = {
  holdRadius: 4.4,      // ground a grown Root Tree claims, in blocks
  growSeconds: 5,       // glowseed to tree
  crystalsToWin: 25,    // shards that make the island stable
  sunValue: 5,          // one Sun crystal counts as five shards
  crystalScore: 10,
  sunScore: 50,
  comboWindow: 6,       // seconds a crystal chain survives
  chainBlastEvery: 5,   // every fifth shard of one chain detonates
  chainBlastBonus: 3,   // extra shards a resonance blast pays
  featherSeconds: 20,
  featherHeight: 1.55,
  decayBase: 1.0,
};

// The sky at its three moods. render.js blends day -> dusk -> night as integrity falls.
export const SKY = {
  day: {
    top: 0x2b6ecb, bottom: 0xd0ebff, fog: 0xbfe0f6, sun: 0xfff4da,
    hemiSky: 0xd8f0ff, hemiGround: 0x4a3b2a, key: 1.0, hemi: 0.52,
  },
  dusk: {
    top: 0x44265e, bottom: 0xffa96c, fog: 0xef9f70, sun: 0xffbe88,
    hemiSky: 0xffc49c, hemiGround: 0x4b3326, key: 0.74, hemi: 0.34,
  },
  night: {
    top: 0x0a1026, bottom: 0x2a3558, fog: 0x232c48, sun: 0xbcd2ff,
    hemiSky: 0x6378ad, hemiGround: 0x191623, key: 0.34, hemi: 0.2,
  },
};

// The HUD's one-word verdict, checked top to bottom.
export const VERDICTS = [
  { above: 0.66, word: 'stable', tone: 'good' },
  { above: 0.33, word: 'cracking', tone: 'warn' },
  { above: -1, word: 'failing', tone: 'bad' },
];
