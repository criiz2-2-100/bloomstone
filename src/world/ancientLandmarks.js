/**
 * BLOOMSTONE — ancientLandmarks
 * Scars of the old bloom: a towering crystal grove, a root bridge across the
 * rift, a broken gold spire and the floating islands that drift overhead.
 * These are geography, not decoration — they teach the player what seeds become.
 */

import { BLOCK } from './blockCatalog.js';

function placeIfAir(world, x, y, z, block) {
  if (x < 0 || z < 0 || y < 0 || x >= world.width || z >= world.depth || y >= world.height) return false;
  if (world.getBlock(x, y, z) !== BLOCK.AIR) return false;
  world.setBlock(x, y, z, block);
  return true;
}

function surfaceAsAirY(world, x, z) {
  const top = world.findHighestSolidY(x, z);
  return top < 0 ? 12 : top + 1;
}

/** A living monument of prismatic spires: the destination on the horizon. */
export function buildAncientBloomGrove(world, x, baseY, z, random) {
  const radius = 6;
  let tallest = baseY;
  for (let dx = -radius; dx <= radius; dx += 1) {
    for (let dz = -radius; dz <= radius; dz += 1) {
      const distance = Math.sqrt(dx * dx + dz * dz);
      if (distance > radius + random() * 1.1) continue;
      const wx = x + dx;
      const wz = z + dz;
      const y = baseY - 1 + (distance < 2.4 ? 1 : 0);
      if (placeIfAir(world, wx, y, wz, random() < 0.36 ? BLOCK.GLOWMOSS : BLOCK.MOSSBRIGHT)) {
        if (random() < 0.3) placeIfAir(world, wx, y - 1, wz, BLOCK.BLOOMSOIL);
      }
    }
  }

  // The heart spire — wide root, long reach, a crown of white bloom.
  const height = 18 + Math.floor(random() * 8);
  for (let level = 0; level < height; level += 1) {
    const t = level / height;
    const ringRadius = Math.max(0, 2.25 * (1 - t) + 0.35);
    const leanX = Math.round(Math.sin(t * 2.2) * 1.2);
    const leanZ = Math.round(Math.cos(t * 1.7 + 1) * 1.1);
    const steps = Math.max(4, Math.ceil(ringRadius * 7));
    for (let s = 0; s < steps; s += 1) {
      const angle = (s / steps) * Math.PI * 2;
      const rx = Math.round(Math.cos(angle) * ringRadius);
      const rz = Math.round(Math.sin(angle) * ringRadius);
      const type = level % 7 === 0 ? BLOCK.SOLARITE : level % 3 === 0 ? BLOCK.AMETHYST : BLOCK.PRISMITE;
      placeIfAir(world, x + rx + leanX, baseY + level, z + rz + leanZ, type);
    }
    if (level > 2 && level % 2 === 0) {
      placeIfAir(world, x + leanX, baseY + level, z + leanZ, level % 6 === 0 ? BLOCK.BLOOMSTONE : BLOCK.PRISMITE);
    }
    tallest = Math.max(tallest, baseY + level);
  }
  // Crown shards.
  for (let i = 0; i < 9; i += 1) {
    const angle = random() * Math.PI * 2;
    const length = 2 + Math.floor(random() * 4);
    const sx = x + Math.round(Math.cos(angle) * (1 + random() * 2));
    const sz = z + Math.round(Math.sin(angle) * (1 + random() * 2));
    for (let iy = 0; iy < length; iy += 1) {
      placeIfAir(world, sx + Math.round(iy * 0.18), tallest + iy, sz, iy === length - 1 ? BLOCK.BLOOMSTONE : BLOCK.PRISMITE);
    }
  }

  // Satellite spires.
  const satellites = 7 + Math.floor(random() * 4);
  for (let i = 0; i < satellites; i += 1) {
    const angle = (i / satellites) * Math.PI * 2 + random() * 0.5;
    const distance = 3 + random() * 3.4;
    const sx = x + Math.round(Math.cos(angle) * distance);
    const sz = z + Math.round(Math.sin(angle) * distance);
    const satelliteHeight = 4 + Math.floor(random() * 11);
    const palette = random() < 0.5 ? BLOCK.PRISMITE : BLOCK.AMETHYST;
    for (let level = 0; level < satelliteHeight; level += 1) {
      const offsetX = Math.round(Math.sin(level * 0.4 + i) * 0.7);
      const offsetZ = Math.round(Math.cos(level * 0.35 + i) * 0.7);
      placeIfAir(world, sx + offsetX, baseY + level, sz + offsetZ, level === satelliteHeight - 1 ? BLOCK.BLOOMSTONE : palette);
      if (level % 3 === 0) placeIfAir(world, sx + offsetX + 1, baseY + level, sz + offsetZ, palette);
    }
    tallest = Math.max(tallest, baseY + satelliteHeight);
  }

  // Orbiting shards — small floating crystals that make the silhouette read from afar.
  for (let i = 0; i < 14; i += 1) {
    const angle = random() * Math.PI * 2;
    const distance = 3 + random() * 4.5;
    const oy = baseY + 6 + Math.floor(random() * Math.max(3, height - 4));
    const ox = x + Math.round(Math.cos(angle) * distance);
    const oz = z + Math.round(Math.sin(angle) * distance);
    placeIfAir(world, ox, oy, oz, random() < 0.5 ? BLOCK.AMETHYST : BLOCK.PRISMITE);
    if (random() < 0.35) placeIfAir(world, ox, oy - 1, oz, BLOCK.RIFTVEIN);
  }

  // Seed nursery at the roots.
  for (let i = 0; i < 2; i += 1) {
    const podX = x + (random() < 0.5 ? -1 : 1) * (radius - 1);
    const podZ = z + (random() < 0.5 ? -1 : 1) * Math.floor(random() * 3);
    const podY = surfaceAsAirY(world, podX, podZ);
    placeIfAir(world, podX, podY, podZ, BLOCK.SEEDPOD);
    placeIfAir(world, podX, podY - 1, podZ, BLOCK.GLOWMOSS);
  }

  return { x, y: baseY, z, height: tallest - baseY, radius };
}

