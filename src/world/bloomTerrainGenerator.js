/**
 * BLOOMSTONE — bloomTerrainGenerator
 * Generates a single finite realm floating over the void: five biomes, a
 * tear in the west, crystal-rich shelves, golden ruins, and sky blooms above.
 * Everything is deterministic from the world seed.
 */

import {
  BIOMES,
  BIOME_IDS,
} from './biomeAtlas.js';
import {
  buildAncientBloomGrove,
  buildAncientRiftBridge,
  plantHeartGrove,
  raiseFloatingIslands,
  raiseRuinedSpire,
} from './ancientLandmarks.js';
import { BLOCK } from './blockCatalog.js';
import { createValueNoise2D, mulberry32, smoothstep, clamp, roundTo } from './noiseCraft.js';

export { BIOMES, BIOME_IDS };

const ISLAND_BASE_RADIUS = 42;

function biomeForColumn(x, z, center, noise, random) {
  const dx = x - center.x;
  const dz = z - center.z;
  const distance = Math.sqrt(dx * dx + dz * dz);
  if (distance < 15 + noise(x * 0.06, z * 0.06) * 3) return BIOME_IDS.HEART;
  const angle = Math.atan2(dz, dx) + (noise(x * 0.018 + 50, z * 0.018 + 50) - 0.5) * 0.75;
  const sector = ((angle + Math.PI * 2.25) % (Math.PI * 2)) / (Math.PI / 2);
  if (sector < 1) return BIOME_IDS.PRISM;
  if (sector < 2) return BIOME_IDS.GILDED;
  if (sector < 3) return BIOME_IDS.VOID;
  return BIOME_IDS.LUMEN;
}

function islandEdgeRadius(x, z, center, edgeNoise) {
  const angle = Math.atan2(z - center.z, x - center.x);
  const wobble =
    edgeNoise(Math.cos(angle) * 2.2 + 10, Math.sin(angle) * 2.2 + 10) * 9 +
    edgeNoise(x * 0.07 + 41, z * 0.07 - 13) * 4;
  return ISLAND_BASE_RADIUS + wobble;
}

function surfaceBlockFor(biomeId, patch, random) {
  const roll = random();
  switch (biomeId) {
    case BIOME_IDS.PRISM:
      if (patch < 0.28) return BLOCK.PRISMITE;
      if (patch > 0.7) return BLOCK.GLOWMOSS;
      if (roll < 0.08) return BLOCK.AMETHYST;
      if (roll < 0.12) return BLOCK.RIFTSTONE;
      return BLOCK.MOSSBRIGHT;
    case BIOME_IDS.LUMEN:
      if (patch > 0.7) return BLOCK.GLOWMOSS;
      if (patch < 0.25) return BLOCK.PALEBLOOM;
      if (roll < 0.05) return BLOCK.PRISMITE;
      return BLOCK.MOSSBRIGHT;
    case BIOME_IDS.GILDED:
      if (patch > 0.62) return BLOCK.GILDBARK;
      if (patch < 0.2) return BLOCK.SOLARITE;
      if (roll < 0.06) return BLOCK.GLOWMOSS;
      return BLOCK.MOSSBRIGHT;
    case BIOME_IDS.VOID:
      if (patch > 0.68) return BLOCK.ASHGLASS;
      if (patch < 0.24) return BLOCK.GLOWMOSS;
      if (roll < 0.04) return BLOCK.PRISMITE;
      return BLOCK.RIFTSTONE;
    default:
      if (patch > 0.66) return BLOCK.GLOWMOSS;
      if (patch < 0.16) return BLOCK.PALEBLOOM;
      if (patch < 0.28) return BLOCK.BLOOMSOIL;
      if (roll < 0.04) return BLOCK.PRISMITE;
      return BLOCK.MOSSBRIGHT;
  }
}

function soilBlockFor(biomeId, depth, random) {
  if (biomeId === BIOME_IDS.VOID) {
    return depth < 2 ? BLOCK.RIFTSTONE : BLOCK.VOIDROCK;
  }
  if (biomeId === BIOME_IDS.GILDED && random() < 0.18) return BLOCK.GILDBARK;
  return depth < 3 ? BLOCK.BLOOMSOIL : BLOCK.VOIDROCK;
}

