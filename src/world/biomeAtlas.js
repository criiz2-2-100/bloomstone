/**
 * BLOOMSTONE — biomeAtlas
 * The five living regions of the realm and one sky region, with their
 * palette moods, names, seed affinities and the copy shown in the HUD.
 */

export const BIOME_IDS = Object.freeze({
  HEART: 0,
  PRISM: 1,
  LUMEN: 2,
  GILDED: 3,
  VOID: 4,
  SKY: 5,
});

export const BIOMES = [
  {
    id: BIOME_IDS.HEART,
    key: 'heart',
    name: 'Heart Grove',
    tone: '#8bffd6',
    note: 'The last warm ground. Seedpods grow here unstoppably.',
    seedAffinity: ['plateau', 'crystal', 'forest'],
  },
  {
    id: BIOME_IDS.PRISM,
    key: 'prism',
    name: 'Prism Fields',
    tone: '#74fff0',
    note: 'Cyan crystal terraces. Prismite sings underfoot.',
    seedAffinity: ['crystal', 'tower'],
  },
  {
    id: BIOME_IDS.LUMEN,
    key: 'lumen',
    name: 'Lumenwood',
    tone: '#ffa6ef',
    note: 'Bioluminescent forest. Every cap is a small moon.',
    seedAffinity: ['forest', 'crystal'],
  },
  {
    id: BIOME_IDS.GILDED,
    key: 'gilded',
    name: 'Gilded Reach',
    tone: '#ffd37a',
    note: 'Gold-veined terraces. Spire seeds hide in the bark.',
    seedAffinity: ['tower', 'plateau'],
  },
  {
    id: BIOME_IDS.VOID,
    key: 'voidshelf',
    name: 'Void Shelf',
    tone: '#b58cff',
    note: 'The unraveling edge. Bridge seeds crystallize here.',
    seedAffinity: ['bridge', 'crystal'],
  },
  {
    id: BIOME_IDS.SKY,
    key: 'sky',
    name: 'Sky Bloom',
    tone: '#f2ffff',
    note: 'A drifting island above the collapse. Rare seeds grow here.',
    seedAffinity: ['tower', 'bridge', 'crystal'],
  },
];

export function getBiome(biomeId) {
  return BIOMES[biomeId] ?? BIOMES[0];
}

export function biomeKey(biomeId) {
  return getBiome(biomeId).key;
}
