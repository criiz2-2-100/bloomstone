/**
 * BLOOMSTONE — voxelWorld
 * A finite, floating voxel shard. Sparse chunk storage, solid queries,
 * biome bookkeeping, and a change signal the renderer listens to.
 */

import { BLOCK, isSolidBlock } from './blockCatalog.js';

export const WORLD_WIDTH = 128;
export const WORLD_HEIGHT = 64;
export const WORLD_DEPTH = 128;
export const CHUNK_SIZE = 16;
export const CHUNKS_X = WORLD_WIDTH / CHUNK_SIZE;
export const CHUNKS_Z = WORLD_DEPTH / CHUNK_SIZE;

export class VoxelWorld {
  constructor({
    width = WORLD_WIDTH,
    height = WORLD_HEIGHT,
    depth = WORLD_DEPTH,
    chunkSize = CHUNK_SIZE,
  } = {}) {
    this.width = width;
    this.height = height;
    this.depth = depth;
    this.chunkSize = chunkSize;
    this.chunksX = Math.ceil(width / chunkSize);
    this.chunksZ = Math.ceil(depth / chunkSize);
    this.chunks = new Map();
    this.biomes = new Uint8Array(width * depth);
    this.center = { x: Math.floor(width / 2), z: Math.floor(depth / 2) };
    this.changeListeners = new Set();
  }

  chunkKey(cx, cz) {
    return `${cx},${cz}`;
  }

  getChunk(cx, cz, create = true) {
    if (cx < 0 || cz < 0 || cx >= this.chunksX || cz >= this.chunksZ) return null;
    const key = this.chunkKey(cx, cz);
    let chunk = this.chunks.get(key);
    if (!chunk && create) {
      chunk = new Uint8Array(this.chunkSize * this.chunkSize * this.height);
      this.chunks.set(key, chunk);
    }
    return chunk ?? null;
  }

  indexInChunk(lx, y, lz) {
    return lx + lz * this.chunkSize + y * this.chunkSize * this.chunkSize;
  }

  getBlock(x, y, z) {
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return BLOCK.AIR;
    if (x < 0 || y < 0 || z < 0 || x >= this.width || y >= this.height || z >= this.depth) {
      return BLOCK.AIR;
    }
    const cx = Math.floor(x / this.chunkSize);
    const cz = Math.floor(z / this.chunkSize);
    const chunk = this.getChunk(cx, cz, false);
    if (!chunk) return BLOCK.AIR;
    const lx = x - cx * this.chunkSize;
    const lz = z - cz * this.chunkSize;
    return chunk[this.indexInChunk(lx, y, lz)];
  }

  isSolid(x, y, z) {
    return isSolidBlock(this.getBlock(Math.floor(x), Math.floor(y), Math.floor(z)));
  }

  setBlock(x, y, z, blockId) {
    if (x < 0 || y < 0 || z < 0 || x >= this.width || y >= this.height || z >= this.depth) {
      return false;
    }
    const cx = Math.floor(x / this.chunkSize);
    const cz = Math.floor(z / this.chunkSize);
    const chunk = this.getChunk(cx, cz);
    const lx = x - cx * this.chunkSize;
    const lz = z - cz * this.chunkSize;
    const index = this.indexInChunk(lx, y, lz);
    const previous = chunk[index];
    if (previous === blockId) return false;
    chunk[index] = blockId;
    for (const listener of this.changeListeners) {
      listener(x, y, z, previous, blockId);
    }
    return true;
  }

  onBlockChanged(listener) {
    this.changeListeners.add(listener);
    return () => this.changeListeners.delete(listener);
  }

  findHighestSolidY(x, z, fromY = this.height - 1) {
    for (let y = Math.min(fromY, this.height - 1); y >= 0; y -= 1) {
      if (this.getBlock(x, y, z) !== BLOCK.AIR) return y;
    }
    return -1;
  }

  findLowestSolidY(x, z) {
    for (let y = 0; y < this.height; y += 1) {
      if (this.getBlock(x, y, z) !== BLOCK.AIR) return y;
    }
    return -1;
  }

  isColumnEmpty(x, z) {
    for (let y = 0; y < this.height; y += 1) {
      if (this.getBlock(x, y, z) !== BLOCK.AIR) return false;
    }
    return true;
  }

  setBiomeAt(x, z, biomeId) {
    if (x < 0 || z < 0 || x >= this.width || z >= this.depth) return;
    this.biomes[x + z * this.width] = biomeId;
  }

  getBiomeAt(x, z) {
    if (x < 0 || z < 0 || x >= this.width || z >= this.depth) return 0;
    return this.biomes[x + z * this.width];
  }

  forEachChunk(callback) {
    for (let cx = 0; cx < this.chunksX; cx += 1) {
      for (let cz = 0; cz < this.chunksZ; cz += 1) {
        callback(cx, cz);
      }
    }
  }

  countSolidBlocks() {
    let total = 0;
    for (const chunk of this.chunks.values()) {
      for (let i = 0; i < chunk.length; i += 1) {
        if (chunk[i] !== BLOCK.AIR) total += 1;
      }
    }
    return total;
  }
}