function placeOreVeins(world, random, heightMap, seedCounts) {
  const oresByBiome = {
    [BIOME_IDS.PRISM]: [
      { value: BLOCK.PRISMITE, weight: 7 },
      { value: BLOCK.AMETHYST, weight: 3 },
      { value: BLOCK.BLOOMSTONE, weight: 0.35 },
    ],
    [BIOME_IDS.LUMEN]: [
      { value: BLOCK.AMETHYST, weight: 4 },
      { value: BLOCK.PRISMITE, weight: 4 },
      { value: BLOCK.BLOOMSTONE, weight: 0.5 },
    ],
    [BIOME_IDS.GILDED]: [
      { value: BLOCK.SOLARITE, weight: 6 },
      { value: BLOCK.AMETHYST, weight: 3 },
    ],
    [BIOME_IDS.VOID]: [
      { value: BLOCK.AMETHYST, weight: 4 },
      { value: BLOCK.RIFTVEIN, weight: 5 },
      { value: BLOCK.BLOOMSTONE, weight: 0.7 },
    ],
    [BIOME_IDS.HEART]: [
      { value: BLOCK.PRISMITE, weight: 4 },
      { value: BLOCK.AMETHYST, weight: 3 },
      { value: BLOCK.BLOOMSTONE, weight: 1 },
    ],
  };
  const total = Object.values(seedCounts).reduce((a, b) => a + b, 0);
  for (let i = 0; i < total; i += 1) {
    const x = Math.floor(random() * world.width);
    const z = Math.floor(random() * world.depth);
    const biome = world.getBiomeAt(x, z);
    const entries = oresByBiome[biome];
    if (!entries) continue;
    const surface = heightMap[x + z * world.width];
    if (surface <= 0) continue;
    const y = 4 + Math.floor(random() * Math.max(2, surface - 6));
    const ore = weightedChoice(entries, random);
    const size = 2 + Math.floor(random() * 6);
    let cx = x;
    let cy = y;
    let cz = z;
    for (let step = 0; step < size; step += 1) {
      const existing = world.getBlock(cx, cy, cz);
      if (existing === BLOCK.VOIDROCK || existing === BLOCK.DEEPSTRATA) {
        world.setBlock(cx, cy, cz, ore);
      }
      const direction = Math.floor(random() * 6);
      if (direction === 0) cx += 1;
      else if (direction === 1) cx -= 1;
      else if (direction === 2) cy += 1;
      else if (direction === 3) cy -= 1;
      else if (direction === 4) cz += 1;
      else cz -= 1;
      if (cy < 3 || cy >= surface) break;
    }
  }
}

function weightedChoice(entries, random) {
  const total = entries.reduce((sum, entry) => sum + entry.weight, 0);
  let roll = random() * total;
  for (const entry of entries) {
    roll -= entry.weight;
    if (roll <= 0) return entry.value;
  }
  return entries[entries.length - 1].value;
}

function createCrystalSpire(world, x, z, random, style = 'prism') {
  const baseY = world.findHighestSolidY(x, z) + 1;
  if (baseY <= 0) return;
  const spireCount = 1 + Math.floor(random() * 3);
  for (let i = 0; i < spireCount; i += 1) {
    const offsetX = i === 0 ? 0 : Math.round((random() - 0.5) * 5);
    const offsetZ = i === 0 ? 0 : Math.round((random() - 0.5) * 5);
    const height = (i === 0 ? 4 : 2) + Math.floor(random() * (style === 'prism' ? 9 : 5));
    const palette =
      style === 'gilded'
        ? [BLOCK.SOLARITE, BLOCK.SOLARITE, BLOCK.GILDBARK]
        : [BLOCK.PRISMITE, BLOCK.AMETHYST, BLOCK.PRISMITE];
    for (let level = 0; level < height; level += 1) {
      const lean = Math.round(Math.sin(level * 0.45 + i * 1.3) * 0.9);
      const block = level === height - 1 && height > 6 && random() < 0.35
        ? BLOCK.BLOOMSTONE
        : palette[Math.floor(random() * palette.length)];
      const bx = x + offsetX + lean;
      const bz = z + offsetZ + Math.round(Math.cos(level * 0.4 + i) * 0.6);
      if (world.getBlock(bx, baseY + level, bz) === BLOCK.AIR) {
        world.setBlock(bx, baseY + level, bz, block);
      }
    }
    if (height > 6) {
      world.setBlock(x + offsetX + 1, baseY, z + offsetZ, BLOCK.GLOWMOSS);
    }
  }
}