/** A natural arch of gilded roots, threaded with lantern crystals. */
export function buildAncientRiftBridge(world, x, zCenter, random) {
  const span = 12;
  let edgeTop = 0;
  for (const edgeZ of [zCenter - span, zCenter + span]) {
    for (let dx = -2; dx <= 2; dx += 1) {
      edgeTop = Math.max(edgeTop, surfaceAsAirY(world, x + dx, edgeZ));
    }
  }
  const deckY = Math.max(edgeTop + 1, 16);
  let placed = 0;
  for (let step = -span; step <= span; step += 1) {
    const arch = Math.round(Math.cos((step / span) * Math.PI * 0.5) * 2.4);
    const y = deckY + arch;
    for (let dx = -1; dx <= 1; dx += 1) {
      if (placeIfAir(world, x + dx, y, zCenter + step, random() < 0.2 ? BLOCK.GLOWMOSS : BLOCK.BLOOMSOIL)) {
        placed += 1;
      }
    }
    for (const side of [-1, 1]) {
      if (step % 3 === 0) {
        placeIfAir(world, x + side * 2, y + 1, zCenter + step, BLOCK.GILDBARK);
        placeIfAir(world, x + side * 2, y + 2, zCenter + step, step % 6 === 0 ? BLOCK.AMETHYST : BLOCK.PRISMITE);
      }
      if (step % 5 === 0) {
        placeIfAir(world, x + side * 2, y - 1, zCenter + step, BLOCK.AMETHYST);
        placeIfAir(world, x + side * 2, y - 2, zCenter + step, BLOCK.PRISMITE);
      }
    }
  }
  // Root supports reaching into the rift.
  for (const [endZ, endY] of [
    [zCenter - span, deckY],
    [zCenter + span, deckY],
  ]) {
    for (let drop = 1; drop <= 6; drop += 1) {
      placeIfAir(world, x - 2, endY - drop, endZ, BLOCK.GILDBARK);
      if (drop % 2 === 0) placeIfAir(world, x - 1, endY - drop, endZ, BLOCK.BLOOMSOIL);
    }
  }
  return { x, y: deckY, z: zCenter, placed };
}

