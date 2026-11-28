// config.js — every number Cloudroot treats as a rule, gathered in one module.
//
// World units are blocks: one voxel is one unit. The y axis points up and the island's
// turf settles a little above y = 23. Nothing else in the game hard-codes a size, a
// block kind or a colour that belongs here.

export const WORLD = {
  sx: 48,             // island extent along x (blocks)
  sy: 44,             // tallest possible column
  sz: 48,             // island extent along z
  surface: 23,        // nominal turf height before noise
  chunk: 16,          // meshing cell; 48x48 becomes 9 chunks
  seed: 7,            // default seed, also the staged screenshot seed
  edgeBand: 7,        // how close to the rim a column may start crumbling
  anchorRadius: 4.3,  // sphere a grown root tree protects
  growSeconds: 20,    // glowseed to root tree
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

// Atlas slots. textures.js paints 16x16 tiles, 8 per row, and tileUv() is the only
// place that turns a slot into texture coordinates.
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

// Stage 1 of the crumble swaps in a fractured tile; stage 2 swaps in the same
// fracture lit as if heated from below. Tile kinds without a variant keep their base.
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

// One entry per placeable or generated block: its atlas tiles, its display name for
// the HUD, whether it blocks the player, and whether it counts as island ground
// (ground is what integrity measures, what crumbles, and what root trees anchor).
export const BLOCKS = {
  [BLOCK.GRASS]: {
    name: 'Cloudgrass',
    tiles: { top: TILE.GRASS_TOP, side: TILE.GRASS_SIDE, bottom: TILE.DIRT },
    solid: true, ground: true, tint: 0xffffff,
  },
  [BLOCK.DIRT]: {
    name: 'Loam',
    tiles: { top: TILE.DIRT, side: TILE.DIRT, bottom: TILE.DIRT },
    solid: true, ground: true, tint: 0xf2e6d8,
  },
  [BLOCK.STONE]: {
    name: 'Skyrock',
    tiles: { top: TILE.STONE, side: TILE.STONE, bottom: TILE.STONE },
    solid: true, ground: true, tint: 0xffffff,
  },
  [BLOCK.PLANKS]: {
    name: 'Rootplank',
    tiles: { top: TILE.PLANKS, side: TILE.PLANKS, bottom: TILE.PLANKS },
    solid: true, ground: false, tint: 0xfff4e2,
  },
  [BLOCK.CRYSTAL]: {
    name: 'Crystal',
    tiles: { top: TILE.CRYSTAL, side: TILE.CRYSTAL, bottom: TILE.CRYSTAL },
    solid: true, ground: true, tint: 0xd9fbff,
  },
  [BLOCK.LEAVES]: {
    name: 'Leaves',
    tiles: { top: TILE.LEAVES, side: TILE.LEAVES, bottom: TILE.LEAVES },
    solid: false, ground: false, tint: 0xffffff,
  },
  [BLOCK.ROOT]: {
    name: 'Living root',
    tiles: { top: TILE.BARK, side: TILE.BARK, bottom: TILE.BARK },
    solid: false, ground: false, tint: 0xfff0d6,
  },
  [BLOCK.FLOWER]: {
    name: 'Crystal flower',
    tiles: { top: TILE.FLOWER, side: TILE.FLOWER, bottom: TILE.FLOWER },
    solid: false, ground: false, tint: 0xffffff,
  },
};

// The five slots of the hotbar, in order of the 1-5 keys.
export const PLACEABLE = [BLOCK.GRASS, BLOCK.DIRT, BLOCK.STONE, BLOCK.PLANKS, BLOCK.CRYSTAL];

export const PLAYER = {
  half: 0.3,        // half width of the collision box
  height: 1.8,
  eye: 1.62,        // eye height above the feet
  walk: 5.4,
  sprint: 8.4,
  gravity: 27,
  jump: 9.2,
  reach: 6.5,       // mining and placing distance
};

// Two skies: a healthy one and the sunset the island fades into as it loses integrity.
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