function createLumenTree(world, x, z, random) {
  const baseY = world.findHighestSolidY(x, z) + 1;
  if (baseY <= 0) return;
  const giant = random() < 0.08;
  const height = (giant ? 7 : 3) + Math.floor(random() * (giant ? 4 : 4));
  const leanX = Math.round((random() - 0.5) * 2);
  const leanZ = Math.round((random() - 0.5) * 2);
  for (let level = 0; level < height; level += 1) {
    const bx = x + Math.round(leanX * (level / height));
    const bz = z + Math.round(leanZ * (level / height));
    if (world.getBlock(bx, baseY + level, bz) === BLOCK.AIR) {
      world.setBlock(bx, baseY + level, bz, BLOCK.LUMENSTEM);
    }
  }
  const capY = baseY + height;
  const capRadius = giant ? 2 : 1;
  for (let dx = -capRadius; dx <= capRadius; dx += 1) {
    for (let dz = -capRadius; dz <= capRadius; dz += 1) {
      if (Math.abs(dx) + Math.abs(dz) > capRadius + 1) continue;
      if (random() < 0.15) continue;
      const bx = x + leanX + dx;
      const bz = z + leanZ + dz;
      if (world.getBlock(bx, capY, bz) === BLOCK.AIR) {
        world.setBlock(bx, capY, bz, BLOCK.LUMENCAP);
      }
      if (capRadius === 2 && dx === 0 && dz === 0 && world.getBlock(bx, capY + 1, bz) === BLOCK.AIR) {
        world.setBlock(bx, capY + 1, bz, BLOCK.PALEBLOOM);
      }
    }
  }
  if (random() < 0.5) {
    const drop = 1 + Math.floor(random() * 3);
    for (let i = 0; i < drop; i += 1) {
      const bx = x + leanX + (random() < 0.5 ? 1 : -1);
      if (world.getBlock(bx, capY - i, z + leanZ) === BLOCK.AIR) {
        world.setBlock(bx, capY - i, z + leanZ, random() < 0.4 ? BLOCK.PALEBLOOM : BLOCK.AMETHYST);
      }
    }
  }
}

function createVoidFang(world, x, z, random) {
  const baseY = world.findHighestSolidY(x, z) + 1;
  if (baseY <= 0) return;
  const height = 1 + Math.floor(random() * 5);
  for (let level = 0; level < height; level += 1) {
    const block = level === 0 ? BLOCK.RIFTSTONE : random() < 0.25 ? BLOCK.RIFTVEIN : BLOCK.AMETHYST;
    const bx = x + Math.round(Math.sin(level) * 0.6);
    if (world.getBlock(bx, baseY + level, z) === BLOCK.AIR) {
      world.setBlock(bx, baseY + level, z, block);
    }
  }
  if (random() < 0.4) {
    world.setBlock(x, baseY, z + 1, BLOCK.GLOWMOSS);
  }
}

export function placeSeedPodCluster(world, x, z, random) {
  const baseY = world.findHighestSolidY(x, z) + 1;
  if (baseY <= 0) return null;
  let placed = 0;
  if (world.getBlock(x, baseY, z) === BLOCK.AIR) {
    world.setBlock(x, baseY, z, BLOCK.SEEDPOD);
    placed += 1;
  }
  if (random() < 0.7) {
    const ox = random() < 0.5 ? 1 : -1;
    if (world.getBlock(x + ox, baseY, z) === BLOCK.AIR) {
      world.setBlock(x + ox, baseY, z, BLOCK.SEEDPOD);
      placed += 1;
    }
  }
  if (random() < 0.4) {
    if (world.getBlock(x, baseY + 1, z) === BLOCK.AIR) {
      world.setBlock(x, baseY + 1, z, BLOCK.SEEDPOD);
      placed += 1;
    }
  }
  if (world.getBlock(x, baseY - 1, z) !== BLOCK.AIR && random() < 0.7) {
    world.setBlock(x, baseY - 1, z, BLOCK.GLOWMOSS);
  }
  return placed ? { x, y: baseY, z, count: placed } : null;
}

