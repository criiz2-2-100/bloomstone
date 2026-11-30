/**
 * BLOOMSTONE — growSeedStructure
 * The botanical blueprints. A planted seed is resolved into a set of voxels
 * that will be grown over time. Shape, palette and order are all seed-specific.
 *
 * Functions:
 *   growPlateauLandmass     — flat buildable terrace
 *   growCrystalForest       — cluster of prismatic spires
 *   buildBridgeFromSeed     — a lantern-lit arch away from the planted face
 *   growTowerSpire          — climbable spiral spire and sky deck
 *   growBioluminescentForest— mushroom grove
 */

import { BLOCK } from '../world/blockCatalog.js';
import { getSeedType } from './seedCatalog.js';

class VoxelBlueprint {
  constructor(world) {
    this.world = world;
    this.voxels = new Map();
    this.origin = { x: 0, y: 0, z: 0 };
  }

  add(x, y, z, type) {
    if (!type) return false;
    if (y < 0 || y >= this.world.height) return false;
    if (x < 0 || z < 0 || x >= this.world.width || z >= this.world.depth) return false;
    if (this.world.getBlock(x, y, z) !== BLOCK.AIR) return false;
    const key = `${x},${y},${z}`;
    if (this.voxels.has(key)) return false;
    this.voxels.set(key, { x, y, z, type });
    return true;
  }

  size() {
    return this.voxels.size;
  }

  toArray() {
    return [...this.voxels.values()];
  }
}

function cardinalDirection(direction) {
  if (!direction) return { x: 1, z: 0 };
  const ax = Math.abs(direction.x);
  const az = Math.abs(direction.z);
  if (ax >= az) return { x: direction.x >= 0 ? 1 : -1, z: 0 };
  return { x: 0, z: direction.z >= 0 ? 1 : -1 };
}

function perpendicular(direction) {
  return { x: -direction.z, z: direction.x };
}

function growPlateauLandmass(blueprint, { anchor, direction, random }) {
  const dir = cardinalDirection(direction);
  const perp = perpendicular(dir);
  const topY = anchor.y;
  const length = 6 + Math.floor(random() * 2);
  const halfWidth = 3;
  const centerAlong = length * 0.5;

  for (let along = 0; along <= length; along += 1) {
    for (let side = -halfWidth; side <= halfWidth; side += 1) {
      const nx = (along - centerAlong) / (length * 0.62);
      const nz = side / (halfWidth + 0.4);
      if (nx * nx + nz * nz > 1.02) continue;
      const wobble = random() < 0.08 ? 1 : 0;
      const x = anchor.x + dir.x * along + perp.x * side;
      const z = anchor.z + dir.z * along + perp.z * side;
      const top = topY + wobble;
      blueprint.add(x, top, z, random() < 0.14 ? BLOCK.GLOWMOSS : BLOCK.MOSSBRIGHT);
      blueprint.add(x, top - 1, z, random() < 0.1 ? BLOCK.PRISMITE : BLOCK.BLOOMSOIL);
      if (random() < 0.75) blueprint.add(x, top - 2, z, BLOCK.VOIDROCK);
      if (random() < 0.32) blueprint.add(x, top - 3, z, BLOCK.VOIDROCK);
      if (random() < 0.06) blueprint.add(x, top + 1, z, random() < 0.4 ? BLOCK.PALEBLOOM : BLOCK.GLOWMOSS);
    }
  }

  // A lantern at the new edge gives the plateau a destination.
  const lanternX = anchor.x + dir.x * (length - 1) + perp.x * 0;
  const lanternZ = anchor.z + dir.z * (length - 1) + perp.z * 0;
  for (let height = 1; height <= 3; height += 1) {
    blueprint.add(lanternX, topY + height, lanternZ, height === 3 ? BLOCK.AMETHYST : BLOCK.PRISMITE);
  }
  blueprint.add(lanternX, topY + 4, lanternZ, BLOCK.BLOOMSTONE);
}

