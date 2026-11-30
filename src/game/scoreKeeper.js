/**
 * BLOOMSTONE — scoreKeeper
 * Scoring is about growth under pressure. Chained blooms multiply,
 * and growing while the world is nearly lost pays a danger bonus.
 */

export function bloomMultiplierForChain(chainCount) {
  return Math.min(2.5, 1 + Math.max(0, chainCount - 1) * 0.25);
}

export function calculateGrowthScore({
  seed,
  blocksPlaced,
  stabilityRestored,
  bloomChain = 1,
  dangerBloom = false,
}) {
  const base = seed?.baseScore ?? 250;
  const mass = Math.round(Math.max(0, blocksPlaced) * 3.5);
  const stability = Math.round(Math.max(0, stabilityRestored) * 14);
  const chainMultiplier = bloomMultiplierForChain(bloomChain);
  const dangerMultiplier = dangerBloom ? 1.5 : 1;
  const subtotal = base + mass + stability;
  const total = Math.round(subtotal * chainMultiplier * dangerMultiplier);
  return {
    total,
    base,
    mass,
    stability,
    chainMultiplier,
    dangerMultiplier,
    dangerBloom,
  };
}

export function seedCollectionScore(rarity) {
  switch (rarity) {
    case 'EPIC':
      return 240;
    case 'RARE':
      return 160;
    case 'UNCOMMON':
      return 90;
    default:
      return 40;
  }
}

export function rankForRun({ score = 0, seconds = 0, structures = 0 }) {
  const performance = score + structures * 90 + seconds * 8;
  if (performance >= 9500) {
    return {
      name: 'BLOOMSAINT',
      label: 'THE WORLD REMEMBERS YOUR NAME',
      blurb: 'You did not survive the unraveling. You outgrew it.',
      tone: '#ffd37a',
    };
  }
  if (performance >= 5200) {
    return {
      name: 'WORLDSMITH',
      label: 'ARCHITECT OF THE SECOND BLOOM',
      blurb: 'New horizons stand where the void had already claimed ground.',
      tone: '#6ff7e6',
    };
  }
  if (performance >= 2400) {
    return {
      name: 'GROVEKEEPER',
      label: 'A STEWARD OF LIVING LIGHT',
      blurb: 'The groves you planted kept the dark at arm’s length.',
      tone: '#b18cff',
    };
  }
  return {
    name: 'SEEDLING',
    label: 'THE FIRST GREEN SHOOT',
    blurb: 'Every bloom begins with one seed in the dark.',
    tone: '#a9ef8a',
  };
}
