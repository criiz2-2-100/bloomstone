/**
 * BLOOMSTONE — miningRewards
 * What a broken voxel gives back: score, a chance of seeds, and for the
 * legendary Bloomstone, a stabilizing pulse.
 */

import { BLOCK, getBlockDefinition } from '../world/blockCatalog.js';
import { SEED_TYPES } from '../seeds/seedCatalog.js';

const BIOME_SEED_WEIGHTS = {
  heart: [
    { value: 'plateau', weight: 6 },
    { value: 'forest', weight: 2.4 },
    { value: 'crystal', weight: 1.6 },
  ],
  prism: [
    { value: 'crystal', weight: 7.5 },
    { value: 'tower', weight: 2 },
    { value: 'forest', weight: 0.5 },
  ],
  lumen: [
    { value: 'forest', weight: 8 },
    { value: 'crystal', weight: 1.6 },
    { value: 'plateau', weight: 0.6 },
  ],
  gilded: [
    { value: 'tower', weight: 5.5 },
    { value: 'plateau', weight: 2.4 },
    { value: 'crystal', weight: 1.8 },
  ],
  voidshelf: [
    { value: 'bridge', weight: 7 },
    { value: 'tower', weight: 1 },
    { value: 'plateau', weight: 2 },
  ],
  sky: [
    { value: 'tower', weight: 3.5 },
    { value: 'bridge', weight: 3.5 },
    { value: 'crystal', weight: 3 },
  ],
};

function weightedSeed(random, entries) {
  const total = entries.reduce((sum, entry) => sum + entry.weight, 0);
  let roll = random() * total;
  for (const entry of entries) {
    roll -= entry.weight;
    if (roll <= 0) return entry.value;
  }
  return entries[entries.length - 1].value;
}

export function pickSeedForBiome(biomeKey, random = Math.random) {
  const entries = BIOME_SEED_WEIGHTS[biomeKey] ?? BIOME_SEED_WEIGHTS.heart;
  return weightedSeed(random, entries);
}

const BONUS_SEED_CHANCE = {
  [BLOCK.PRISMITE]: 0.055,
  [BLOCK.AMETHYST]: 0.075,
  [BLOCK.SOLARITE]: 0.14,
  [BLOCK.RIFTVEIN]: 0.09,
  [BLOCK.LUMENCAP]: 0.03,
  [BLOCK.BLOOMSTONE]: 0.55,
};

export function harvestBlockReward({ blockId, biomeKey = 'heart', random = Math.random }) {
  const definition = getBlockDefinition(blockId);
  const reward = {
    blockId,
    blockName: definition.name,
    glow: Boolean(definition.glow),
    score: definition.score ?? 0,
    seeds: [],
    stability: 0,
  };

  if (blockId === BLOCK.SEEDPOD) {
    reward.seeds.push(pickSeedForBiome(biomeKey, random));
    if (random() < 0.38) reward.seeds.push(pickSeedForBiome(biomeKey, random));
  } else if (blockId === BLOCK.BLOOMSTONE) {
    reward.stability = 2.5;
    reward.seeds.push(pickSeedForBiome(biomeKey === 'heart' ? 'prism' : biomeKey, random));
    if (random() < 0.6) reward.seeds.push(pickSeedForBiome('sky', random));
  } else if (blockId === BLOCK.LUMENCAP) {
    if (random() < 0.18) reward.seeds.push(pickSeedForBiome('lumen', random));
  } else {
    const chance = BONUS_SEED_CHANCE[blockId] ?? 0.012;
    if (random() < chance) {
      reward.seeds.push(pickSeedForBiome(biomeKey, random));
    }
  }

  reward.seedRarityScore = reward.seeds.reduce(
    (sum, seedId) => sum + (SEED_TYPES[seedId] ? { COMMON: 40, UNCOMMON: 90, RARE: 160, EPIC: 240 }[SEED_TYPES[seedId].rarity] : 0),
    0,
  );
  return reward;
}