function growCrystalForest(blueprint, { anchor, random }) {
  const center = { x: anchor.x, y: anchor.y, z: anchor.z };
  const centralHeight = 7 + Math.floor(random() * 7);

  // Luminous root mound.
  for (let dx = -2; dx <= 2; dx += 1) {
    for (let dz = -2; dz <= 2; dz += 1) {
      if (dx * dx + dz * dz > 6.5) continue;
      blueprint.add(center.x + dx, center.y - 1, center.z + dz, random() < 0.35 ? BLOCK.GLOWMOSS : BLOCK.BLOOMSOIL);
      if (random() < 0.35) blueprint.add(center.x + dx, center.y - 2, center.z + dz, BLOCK.MOSSBRIGHT);
    }
  }

  const buildSpire = (baseX, baseZ, height, thickness = 1) => {
    for (let level = 0; level < height; level += 1) {
      const lean = Math.round(Math.sin(level * 0.42) * (height > 9 ? 1.2 : 0.5));
      const block = level === height - 1
        ? (random() < 0.45 ? BLOCK.BLOOMSTONE : BLOCK.PRISMITE)
        : level % 4 === 0
          ? BLOCK.AMETHYST
          : BLOCK.PRISMITE;
      for (let tx = 0; tx < thickness; tx += 1) {
        for (let tz = 0; tz < thickness; tz += 1) {
          blueprint.add(baseX + tx + lean, center.y + level, baseZ + tz, block);
        }
      }
      if (level === Math.floor(height * 0.55) && height > 6) {
        blueprint.add(baseX - 1 + lean, center.y + level, baseZ, BLOCK.AMETHYST);
        blueprint.add(baseX + 1 + lean, center.y + level, baseZ, BLOCK.PRISMITE);
      }
    }
    blueprint.add(baseX, center.y - 1, baseZ, BLOCK.PRISMITE);
  };

  buildSpire(center.x, center.z, centralHeight, centralHeight > 10 ? 2 : 1);
  const satellites = 4 + Math.floor(random() * 4);
  for (let i = 0; i < satellites; i += 1) {
    const angle = (i / satellites) * Math.PI * 2 + random() * 0.6;
    const distance = 1.6 + random() * 2.6;
    const sx = center.x + Math.round(Math.cos(angle) * distance);
    const sz = center.z + Math.round(Math.sin(angle) * distance);
    const height = 2 + Math.floor(random() * 6);
    buildSpire(sx, sz, height, 1);
  }

  // Slow orbit shards add levitation to the silhouette.
  for (let i = 0; i < 7; i += 1) {
    const angle = random() * Math.PI * 2;
    const distance = 2 + random() * 3;
    const height = 3 + Math.floor(random() * 9);
    blueprint.add(
      center.x + Math.round(Math.cos(angle) * distance),
      center.y + height,
      center.z + Math.round(Math.sin(angle) * distance),
      random() < 0.5 ? BLOCK.AMETHYST : BLOCK.PRISMITE,
    );
  }
}

function buildBridgeFromSeed(blueprint, { anchor, direction, random }) {
  const dir = cardinalDirection(direction);
  const perp = perpendicular(dir);
  const length = 13 + Math.floor(random() * 4);
  const halfWidth = 2;
  const height = anchor.y;

  for (let step = 0; step < length; step += 1) {
    const t = step / (length - 1);
    const arch = Math.round(Math.sin(t * Math.PI) * 2.6);
    const deckY = height + arch;
    for (let side = -halfWidth; side <= halfWidth; side += 1) {
      const x = anchor.x + dir.x * step + perp.x * side;
      const z = anchor.z + dir.z * step + perp.z * side;
      const deck = random() < 0.18 ? BLOCK.GLOWMOSS : BLOCK.BLOOMSOIL;
      blueprint.add(x, deckY, z, side === 0 && random() < 0.3 ? BLOCK.MOSSBRIGHT : deck);
      if (Math.abs(side) === halfWidth) {
        blueprint.add(x, deckY + 1, z, side === halfWidth ? BLOCK.GILDBARK : BLOCK.GILDBARK);
        if (step % 3 === 0) blueprint.add(x, deckY + 2, z, step % 6 === 0 ? BLOCK.AMETHYST : BLOCK.PRISMITE);
        if (step % 4 === 0) {
          blueprint.add(x, deckY - 1, z, BLOCK.AMETHYST);
          blueprint.add(x, deckY - 2, z, BLOCK.PRISMITE);
        }
      }
    }
    if (step === 0 || step === length - 1) {
      for (let drop = 1; drop <= 3; drop += 1) {
        blueprint.add(anchor.x + dir.x * step, deckY - drop, anchor.z + dir.z * step, BLOCK.GILDBARK);
      }
    }
  }

  // Lantern crown in the middle of the span.
  const mid = Math.floor(length / 2);
  const midY = height + Math.round(Math.sin((mid / (length - 1)) * Math.PI) * 2.6);
  blueprint.add(anchor.x + dir.x * mid + perp.x * halfWidth, midY + 2, anchor.z + dir.z * mid + perp.z * halfWidth, BLOCK.BLOOMSTONE);
  blueprint.add(anchor.x + dir.x * mid - perp.x * halfWidth, midY + 2, anchor.z + dir.z * mid - perp.z * halfWidth, BLOCK.BLOOMSTONE);
}

