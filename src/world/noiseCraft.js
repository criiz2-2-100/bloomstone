/**
 * BLOOMSTONE — noiseCraft
 * Seeded chance, smooth noise and small math rituals used by the terrain
 * generator and by every seed-grown structure.
 */

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function seedToNumber(seedInput) {
  if (typeof seedInput === 'number' && Number.isFinite(seedInput)) return Math.floor(seedInput) >>> 0;
  if (typeof seedInput === 'string') {
    let hash = 2166136261;
    for (let i = 0; i < seedInput.length; i += 1) {
      hash ^= seedInput.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0;
  }
  return Math.floor(Math.random() * 0xffffffff) >>> 0;
}

export function createValueNoise2D(random) {
  const source = Array.from({ length: 256 }, (_, i) => i);
  for (let i = source.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [source[i], source[j]] = [source[j], source[i]];
  }
  const perm = new Uint16Array(512);
  for (let i = 0; i < 512; i += 1) perm[i] = source[i & 255];

  const fade = (t) => t * t * (3 - 2 * t);
  const lerp = (a, b, t) => a + (b - a) * t;
  const valueAt = (ix, iy) => perm[(perm[ix & 255] + (iy & 255)) & 255] / 255;

  const noise = (x, y) => {
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const tx = fade(x - x0);
    const ty = fade(y - y0);
    const a = valueAt(x0, y0);
    const b = valueAt(x0 + 1, y0);
    const c = valueAt(x0, y0 + 1);
    const d = valueAt(x0 + 1, y0 + 1);
    return lerp(lerp(a, b, tx), lerp(c, d, tx), ty);
  };

  noise.fbm = (x, y, octaves = 4, lacunarity = 2, gain = 0.5) => {
    let amplitude = 1;
    let frequency = 1;
    let sum = 0;
    let normalizer = 0;
    for (let i = 0; i < octaves; i += 1) {
      sum += noise(x * frequency, y * frequency) * amplitude;
      normalizer += amplitude;
      amplitude *= gain;
      frequency *= lacunarity;
    }
    return sum / normalizer;
  };

  return noise;
}

export const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
export const lerp = (a, b, t) => a + (b - a) * t;

export function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function pick(random, list) {
  return list[Math.floor(random() * list.length)];
}

export function weightedPick(random, entries) {
  let total = 0;
  for (const entry of entries) total += entry.weight;
  let roll = random() * total;
  for (const entry of entries) {
    roll -= entry.weight;
    if (roll <= 0) return entry.value;
  }
  return entries[entries.length - 1].value;
}

export function roundTo(value, step) {
  return Math.round(value / step) * step;
}
