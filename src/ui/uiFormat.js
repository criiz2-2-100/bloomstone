/** Shared UI number/time formatting for BLOOMSTONE. */

export function formatDuration(totalSeconds) {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(remainder).padStart(2, '0')}`;
}

export function formatNumber(value) {
  return Math.max(0, Math.round(value)).toLocaleString('en-US');
}

export function formatSeedNumber(seedNumber) {
  return (seedNumber >>> 0).toString(16).toUpperCase().padStart(6, '0');
}

export function formatMultiplier(multiplier) {
  return `×${multiplier.toFixed(2)}`;
}