/** The gilded remnant: a spiral tower broken open by the unraveling. */
export function raiseRuinedSpire(world, x, z, random) {
  const baseY = surfaceAsAirY(world, x, z) + 1;
  const height = 14 + Math.floor(random() * 6);
  const radius = 2.4;
  let placed = 0;
  for (let level = 0; level < height; level += 1) {
    const t = level / height;
    const ring = Math.max(0.7, radius * (1 - t * 0.7));
    const broken = t > 0.72 && random() < 0.55;
    if (broken) continue;
    const steps = Math.max(6, Math.ceil(ring * 8));
    for (let s = 0; s < steps; s += 1) {
      const angle = (s / steps) * Math.PI * 2 + level * 0.12;
      const bx = Math.round(Math.cos(angle) * ring);
      const bz = Math.round(Math.sin(angle) * ring);
      if (random() < 0.12) continue;
      const type = level % 5 === 0 ? BLOCK.SOLARITE : random() < 0.35 ? BLOCK.GILDBARK : BLOCK.AMETHYST;
      if (placeIfAir(world, x + bx, baseY + level, z + bz, type)) placed += 1;
    }
    if (level % 4 === 0) {
      placeIfAir(world, x, baseY + level + 1, z, BLOCK.SOLARITE);
    }
  }
  // A few fallen shards around the base.
  for (let i = 0; i < 12; i += 1) {
    const angle = random() * Math.PI * 2;
    const distance = 3 + random() * 4;
    const shardX = x + Math.round(Math.cos(angle) * distance);
    const shardZ = z + Math.round(Math.sin(angle) * distance);
    const shardY = surfaceAsAirY(world, shardX, shardZ);
    placeIfAir(world, shardX, shardY, shardZ, random() < 0.5 ? BLOCK.AMETHYST : BLOCK.SOLARITE);
  }
  return { x, y: baseY, z, height, placed };
}

