// Cloudroot's constants: world size, block kinds, atlas tiles and tuning values.
// Everything the rest of the game treats as a rule lives here, so a tweak happens in one place.
// Units: one block is one world unit; y grows upward and the island's turf sits near y = 23.

export const WORLD = {
  sx: 48,
  sy: 44,
  sz: 48,
  surface: 23,
  chunk: 16,
  seed: 7,
  edgeBand: 7, // columns this close to the rim can crumble
  anchorRadius: 4.3,
  growSeconds: 20,
  crystalsToWin: 25,
};

export const BLOCK = {
  AIR: 0,
  GRASS: 1,
  DIRT: 2,
  STONE: 3,
  PLANKS: 4,
  CRYSTAL: 5,
  LEAVES: 6,
  ROOT: 7,
  FLOWER: 8,
};

// Atlas tiles: 16x16 pixel art drawn by textures.js, laid out 8 across.
export const TILE = {
  GRASS_TOP: 0,
  GRASS_SIDE: 1,
  DIRT: 2,
  STONE: 3,
  PLANKS: 4,
  CRYSTAL: 5,
  LEAVES: 6,
  ROOT: 7,
  GRASS_TOP_CRACK: 8,
  GRASS_SIDE_CRACK: 9,
  DIRT_CRACK: 10,
  STONE_CRACK: 11,
  GRASS_TOP_GLOW: 12,
  GRASS_SIDE_GLOW: 13,
  DIRT_GLOW: 14,
  STONE_GLOW: 15,
  FLOWER: 16,
  SPROUT: 17,
  BARK: 18,
};

// Decay replaces a face's tile with a cracked (stage 1) or warning-glow (stage 2) one.
export const CRACK_TILES = {
  [TILE.GRASS_TOP]: TILE.GRASS_TOP_CRACK,
  [TILE.GRASS_SIDE]: TILE.GRASS_SIDE_CRACK,
  [TILE.DIRT]: TILE.DIRT_CRACK,
  [TILE.STONE]: TILE.STONE_CRACK,
  [TILE.PLANKS]: TILE.PLANKS,
  [TILE.LEAVES]: TILE.LEAVES,
};

export const GLOW_TILES = {
  [TILE.GRASS_TOP]: TILE.GRASS_TOP_GLOW,
  [TILE.GRASS_SIDE]: TILE.GRASS_SIDE_GLOW,
  [TILE.DIRT]: TILE.DIRT_GLOW,
  [TILE.STONE]: TILE.STONE_GLOW,
  [TILE.PLANKS]: TILE.PLANKS,
  [TILE.LEAVES]: TILE.LEAVES,
};

// A block's three visible faces, the block's name for the HUD, and how it behaves.
export const BLOCKS = {
  [BLOCK.GRASS]: { name: 'Cloudgrass', tiles: { top: TILE.GRASS_TOP, side: TILE.GRASS_SIDE, bottom: TILE.DIRT }, solid: true, ground: true, tint: 0xffffff },
  [BLOCK.DIRT]: { name: 'Loam', tiles: { top: TILE.DIRT, side: TILE.DIRT, bottom: TILE.DIRT }, solid: true, ground: true, tint: 0xf2e6d8 },
  [BLOCK.STONE]: { name: 'Skyrock', tiles: { top: TILE.STONE, side: TILE.STONE, bottom: TILE.STONE }, solid: true, ground: true, tint: 0xffffff },
  [BLOCK.PLANKS]: { name: 'Rootplank', tiles: { top: TILE.PLANKS, side: TILE.PLANKS, bottom: TILE.PLANKS }, solid: true, ground: false, tint: 0xfff4e2 },
  [BLOCK.CRYSTAL]: { name: 'Crystal', tiles: { top: TILE.CRYSTAL, side: TILE.CRYSTAL, bottom: TILE.CRYSTAL }, solid: true, ground: true, tint: 0xd9fbff },
  [BLOCK.LEAVES]: { name: 'Leaves', tiles: { top: TILE.LEAVES, side: TILE.LEAVES, bottom: TILE.LEAVES }, solid: false, ground: false, tint: 0xffffff },
  [BLOCK.ROOT]: { name: 'Living root', tiles: { top: TILE.BARK, side: TILE.BARK, bottom: TILE.BARK }, solid: false, ground: false, tint: 0xfff0d6 },
  [BLOCK.FLOWER]: { name: 'Crystal flower', tiles: { top: TILE.FLOWER, side: TILE.FLOWER, bottom: TILE.FLOWER }, solid: false, ground: false, tint: 0xffffff },
};

export const PLACEABLE = [BLOCK.GRASS, BLOCK.DIRT, BLOCK.STONE, BLOCK.PLANKS, BLOCK.CRYSTAL];

export const PLAYER = {
  half: 0.3,
  height: 1.8,
  eye: 1.62,
  walk: 5.4,
  sprint: 8.4,
  gravity: 27,
  jump: 9.2,
  reach: 6.5,
};

// Palette, warm as the island fails.
export const SKY = {
  high: 0x2f6fd0,
  low: 0xcfeaff,
  sun: 0xfff3d6,
  fog: 0xbfe0f5,
  sunsetHigh: 0x4a2b63,
  sunsetLow: 0xffb072,
  sunsetSun: 0xffc08a,
  sunsetFog: 0xf0a878,
};