function scatterDecorations(world, random, heightMap, center) {
  const pickLand = (minRadius, maxRadius, required) => {
    for (let tries = 0; tries < 40; tries += 1) {
      const angle = random() * Math.PI * 2;
      const radius = minRadius + Math.sqrt(random()) * (maxRadius - minRadius);
      const x = Math.round(center.x + Math.cos(angle) * radius);
      const z = Math.round(center.z + Math.sin(angle) * radius);
      if (x < 4 || z < 4 || x > world.width - 4 || z > world.depth - 4) continue;
      const distanceFromSpawn = Math.hypot(x - center.x, z - center.z);
      if (distanceFromSpawn < 10.5) continue;
      if (heightMap[x + z * world.width] <= 0) continue;
      if (required && world.getBiomeAt(x, z) !== required) continue;
      return { x, z };
    }
    return null;
  };

  for (let i = 0; i < 46; i += 1) {
    const point = pickLand(8, 45, BIOME_IDS.PRISM);
    if (point) createCrystalSpire(world, point.x, point.z, random, 'prism');
  }
  for (let i = 0; i < 38; i += 1) {
    const point = pickLand(8, 45, BIOME_IDS.LUMEN);
    if (point) createLumenTree(world, point.x, point.z, random);
  }
  for (let i = 0; i < 22; i += 1) {
    const point = pickLand(8, 44, BIOME_IDS.GILDED);
    if (point) createCrystalSpire(world, point.x, point.z, random, 'gilded');
  }
  for (let i = 0; i < 20; i += 1) {
    const point = pickLand(8, 45, BIOME_IDS.VOID);
    if (point) createVoidFang(world, point.x, point.z, random);
  }
  for (let i = 0; i < 12; i += 1) {
    const point = pickLand(8, 45, BIOME_IDS.HEART);
    if (point) createCrystalSpire(world, point.x, point.z, random, 'prism');
  }

  // Low flowering moss across the living regions.
  for (let i = 0; i < 560; i += 1) {
    const angle = random() * Math.PI * 2;
    const radius = 6 + Math.sqrt(random()) * 38;
    const x = Math.round(center.x + Math.cos(angle) * radius);
    const z = Math.round(center.z + Math.sin(angle) * radius);
    if (x < 2 || z < 2 || x > world.width - 2 || z > world.depth - 2) continue;
    const surface = heightMap[x + z * world.width];
    if (surface <= 0) continue;
    const biome = world.getBiomeAt(x, z);
    if (biome === BIOME_IDS.VOID && random() < 0.7) continue;
    const top = world.getBlock(x, surface, z);
    if (top !== BLOCK.MOSSBRIGHT && top !== BLOCK.GLOWMOSS) continue;
    if (random() < 0.35) {
      world.setBlock(x, surface, z, BLOCK.GLOWMOSS);
    } else if (world.getBlock(x, surface + 1, z) === BLOCK.AIR) {
      world.setBlock(x, surface + 1, z, random() < 0.25 ? BLOCK.PALEBLOOM : BLOCK.GLOWMOSS);
    }
  }
}