/** Sky Blooms: high islands that recontextualize the scale of the world. */
export function raiseFloatingIslands(world, random, count = 6) {
  const islands = [];
  const center = world.center;
  for (let attempt = 0; attempt < count * 10 && islands.length < count; attempt += 1) {
    const angle = random() * Math.PI * 2;
    const distance = 18 + random() * 31;
    const x = Math.round(center.x + Math.cos(angle) * distance);
    const z = Math.round(center.z + Math.sin(angle) * distance);
    if (x < 10 || z < 10 || x > world.width - 10 || z > world.depth - 10) continue;
    const radius = 3 + Math.floor(random() * 4.2);
    const altitude = 34 + Math.floor(random() * 13);
    let blocked = false;
    for (let dx = -radius - 1; dx <= radius + 1 && !blocked; dx += 1) {
      for (let dz = -radius - 1; dz <= radius + 1; dz += 1) {
        if (world.getBlock(x + dx, altitude, z + dz) !== BLOCK.AIR) {
          blocked = true;
          break;
        }
      }
    }
    if (blocked) continue;

    const lobes = 2.2 + random() * 2.4;
    for (let dx = -radius; dx <= radius; dx += 1) {
      for (let dz = -radius; dz <= radius; dz += 1) {
        const wobble = 0.82 + Math.sin((dx + dz) * 0.9 + attempt) * 0.12;
        const edgeDistance = Math.sqrt(dx * dx + dz * dz);
        if (edgeDistance > radius * wobble) continue;
        const surface = altitude + Math.round(Math.sin(dx * 0.7) * 0.8 + Math.cos(dz * 0.8) * 0.7);
        const thickness = Math.max(1, Math.round(lobes * (1 - edgeDistance / (radius + 1)) + random() * 0.8));
        for (let depth = 0; depth <= thickness; depth += 1) {
          const block = depth === 0 ? (random() < 0.22 ? BLOCK.GLOWMOSS : BLOCK.MOSSBRIGHT) : depth === 1 ? BLOCK.BLOOMSOIL : BLOCK.VOIDROCK;
          placeIfAir(world, x + dx, surface - depth, z + dz, block);
        }
        world.setBiomeAt(x + dx, z + dz, 5);
      }
    }

    // Hanging crystal roots.
    const roots = 2 + Math.floor(random() * 4);
    for (let i = 0; i < roots; i += 1) {
      const angleChoice = random() * Math.PI * 2;
      const rootX = x + Math.round(Math.cos(angleChoice) * radius * 0.6);
      const rootZ = z + Math.round(Math.sin(angleChoice) * radius * 0.6);
      const bottom = altitude - 2;
      const length = 1 + Math.floor(random() * 4);
      for (let drop = 0; drop < length; drop += 1) {
        placeIfAir(world, rootX, bottom - drop, rootZ, random() < 0.5 ? BLOCK.AMETHYST : BLOCK.RIFTVEIN);
      }
    }

    // A miniature ecosystem on top.
    const topY = altitude + 1;
    if (radius >= 4) {
      const treeX = x + Math.floor(random() * 3) - 1;
      const treeZ = z + Math.floor(random() * 3) - 1;
      const trunk = 2 + Math.floor(random() * 3);
      for (let level = 0; level < trunk; level += 1) {
        placeIfAir(world, treeX, topY + level, treeZ, BLOCK.LUMENSTEM);
      }
      for (let dx = -1; dx <= 1; dx += 1) {
        for (let dz = -1; dz <= 1; dz += 1) {
          if (Math.abs(dx) + Math.abs(dz) > 1 && random() < 0.5) continue;
          placeIfAir(world, treeX + dx, topY + trunk, treeZ + dz, BLOCK.LUMENCAP);
        }
      }
    }
    if (random() < 0.8) {
      placeIfAir(world, x + 1, topY, z, BLOCK.SEEDPOD);
      placeIfAir(world, x, topY, z + 1, random() < 0.5 ? BLOCK.BLOOMSTONE : BLOCK.SOLARITE);
    }
    for (let i = 0; i < 3; i += 1) {
      placeIfAir(world, x + Math.floor(random() * radius * 2) - radius, topY, z + Math.floor(random() * radius * 2) - radius, BLOCK.PALEBLOOM);
    }
    islands.push({ x, y: altitude, z, radius });
  }
  return islands;
}

/** Glowing plant life to soften the open heart of the map. */
export function plantHeartGrove(world, random, center) {
  const spots = [];
  for (let i = 0; i < 18; i += 1) {
    const angle = random() * Math.PI * 2;
    const distance = 8 + random() * 16;
    if (distance < 11) continue;
    const x = Math.round(center.x + Math.cos(angle) * distance);
    const z = Math.round(center.z + Math.sin(angle) * distance);
    const baseY = surfaceAsAirY(world, x, z);
    if (world.getBlock(x, baseY - 1, z) === BLOCK.AIR) continue;
    const height = 3 + Math.floor(random() * 4);
    for (let level = 0; level < height; level += 1) {
      placeIfAir(world, x, baseY + level, z, BLOCK.LUMENSTEM);
    }
    placeIfAir(world, x, baseY + height, z, BLOCK.LUMENCAP);
    placeIfAir(world, x + 1, baseY + height - 1, z, BLOCK.LUMENCAP);
    placeIfAir(world, x - 1, baseY + height - 1, z, BLOCK.PALEBLOOM);
    spots.push({ x, y: baseY, z, height });
  }
  return spots;
}
