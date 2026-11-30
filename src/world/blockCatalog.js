/**
 * BLOOMSTONE — blockCatalog
 * Every voxel in the bloom world, named and painted by hand.
 * No borrowed textures or materials: each block is a vertex-colored light study.
 */

export const BLOCK = Object.freeze({
  AIR: 0,
  MOSSBRIGHT: 1,
  BLOOMSOIL: 2,
  VOIDROCK: 3,
  DEEPSTRATA: 4,
  PRISMITE: 5,
  AMETHYST: 6,
  SOLARITE: 7,
  LUMENSTEM: 8,
  LUMENCAP: 9,
  RIFTSTONE: 10,
  SEEDPOD: 11,
  BLOOMSTONE: 12,
  ASHGLASS: 13,
  GILDBARK: 14,
  RIFTVEIN: 15,
  GLOWMOSS: 16,
  PALEBLOOM: 17,
});

const definitions = {
  [BLOCK.MOSSBRIGHT]: {
    name: 'Mossbright',
    color: 0x2e9e88,
    topColor: 0x4fe0bd,
    bottomColor: 0x1f5d55,
    hardness: 0.5,
    score: 6,
    hint: 'Soft luminous turf. The world remembers light.',
  },
  [BLOCK.BLOOMSOIL]: {
    name: 'Bloomsoil',
    color: 0x5b4478,
    topColor: 0x6f548e,
    bottomColor: 0x3a2a52,
    hardness: 0.55,
    score: 5,
    hint: 'Violet earth that still holds a heartbeat.',
  },
  [BLOCK.VOIDROCK]: {
    name: 'Voidrock',
    color: 0x2c2e4c,
    topColor: 0x363a5e,
    bottomColor: 0x1c1d33,
    hardness: 0.85,
    score: 9,
    hint: 'Cold stone drinking the last of the light.',
  },
  [BLOCK.DEEPSTRATA]: {
    name: 'Deepstrata',
    color: 0x191a2e,
    topColor: 0x22233a,
    bottomColor: 0x11111f,
    hardness: 1.1,
    score: 12,
    hint: 'Ancient pressure. It predates the bloom.',
  },
  [BLOCK.PRISMITE]: {
    name: 'Prismite',
    color: 0x2fd9cf,
    topColor: 0x8efff5,
    bottomColor: 0x1f9f9c,
    glow: true,
    hardness: 0.9,
    score: 30,
    hint: 'Living cyan crystal. It hums when the world breathes.',
  },
  [BLOCK.AMETHYST]: {
    name: 'Amethyst',
    color: 0x8d58f0,
    topColor: 0xd1aaff,
    bottomColor: 0x6c3ec4,
    glow: true,
    hardness: 1.0,
    score: 35,
    hint: 'Violet crystal with a long memory of the sky.',
  },
  [BLOCK.SOLARITE]: {
    name: 'Solarite',
    color: 0xe3a531,
    topColor: 0xffe29a,
    bottomColor: 0xb47a22,
    glow: true,
    hardness: 1.1,
    score: 50,
    hint: 'Trapped gold daylight. Rare, warm, restless.',
  },
  [BLOCK.LUMENSTEM]: {
    name: 'Lumenstem',
    color: 0x2c7478,
    topColor: 0x3d9e9c,
    bottomColor: 0x23595e,
    hardness: 0.5,
    score: 8,
    hint: 'A forest stalk threaded with cold fire.',
  },
  [BLOCK.LUMENCAP]: {
    name: 'Lumencap',
    color: 0x4adcc9,
    topColor: 0xbcfff2,
    bottomColor: 0x2c9f96,
    glow: true,
    hardness: 0.4,
    score: 14,
    hint: 'The lamps of Lumenwood. They bloom after dark.',
  },
  [BLOCK.RIFTSTONE]: {
    name: 'Riftstone',
    color: 0x342647,
    topColor: 0x42325a,
    bottomColor: 0x241a3a,
    hardness: 0.8,
    score: 10,
    hint: 'Fractured stone. The void whispers through it.',
  },
  [BLOCK.SEEDPOD]: {
    name: 'Seedpod',
    color: 0x9edc55,
    topColor: 0xe6ffad,
    bottomColor: 0x6aa636,
    glow: true,
    hardness: 0.35,
    score: 25,
    hint: 'A seed nursery. Mine it to harvest the future.',
  },
  [BLOCK.BLOOMSTONE]: {
    name: 'Bloomstone',
    color: 0xc4fff2,
    topColor: 0xffffff,
    bottomColor: 0x8fe3d6,
    glow: true,
    hardness: 0.8,
    score: 90,
    hint: 'The heart of the old world. It remembers how to grow.',
  },
  [BLOCK.ASHGLASS]: {
    name: 'Ashglass',
    color: 0x443253,
    topColor: 0x59436b,
    bottomColor: 0x2f2340,
    hardness: 0.7,
    score: 16,
    hint: 'Something that used to be alive, cooled into glass.',
  },
  [BLOCK.GILDBARK]: {
    name: 'Gildbark',
    color: 0x68492d,
    topColor: 0x8a6338,
    bottomColor: 0x4b3422,
    hardness: 0.7,
    score: 20,
    hint: 'Bark veined with old gold. Warm to the touch.',
  },
  [BLOCK.RIFTVEIN]: {
    name: 'Riftvein',
    color: 0x7247a8,
    topColor: 0xb58cff,
    bottomColor: 0x4b2c74,
    glow: true,
    hardness: 0.6,
    score: 22,
    hint: 'A violet seam in the world. It is still tearing.',
  },
  [BLOCK.GLOWMOSS]: {
    name: 'Glowmoss',
    color: 0x4fd6a4,
    topColor: 0x9dffd4,
    bottomColor: 0x2e8a6d,
    glow: true,
    hardness: 0.3,
    score: 8,
    hint: 'A carpet of tiny green suns.',
  },
  [BLOCK.PALEBLOOM]: {
    name: 'Palebloom',
    color: 0xffa8e0,
    topColor: 0xffd6f2,
    bottomColor: 0xd77bb8,
    glow: true,
    hardness: 0.25,
    score: 12,
    hint: 'A blossom so pale it looks like a held breath.',
  },
};

const AIR_DEFINITION = {
  name: 'Open Air',
  color: 0x000000,
  topColor: 0x000000,
  bottomColor: 0x000000,
  hardness: 0,
  score: 0,
  hint: 'The space where something could grow.',
};

export const BLOCK_CATALOG = definitions;

export function getBlockDefinition(blockId) {
  return definitions[blockId] ?? AIR_DEFINITION;
}

export function isSolidBlock(blockId) {
  return blockId !== BLOCK.AIR;
}

export function isGlowBlock(blockId) {
  return Boolean(definitions[blockId]?.glow);
}

export function blockName(blockId) {
  return getBlockDefinition(blockId).name;
}

/** Blocks the player can harvest. Air is deliberately excluded. */
export function isMineableBlock(blockId) {
  return blockId !== BLOCK.AIR && Boolean(definitions[blockId]);
}
