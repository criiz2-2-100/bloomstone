/**
 * BLOOMSTONE — voxelChunkRenderer
 * Builds and refreshes the two-material voxel shell without ever touching
 * a texture. Chunks remember exactly which neighbors need remeshing.
 */

import * as THREE from 'three';
import { buildChunkGeometry } from '../world/chunkMesher.js';

export class VoxelChunkRenderer {
  constructor(scene, world) {
    this.scene = scene;
    this.world = world;
    this.group = new THREE.Group();
    this.group.name = 'BloomstoneWorld';
    scene.add(this.group);

    this.chunkMeshes = new Map();
    this.dirtyChunks = new Set();

    this.litMaterial = new THREE.MeshLambertMaterial({
      vertexColors: true,
      name: 'BLOOMSTONE_litVoxels',
    });
    this.glowMaterial = new THREE.MeshBasicMaterial({
      vertexColors: true,
      name: 'BLOOMSTONE_glowVoxels',
    });

    this.unsubscribe = world.onBlockChanged((x, _y, z) => this.markChunkDirtyForBlock(x, z));
    this.buildAllChunks();
  }

  buildAllChunks() {
    for (let cx = 0; cx < this.world.chunksX; cx += 1) {
      for (let cz = 0; cz < this.world.chunksZ; cz += 1) {
        this.rebuildChunk(cx, cz);
      }
    }
  }

  markChunkDirtyForBlock(x, z) {
    const size = this.world.chunkSize;
    const cx = Math.floor(x / size);
    const cz = Math.floor(z / size);
    this.dirtyChunks.add(`${cx},${cz}`);
    if (x % size === 0) this.dirtyChunks.add(`${cx - 1},${cz}`);
    if (x % size === size - 1) this.dirtyChunks.add(`${cx + 1},${cz}`);
    if (z % size === 0) this.dirtyChunks.add(`${cx},${cz - 1}`);
    if (z % size === size - 1) this.dirtyChunks.add(`${cx},${cz + 1}`);
  }

  rebuildChunk(cx, cz) {
    if (cx < 0 || cz < 0 || cx >= this.world.chunksX || cz >= this.world.chunksZ) return;
    const key = `${cx},${cz}`;
    const existing = this.chunkMeshes.get(key);
    if (existing) {
      for (const mesh of existing) {
        this.group.remove(mesh);
        mesh.geometry.dispose();
      }
      this.chunkMeshes.delete(key);
    }

    const { lit, glow } = buildChunkGeometry(this.world, cx, cz);
    const meshes = [];
    const offsetX = cx * this.world.chunkSize;
    const offsetZ = cz * this.world.chunkSize;

    if (lit) {
      const mesh = this.createChunkMesh(lit, this.litMaterial, `${key}:lit`);
      mesh.position.set(offsetX, 0, offsetZ);
      meshes.push(mesh);
    }
    if (glow) {
      const mesh = this.createChunkMesh(glow, this.glowMaterial, `${key}:glow`);
      mesh.position.set(offsetX, 0, offsetZ);
      meshes.push(mesh);
    }
    if (meshes.length) this.chunkMeshes.set(key, meshes);
  }

  createChunkMesh(buffer, material, name) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(buffer.positions, 3));
    geometry.setAttribute('normal', new THREE.BufferAttribute(buffer.normals, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(buffer.colors, 3));
    geometry.setIndex(new THREE.BufferAttribute(buffer.indices, 1));
    geometry.computeBoundingSphere();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    this.group.add(mesh);
    return mesh;
  }

  /** Remesh at most `budget` chunks this frame. Pass Infinity after big growths. */
  flushDirtyChunks(budget = 3) {
    const iterator = this.dirtyChunks.values();
    let processed = 0;
    while (processed < budget) {
      const next = iterator.next();
      if (next.done) break;
      const key = next.value;
      this.dirtyChunks.delete(key);
      const [cx, cz] = key.split(',').map(Number);
      this.rebuildChunk(cx, cz);
      processed += 1;
    }
    return this.dirtyChunks.size;
  }

  get chunkCount() {
    return this.chunkMeshes.size;
  }

  dispose() {
    this.unsubscribe?.();
    for (const meshes of this.chunkMeshes.values()) {
      for (const mesh of meshes) {
        this.group.remove(mesh);
        mesh.geometry.dispose();
      }
    }
    this.chunkMeshes.clear();
    this.litMaterial.dispose();
    this.glowMaterial.dispose();
    this.scene.remove(this.group);
  }
}
