/**
 * BLOOMSTONE — seedCatalog
 * Five seeds, five futures. This file is the player's field guide:
 * rarity, stability restored, score base, palette and growth time.
 */

export const SEED_ORDER = ['plateau', 'crystal', 'forest', 'bridge', 'tower'];

export const SEED_TYPES = {
  plateau: {
    id: 'plateau',
    name: 'Plateau Seed',
    structureName: 'Buildable Landmass',
    tagline: 'Land you can trust.',
    description: 'Raises a flat, broad terrace from any surface. A place to stand, mine and grow further.',
    rarity: 'COMMON',
    color: '#a9ef8a',
    accent: '#efffdc',
    outline: '#5f9e4f',
    stability: 8,
    baseScore: 200,
    growSeconds: 2.8,
    rootNote: 261.63,
    yieldBiomes: ['heart', 'lumen', 'gilded'],
  },
  crystal: {
    id: 'crystal',
    name: 'Crystal Seed',
    structureName: 'Crystal Grove',
    tagline: 'A grove of humming light.',
    description: 'Grows a cluster of prismatic spires. Tall, luminous and rich in mineable crystal.',
    rarity: 'UNCOMMON',
    color: '#6ff7e6',
    accent: '#e4fffb',
    outline: '#2b9f9a',
    stability: 12,
    baseScore: 320,
    growSeconds: 3.1,
    rootNote: 329.63,
    yieldBiomes: ['prism', 'lumen', 'heart', 'sky'],
  },
  forest: {
    id: 'forest',
    name: 'Forest Seed',
    structureName: 'Bioluminescent Forest',
    tagline: 'A small galaxy of caps.',
    description: 'Sprouts a glowing grove of lumen trees and pale blossoms. Restores a wide area of stability.',
    rarity: 'UNCOMMON',
    color: '#ff9fe9',
    accent: '#ffe4fb',
    outline: '#b5529a',
    stability: 11,
    baseScore: 300,
    growSeconds: 3.0,
    rootNote: 293.66,
    yieldBiomes: ['lumen', 'heart', 'sky'],
  },
  bridge: {
    id: 'bridge',
    name: 'Bridge Seed',
    structureName: 'Natural Bridge',
    tagline: 'A path over nothing.',
    description: 'Grows a lantern-lit arch away from the planted face. Cross the rift and find a new edge.',
    rarity: 'RARE',
    color: '#b18cff',
    accent: '#f0e5ff',
    outline: '#6b4caf',
    stability: 10,
    baseScore: 380,
    growSeconds: 3.2,
    rootNote: 392.0,
    yieldBiomes: ['voidshelf', 'prism', 'sky'],
  },
  tower: {
    id: 'tower',
    name: 'Tower Seed',
    structureName: 'Vertical Spire',
    tagline: 'Reach for the old sky.',
    description: 'Grows a climbable spiral spire crowned in solarite. Follow the stair to a high observation deck.',
    rarity: 'EPIC',
    color: '#ffd36e',
    accent: '#fff6d9',
    outline: '#b7801f',
    stability: 16,
    baseScore: 460,
    growSeconds: 3.5,
    rootNote: 440.0,
    yieldBiomes: ['gilded', 'prism', 'voidshelf', 'sky'],
  },
};

export function getSeedType(seedId) {
  return SEED_TYPES[seedId] ?? null;
}

export function createStartingInventory() {
  return {
    plateau: 2,
    crystal: 1,
    forest: 0,
    bridge: 1,
    tower: 0,
  };
}

export function seedTotal(inventory) {
  return SEED_ORDER.reduce((sum, id) => sum + (inventory[id] ?? 0), 0);
}

