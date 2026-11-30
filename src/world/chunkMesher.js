/**
 * BLOOMSTONE — chunkMesher
 * Turns voxel data into two vertex-colored meshes per chunk:
 * one lit by the world's twin suns, one self-glowing for prism bloom.
 * Baked face light + per-vertex ambient occlusion give the blocks their form.
 */

import { Color } from 'three';
import { BLOCK, getBlockDefinition } from './blockCatalog.js';

const FACES = [
  {
    dir: [-1, 0, 0],
    corners: [
      [0, 1, 0],
      [0, 0, 0],
      [0, 1, 1],
      [0, 0, 1],
    ],
  },
  {
    dir: [1, 0, 0],
    corners: [
      [1, 1, 1],
      [1, 0, 1],
      [1, 1, 0],
      [1, 0, 0],
    ],
  },
  {
    dir: [0, -1, 0],
    corners: [
      [1, 0, 1],
      [0, 0, 1],
      [1, 0, 0],
      [0, 0, 0],
    ],
  },
  {
    dir: [0, 1, 0],
    corners: [
      [0, 1, 1],
      [1, 1, 1],
      [0, 1, 0],
      [1, 1, 0],
    ],
  },
  {
    dir: [0, 0, -1],
    corners: [
      [1, 0, 0],
      [0, 0, 0],
      [1, 1, 0],
      [0, 1, 0],
    ],
  },
  {
    dir: [0, 0, 1],
    corners: [
      [0, 0, 1],
      [1, 0, 1],
      [0, 1, 1],
      [1, 1, 1],
    ],
  },
];

// Which two axes the four corners of each face vary along.
for (const face of FACES) {
  face.axes = [0, 1, 2].filter((axis) => face.corners.some((corner) => corner[axis] !== face.corners[0][axis]));
  face.faceLight = face.dir[1] === 1 ? 1.08 : face.dir[1] === -1 ? 0.55 : face.dir[2] !== 0 ? 0.82 : 0.92;
}

const AO_SHADE = [0.48, 0.66, 0.83, 1];
const GLOW_AO_SHADE = [0.7, 0.82, 0.92, 1];

const colorCache = new Map();
function blockColors(blockId) {
  if (colorCache.has(blockId)) return colorCache.get(blockId);
  const def = getBlockDefinition(blockId);
  const palette = {
    top: new Color(def.topColor ?? def.color),
    side: new Color(def.color),
    bottom: new Color(def.bottomColor ?? def.color),
    glow: Boolean(def.glow),
  };
  colorCache.set(blockId, palette);
  return palette;
}

/** Stable 0..1 pseudo-random value for subtle per-block surface variation. */
function h3(x, y, z) {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function faceColorFor(palette, dir) {
  if (dir[1] === 1) return palette.top;
  if (dir[1] === -1) return palette.bottom;
  return palette.side;
}

/**
 * @returns {{lit: object|null, glow: object|null, faceCount: number}}
 */
export function buildChunkGeometry(world, chunkX, chunkZ) {
  const size = world.chunkSize;
  const originX = chunkX * size;
  const originZ = chunkZ * size;
  const lit = createBufferBuilder();
  const glow = createBufferBuilder();
  let faceCount = 0;

  for (let lx = 0; lx < size; lx += 1) {
    for (let lz = 0; lz < size; lz += 1) {
      const x = originX + lx;
      const z = originZ + lz;
      for (let y = 0; y < world.height; y += 1) {
        const blockId = world.getBlock(x, y, z);
        if (blockId === BLOCK.AIR) continue;
        const palette = blockColors(blockId);
        const target = palette.glow ? glow : lit;

        for (const face of FACES) {
          const [dx, dy, dz] = face.dir;
          if (world.getBlock(x + dx, y + dy, z + dz) !== BLOCK.AIR) continue;

          const baseR = faceColorFor(palette, face.dir);
          const variation = 0.93 + h3(x, y, z) * 0.14;
          const hueDrift = h3(x + 91, y + 17, z + 43) * 0.06 - 0.03;
          const [ax0, ax1] = face.axes;
          const neighbor = [x + dx, y + dy, z + dz];

          const startVertex = target.positions.length / 3;
          for (const corner of face.corners) {
            const su = corner[ax0] === 1 ? 1 : -1;
            const sv = corner[ax1] === 1 ? 1 : -1;
            const n0 = [neighbor[0], neighbor[1], neighbor[2]];
            n0[ax0] += su;
            const n1 = [neighbor[0], neighbor[1], neighbor[2]];
            n1[ax1] += sv;
            const side0 = world.getBlock(n0[0], n0[1], n0[2]) !== BLOCK.AIR;
            const side1 = world.getBlock(n1[0], n1[1], n1[2]) !== BLOCK.AIR;
            const diagonal = [n0[0], n0[1], n0[2]];
            diagonal[ax1] += sv;
            const cornerSolid = world.getBlock(diagonal[0], diagonal[1], diagonal[2]) !== BLOCK.AIR;
            const both = side0 && side1;
            const occlusion = both ? 0 : 3 - (Number(side0) + Number(side1) + Number(cornerSolid));
            const aoShade = palette.glow ? GLOW_AO_SHADE[occlusion] : AO_SHADE[occlusion];

            let light = face.faceLight * aoShade * variation;
            if (palette.glow) {
              light = (0.64 + face.faceLight * 0.36) * aoShade * variation;
            }
            const glowBoost = palette.glow ? 1.04 : 1;
            target.positions.push(lx + corner[0], y + corner[1], lz + corner[2]);
            target.normals.push(dx, dy, dz);
            target.colors.push(
              Math.min(1.45, Math.max(0, baseR.r * light * glowBoost + hueDrift)),
              Math.min(1.45, Math.max(0, baseR.g * light * glowBoost)),
              Math.min(1.45, Math.max(0, baseR.b * light * glowBoost - hueDrift)),
            );
          }

          target.indices.push(
            startVertex,
            startVertex + 1,
            startVertex + 2,
            startVertex + 2,
            startVertex + 1,
            startVertex + 3,
          );
          faceCount += 1;
        }
      }
    }
  }

  return {
    lit: lit.indices.length ? finalizeBuilder(lit) : null,
    glow: glow.indices.length ? finalizeBuilder(glow) : null,
    faceCount,
  };
}

function createBufferBuilder() {
  return {
    positions: [],
    normals: [],
    colors: [],
    indices: [],
  };
}

function finalizeBuilder(builder) {
  return {
    positions: new Float32Array(builder.positions),
    normals: new Float32Array(builder.normals),
    colors: new Float32Array(builder.colors),
    indices: new Uint32Array(builder.indices),
  };
}