function growTowerSpire(blueprint, { anchor, random }) {
  const height = 14 + Math.floor(random() * 6);
  const centerX = anchor.x;
  const centerZ = anchor.z;

  for (let level = 0; level < height; level += 1) {
    const t = level / height;
    const radius = Math.max(0.6, 2.4 * (1 - t * 0.72));
    const rings = Math.max(7, Math.round(radius * 8));
    for (let i = 0; i < rings; i += 1) {
      const angle = (i / rings) * Math.PI * 2 + level * 0.16;
      const bx = centerX + Math.round(Math.cos(angle) * radius);
      const bz = centerZ + Math.round(Math.sin(angle) * radius);
      let type;
      if (level % 5 === 0) type = BLOCK.SOLARITE;
      else if (level % 3 === 0) type = BLOCK.AMETHYST;
      else if (level % 7 === 1) type = BLOCK.RIFTVEIN;
      else type = BLOCK.PRISMITE;
      blueprint.add(bx, anchor.y + level, bz, type);
    }
    if (level % 3 === 0) {
      blueprint.add(centerX, anchor.y + level, centerZ, level % 6 === 0 ? BLOCK.BLOOMSTONE : BLOCK.PRISMITE);
    }
    if (level % 5 === 2) {
      const angle = level * 0.9;
      const outX = centerX + Math.round(Math.cos(angle) * (radius + 1));
      const outZ = centerZ + Math.round(Math.sin(angle) * (radius + 1));
      blueprint.add(outX, anchor.y + level, outZ, BLOCK.AMETHYST);
    }
  }

  // A one-block-wide bloom stair follows a discrete square ring around the
  // spire. Every step is adjacent to the last and exactly one block higher, so
  // the one-block step-up can always follow it to the observation deck.
  const stairRing = [];
  const stairReach = 4;
  for (let i = -stairReach; i <= stairReach; i += 1) stairRing.push({ x: i, z: -stairReach });
  for (let i = -stairReach + 1; i <= stairReach; i += 1) stairRing.push({ x: stairReach, z: i });
  for (let i = stairReach - 1; i >= -stairReach; i -= 1) stairRing.push({ x: i, z: stairReach });
  for (let i = stairReach - 1; i > -stairReach; i -= 1) stairRing.push({ x: -stairReach, z: i });
  for (let level = 0; level < height; level += 1) {
    const step = stairRing[level % stairRing.length];
    const type = level % 4 === 0 ? BLOCK.SOLARITE : level % 2 === 0 ? BLOCK.AMETHYST : BLOCK.PRISMITE;
    blueprint.add(centerX + step.x, anchor.y + level, centerZ + step.z, type);
  }

  // The stair opens onto an observation deck just beneath the crown.
  const deckY = anchor.y + height - 1;
  for (let dx = -2; dx <= 2; dx += 1) {
    for (let dz = -2; dz <= 2; dz += 1) {
      if (Math.abs(dx) + Math.abs(dz) > 3) continue;
      blueprint.add(centerX + dx, deckY, centerZ + dz, Math.abs(dx) + Math.abs(dz) === 3 ? BLOCK.SOLARITE : BLOCK.PRISMITE);
    }
  }

  // Connect the top step to the deck with a short L-shaped landing.
  const topStep = stairRing[(height - 1) % stairRing.length];
  let walkX = topStep.x;
  let walkZ = topStep.z;
  for (let guard = 0; guard < 10 && Math.abs(walkX) + Math.abs(walkZ) > 2; guard += 1) {
    if (Math.abs(walkX) >= Math.abs(walkZ)) walkX -= Math.sign(walkX);
    else walkZ -= Math.sign(walkZ);
    blueprint.add(centerX + walkX, deckY, centerZ + walkZ, BLOCK.SOLARITE);
  }

  // Crown of shards.
  const crownY = anchor.y + height;
  blueprint.add(centerX, crownY, centerZ, BLOCK.BLOOMSTONE);
  const crownCount = 5;
  for (let i = 0; i < crownCount; i += 1) {
    const angle = (i / crownCount) * Math.PI * 2;
    const bx = centerX + Math.round(Math.cos(angle) * 1.6);
    const bz = centerZ + Math.round(Math.sin(angle) * 1.6);
    const crownHeight = 2 + Math.floor(random() * 3);
    for (let level = 0; level < crownHeight; level += 1) {
      blueprint.add(bx, crownY + level, bz, level === crownHeight - 1 ? BLOCK.SOLARITE : BLOCK.PRISMITE);
    }
  }
  for (let i = 0; i < 3; i += 1) {
    const angle = random() * Math.PI * 2;
    blueprint.add(
      centerX + Math.round(Math.cos(angle) * 3),
      anchor.y + 4 + Math.floor(random() * (height - 6)),
      centerZ + Math.round(Math.sin(angle) * 3),
      BLOCK.SOLARITE,
    );
  }
}