const glyphs = {
  plateau: (color, accent, outline) => `
    <polygon points="24,7 43,17 24,27 5,17" fill="${accent}"/>
    <polygon points="5,17 24,27 24,30 5,20" fill="${color}"/>
    <polygon points="43,17 24,27 24,30 43,20" fill="${outline}"/>
    <polygon points="24,20 39,27 24,34 9,27" fill="${color}" opacity=".92"/>
    <polygon points="24,31 39,27 24,34 9,27" fill="${outline}" opacity=".8"/>
    <polygon points="9,27 24,34 24,38 9,31" fill="${outline}"/>
    <polygon points="39,27 24,34 24,38 39,31" fill="${color}" opacity=".55"/>`,
  crystal: (color, accent, outline) => `
    <polygon points="24,4 31,20 24,42 17,20" fill="${color}"/>
    <polygon points="24,4 31,20 24,26" fill="${accent}"/>
    <polygon points="24,26 31,20 24,42" fill="${outline}"/>
    <polygon points="13,16 18,25 12,38 8,24" fill="${outline}"/>
    <polygon points="35,18 40,26 35,41 31,27" fill="${color}" opacity=".8"/>
    <polygon points="13,16 18,25 12,30" fill="${color}" opacity=".9"/>`,
  forest: (color, accent, outline) => `
    <rect x="21" y="23" width="6" height="18" rx="2" fill="${accent}" opacity=".9"/>
    <path d="M8 24c0-9 7-14 16-14s16 5 16 14c0 3-2 5-5 5H13c-3 0-5-2-5-5Z" fill="${color}"/>
    <path d="M8 24c5 2 9-2 16-2s11 4 16 2c-1 3-3 5-6 5H13c-3 0-4-2-5-5Z" fill="${outline}"/>
    <circle cx="18" cy="16" r="1.6" fill="${accent}"/>
    <circle cx="29" cy="13" r="2" fill="${accent}"/>
    <circle cx="24" cy="30" r="1.4" fill="${color}"/>
    <circle cx="34" cy="26" r="1" fill="${color}"/>`,
  bridge: (color, accent, outline) => `
    <path d="M7 30c4-12 30-12 34 0" fill="none" stroke="${outline}" stroke-width="4" stroke-linecap="round"/>
    <path d="M7 27c4-12 30-12 34 0" fill="none" stroke="${color}" stroke-width="3" stroke-linecap="round"/>
    <path d="M8 27v8M15 21v14M23 18v17M31 20v15M40 26v9" stroke="${accent}" stroke-width="2" stroke-linecap="round"/>
    <path d="M7 35h34" stroke="${outline}" stroke-width="2" stroke-linecap="round" opacity=".6"/>
    <circle cx="24" cy="12" r="2.2" fill="${accent}"/>
    <circle cx="24" cy="12" r="4.5" fill="${accent}" opacity=".2"/>`,
  tower: (color, accent, outline) => `
    <polygon points="24,4 29,16 27,20 31,29 26,30 29,40 19,40 22,30 17,29 21,20 19,16" fill="${color}"/>
    <polygon points="24,4 29,16 27,20 31,29 26,30 24,20" fill="${accent}"/>
    <polygon points="24,20 17,29 22,30 24,20" fill="${outline}"/>
    <path d="M14 40h20M16 34h16" stroke="${outline}" stroke-width="3" stroke-linecap="round"/>
    <polygon points="24,4 26,12 24,17 22,12" fill="#ffffff" opacity=".9"/>`,
};

/** Inline custom voxel-seed glyphs — no bitmap icon set to mistake for another game. */
export function seedGlyphSvg(seedId) {
  const seed = getSeedType(seedId);
  if (!seed || !glyphs[seedId]) return '';
  return `<svg class="seed-glyph" viewBox="0 0 48 48" aria-hidden="true" focusable="false">${glyphs[seedId](seed.color, seed.accent, seed.outline)}</svg>`;
}

export function seedInventoryLabel(inventory) {
  return SEED_ORDER.map((id) => (inventory[id] ? `${SEED_TYPES[id].name} ×${inventory[id]}` : '')).filter(Boolean).join(' · ');
}