export function generateBloomTerrain(world, seedNumber) {
  const seed = seedNumber >>> 0;
  const random = mulberry32(seed ^ 0x9e3779b9);
  const noise = createValueNoise2D(mulberry32(seed + 17));
  const edgeNoise = createValueNoise2D(mulberry32(seed + 991));
  const center = world.center;
  const heightMap = new Int16Array(world.width * world.depth);
  const biomeMap = new Uint8Array(world.width * world.depth);
  const centerX = center.x;
  const centerZ = center.z;

  for (let x = 0; x < world.width; x += 1) {
    for (let z = 0; z < world.depth; z += 1) {
      const distance = Math.hypot(x - centerX, z - centerZ);
      const edgeRadius = islandEdgeRadius(x, z, center, edgeNoise);
      if (distance > edgeRadius + 1) continue;
      const edge = clamp((edgeRadius - distance) / 8, 0, 1);
      const biomeId = biomeForColumn(x, z, center, noise, random);
      world.setBiomeAt(x, z, biomeId);
      biomeMap[x + z * world.width] = biomeId;

      const broad = noise(x * 0.028, z * 0.028);
      const detail = noise(x * 0.09 + 70, z * 0.09 - 33);
      const ridge = 1 - Math.abs(noise(x * 0.027 + 77, z * 0.027 + 12) * 2 - 1);
      let height = 10 + broad * 9 + detail * 3;

      if (biomeId === BIOME_IDS.PRISM) {
        height += 3 + ridge * 6;
        height = roundTo(height, 2);
      } else if (biomeId === BIOME_IDS.LUMEN) {
        height += 1 + broad * 2.5;
      } else if (biomeId === BIOME_IDS.GILDED) {
        height += 2 + ridge * 4.5;
        height = roundTo(height, 2);
      } else if (biomeId === BIOME_IDS.VOID) {
        height -= 2.2;
        height += detail * 3.4;
      }
      if (biomeId === BIOME_IDS.HEART) {
        const heartBlend = smoothstep(22, 10, distance);
        const overlookRise = 4.2 * smoothstep(14, 1.5, distance);
        height = height * (1 - heartBlend) + (17.2 + detail * 1.1 + overlookRise) * heartBlend;
      }

      if (edge < 0.6) {
        height = 5 + (height - 5) * edge * 1.6;
      }
      height = clamp(Math.round(height), 5, 33);

      // The Unraveling Rift: a canyon that splits the western woods.
      let riftInfluence = 0;
      if (x > 20 && x < 56) {
        const riftZ = centerZ + Math.sin((x - centerX) * 0.1) * 12 + noise(x * 0.035 + 5, 7) * 5;
        const riftWidth = 3.2 + noise(x * 0.09, 19) * 1.8;
        const riftDistance = Math.abs(z - riftZ);
        if (riftDistance < riftWidth) {
          riftInfluence = 1 - riftDistance / riftWidth;
          height = Math.round(6 + (1 - riftInfluence) * 2 + detail * 1.2);
        }
      }

      heightMap[x + z * world.width] = height;
      const patch = noise(x * 0.078 + 31, z * 0.078 - 47);
      const surfaceBlock = surfaceBlockFor(biomeId, patch, random);
      const topBlock = riftInfluence > 0.45 ? (random() < 0.3 ? BLOCK.RIFTVEIN : BLOCK.RIFTSTONE) : surfaceBlock;
      const thickness = 5 + Math.round(edge * 6 + broad * 5);
      const bottom = Math.max(1, height - thickness);

      for (let y = height; y >= bottom; y -= 1) {
        const depth = height - y;
        let block;
        if (depth === 0) {
          block = topBlock;
        } else if (depth <= 3) {
          block = soilBlockFor(biomeId, depth, random);
        } else if (y <= bottom + 1) {
          block = BLOCK.DEEPSTRATA;
        } else {
          block = BLOCK.VOIDROCK;
        }
        world.setBlock(x, y, z, block);
      }
      // Violet veins along rift walls.
      if (riftInfluence > 0.55) {
        for (let i = 0; i < 3; i += 1) {
          const vy = height - 1 - Math.floor(random() * 5);
          if (world.getBlock(x, vy, z) === BLOCK.RIFTSTONE && random() < 0.6) {
            world.setBlock(x, vy, z, BLOCK.RIFTVEIN);
          }
        }
      }
    }
  }

  placeOreVeins(world, random, heightMap, {
    [BIOME_IDS.PRISM]: 42,
    [BIOME_IDS.LUMEN]: 28,
    [BIOME_IDS.GILDED]: 30,
    [BIOME_IDS.VOID]: 24,
    [BIOME_IDS.HEART]: 14,
  });

  scatterDecorations(world, random, heightMap, center);
  const heartPlants = plantHeartGrove(world, random, center);

  // A generous first encounter with seedpods: readable from the spawn plateau.
  const starterPods = [];
  const starterOffsets = [
    [1, 5],
    [5, 3],
    [-4, 5],
    [8, -2],
    [-7, -4],
    [3, 9],
    [-10, 2],
    [-6, 8],
  ];

  // A low ring of bloomlight frames the spawn overlook without walling it in.
  const overlookRing = [
    [-5, -2, BLOCK.PALEBLOOM],
    [5, -2, BLOCK.PRISMITE],
    [-4, 4, BLOCK.GLOWMOSS],
    [4, 4, BLOCK.PALEBLOOM],
    [-6, 1, BLOCK.PRISMITE],
    [6, 1, BLOCK.GLOWMOSS],
  ];
  for (const [dx, dz, type] of overlookRing) {
    const x = centerX + dx;
    const z = centerZ + dz;
    const ground = world.findHighestSolidY(x, z);
    if (ground > 0 && world.getBlock(x, ground + 1, z) === BLOCK.AIR) {
      world.setBlock(x, ground + 1, z, type);
    }
  }
  for (const [dx, dz] of starterOffsets) {
    const x = centerX + dx;
    const z = centerZ + dz;
    if (heightMap[x + z * world.width] <= 0) continue;
    const cluster = placeSeedPodCluster(world, x, z, random);
    if (cluster) starterPods.push(cluster);
  }
  for (let i = 0; i < 30; i += 1) {
    const angle = random() * Math.PI * 2;
    const radius = 10 + Math.sqrt(random()) * 33;
    const x = Math.round(centerX + Math.cos(angle) * radius);
    const z = Math.round(centerZ + Math.sin(angle) * radius);
    if (x < 3 || z < 3 || x > world.width - 3 || z > world.depth - 3) continue;
    if (heightMap[x + z * world.width] <= 0) continue;
    placeSeedPodCluster(world, x, z, random);
  }

  // Landmarks: where the old bloom still stands.
  let grove = null;
  for (const [angleOffset, distance] of [
    [-0.45, 28],
    [-0.2, 32],
    [-0.75, 25],
  ]) {
    const angle = -Math.PI / 4 + angleOffset;
    const gx = Math.round(centerX + Math.cos(angle) * distance);
    const gz = Math.round(centerZ + Math.sin(angle) * distance);
    const gy = world.findHighestSolidY(gx, gz) + 1;
    if (gy > 8) {
      grove = buildAncientBloomGrove(world, gx, gy, gz, random);
      break;
    }
  }
  if (!grove) {
    const gx = centerX + 24;
    const gz = centerZ - 24;
    grove = buildAncientBloomGrove(world, gx, world.findHighestSolidY(gx, gz) + 1, gz, random);
  }

  // Find the deepest point of the rift near x = 42 for the old bridge.
  let riftCenterZ = centerZ;
  let deepest = 99;
  for (let z = 40; z < 78; z += 1) {
    const top = world.findHighestSolidY(42, z);
    if (top > 0 && top < deepest) {
      deepest = top;
      riftCenterZ = z;
    }
  }
  const bridge = buildAncientRiftBridge(world, 43, riftCenterZ, random);

  const spire = raiseRuinedSpire(
    world,
    centerX + 26,
    centerZ + 27,
    random,
  );

  const skyIslands = raiseFloatingIslands(world, random, 6);

  // Carve a clean, readable spawn terrace last.
  const spawnTop = world.findHighestSolidY(centerX, centerZ);
  for (let dx = -2; dx <= 2; dx += 1) {
    for (let dz = -2; dz <= 2; dz += 1) {
      const x = centerX + dx;
      const z = centerZ + dz;
      const top = world.findHighestSolidY(x, z);
      for (let y = top + 1; y < top + 6; y += 1) {
        if (world.getBlock(x, y, z) !== BLOCK.AIR) world.setBlock(x, y, z, BLOCK.AIR);
      }
      if (world.getBlock(x, top, z) === BLOCK.AIR) {
        world.setBlock(x, top, z, BLOCK.MOSSBRIGHT);
      }
    }
  }

  const spawn = {
    x: centerX + 0.5,
    y: spawnTop + 1.001,
    z: centerZ + 0.5,
    yaw: Math.PI - 0.1,
  };

  return {
    seedNumber: seed,
    spawn,
    grove,
    bridge,
    spire,
    skyIslands,
    starterPods,
    heartPlants,
    biomeMap,
    heightMap,
    titleFocus: { x: grove.x, y: grove.y + 11, z: grove.z },
    stats: {
      surfaceMin: Math.min(...heightMap.filter((value) => value > 0)),
      surfaceMax: Math.max(...heightMap),
      seedPods: starterPods.length,
    },
  };
}