function growBioluminescentForest(blueprint, { anchor, random }) {
  const treeCount = 5 + Math.floor(random() * 4);
  const planted = [];

  const plantTree = (x, z) => {
    const base = anchor.y;
    const height = 3 + Math.floor(random() * 5);
    for (let level = 0; level < height; level += 1) {
      const lean = Math.round(Math.sin(level * 0.35 + x) * 0.6);
      blueprint.add(x + lean, base + level, z, BLOCK.LUMENSTEM);
    }
    const capY = base + height;
    const capRadius = height > 5 ? 2 : 1;
    for (let dx = -capRadius; dx <= capRadius; dx += 1) {
      for (let dz = -capRadius; dz <= capRadius; dz += 1) {
        if (Math.abs(dx) + Math.abs(dz) > capRadius + 1) continue;
        if (random() < 0.22) continue;
        blueprint.add(x + leanOffset(height, x) + dx, capY, z + dz, BLOCK.LUMENCAP);
      }
    }
    blueprint.add(x + leanOffset(height, x), capY + 1, z, random() < 0.4 ? BLOCK.PALEBLOOM : BLOCK.LUMENCAP);
    blueprint.add(x + 1, base, z, BLOCK.GLOWMOSS);

    if (random() < 0.7) {
      const drop = 1 + Math.floor(random() * 3);
      for (let i = 0; i < drop; i += 1) {
        blueprint.add(
          x + (random() < 0.5 ? 1 : -1),
          capY - 1 - i,
          z + (random() < 0.5 ? 1 : -1),
          i % 2 === 0 ? BLOCK.PALEBLOOM : BLOCK.AMETHYST,
        );
      }
    }
    for (let i = 0; i < 3; i += 1) {
      const angle = random() * Math.PI * 2;
      const distance = 1 + random() * 3.4;
      blueprint.add(
        x + Math.round(Math.cos(angle) * distance),
        base + 1 + Math.floor(random() * 4),
        z + Math.round(Math.sin(angle) * distance),
        BLOCK.PALEBLOOM,
      );
    }
    planted.push({ x, z });
  };

  plantTree(anchor.x, anchor.z);
  for (let i = 0; i < treeCount; i += 1) {
    let tries = 0;
    while (tries < 12) {
      tries += 1;
      const angle = random() * Math.PI * 2;
      const distance = 1.5 + random() * 3.5;
      const x = anchor.x + Math.round(Math.cos(angle) * distance);
      const z = anchor.z + Math.round(Math.sin(angle) * distance);
      if (planted.some((tree) => tree.x === x && tree.z === z)) continue;
      plantTree(x, z);
      break;
    }
  }

  for (let i = 0; i < 14; i += 1) {
    const angle = random() * Math.PI * 2;
    const distance = 1 + random() * 4.5;
    blueprint.add(
      anchor.x + Math.round(Math.cos(angle) * distance),
      anchor.y,
      anchor.z + Math.round(Math.sin(angle) * distance),
      random() < 0.5 ? BLOCK.GLOWMOSS : BLOCK.PALEBLOOM,
    );
  }
}

function leanOffset(height, seedValue) {
  return Math.round(Math.sin(height * 0.35 + seedValue) * 0.6);
}

export function generateSeedStructure(seedId, { world, anchor, direction, normal, random }) {
  const seed = getSeedType(seedId);
  if (!seed) return null;
  const blueprint = new VoxelBlueprint(world);
  const context = { anchor, direction, normal: normal ?? [0, 1, 0], random };
  switch (seedId) {
    case 'plateau':
      growPlateauLandmass(blueprint, context);
      break;
    case 'crystal':
      growCrystalForest(blueprint, context);
      break;
    case 'bridge':
      buildBridgeFromSeed(blueprint, context);
      break;
    case 'tower':
      growTowerSpire(blueprint, context);
      break;
    case 'forest':
      growBioluminescentForest(blueprint, context);
      break;
    default:
      growPlateauLandmass(blueprint, context);
  }
  return {
    seedId,
    seed,
    name: seed.structureName,
    voxels: blueprint.toArray(),
  };
}
