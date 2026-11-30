/**
 * BLOOMSTONE — growthAnimator
 * Growing is the core verb, so the animation is the core flourish:
 * a seed core ignites, voxels pop into place outward from the anchor,
 * sparks stream off the growing edge, and the finished mass is fused
 * into the terrain.
 */

import * as THREE from 'three';
import { getBlockDefinition } from '../world/blockCatalog.js';

const SEED_GROW_TIME = 3.2;
const BLOCK_GROW_TIME = 0.5;

function easeOutBack(t) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2;
}

export class GrowthAnimator {
  constructor({ scene, world, worldRenderer, particles, audio, isSpaceBlocked }) {
    this.scene = scene;
    this.world = world;
    this.worldRenderer = worldRenderer;
    this.particles = particles;
    this.audio = audio;
    this.isSpaceBlocked = isSpaceBlocked ?? (() => false);
    this.growths = [];
    this.boxGeometry = new THREE.BoxGeometry(1, 1, 1);
    this.scratchMatrix = new THREE.Matrix4();
    this.scratchPosition = new THREE.Vector3();
    this.scratchRotation = new THREE.Quaternion();
    this.scratchScale = new THREE.Vector3();
    this.scratchColor = new THREE.Color();
  }

  startGrowth({ seed, voxels, anchor, onComplete, playerPosition }) {
    if (!voxels?.length) return null;
    const totalDuration = 0.55 + (seed?.growSeconds ?? SEED_GROW_TIME) * 0.92;
    const glow = Boolean(seed?.color);
    const growth = {
      seed,
      voxels,
      anchor,
      onComplete,
      playerPosition,
      elapsed: 0,
      totalDuration,
      glow,
      group: new THREE.Group(),
      activeVoxels: [],
      dirtyMeshes: new Set(),
      core: null,
      sparkTimer: 0,
      finished: false,
    };

    const byGlow = { lit: [], glow: [] };
    let maxDistance = 0.001;
    for (const voxel of voxels) {
      const dx = voxel.x - anchor.x;
      const dy = (voxel.y - anchor.y) * 0.65;
      const dz = voxel.z - anchor.z;
      const distance = Math.sqrt(dx * dx + dy * dy + dz * dz);
      maxDistance = Math.max(maxDistance, distance);
      voxel.growthDistance = distance;
    }
    for (const voxel of voxels) {
      const def = getBlockDefinition(voxel.type);
      voxel.startDelay = 0.45 + (voxel.growthDistance / maxDistance) * (totalDuration - 0.95);
      voxel.sparkTime = voxel.startDelay + Math.random() * 0.15;
      byGlow[def.glow ? 'glow' : 'lit'].push(voxel);
    }

    const seedColor = new THREE.Color(seed?.color ?? '#6ff7e6');
    for (const [kind, list] of Object.entries(byGlow)) {
      if (!list.length) continue;
      const material = kind === 'glow'
        ? new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: true })
        : new THREE.MeshLambertMaterial({ color: 0xffffff });
      const mesh = new THREE.InstancedMesh(this.boxGeometry, material, list.length);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.name = `growing-${kind}`;
      mesh.frustumCulled = false;
      const zero = new THREE.Matrix4().makeScale(0.0001, 0.0001, 0.0001);
      const colors = new THREE.Color();
      for (let i = 0; i < list.length; i += 1) {
        const voxel = list[i];
        const def = getBlockDefinition(voxel.type);
        mesh.setMatrixAt(i, zero);
        colors.set(def.color);
        if (kind === 'glow') colors.multiplyScalar(1.06);
        mesh.setColorAt(i, colors);
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      growth.group.add(mesh);
      list.forEach((voxel, index) => growth.activeVoxels.push({ voxel, mesh, index, kind }));
    }

    // Seed core beacon. This stays emissive rather than lighting the world:
    // a close-range point light drowns the bloom pass and the player with it.
    const coreGeometry = new THREE.OctahedronGeometry(0.32, 0);
    const coreMaterial = new THREE.MeshBasicMaterial({ color: seedColor.clone().multiplyScalar(1.15) });
    const core = new THREE.Mesh(coreGeometry, coreMaterial);
    core.position.set(anchor.x + 0.5, anchor.y + 0.8, anchor.z + 0.5);
    growth.group.add(core);
    growth.core = core;

    this.scene.add(growth.group);
    this.growths.push(growth);
    this.audio?.playSeedPlant(seed);
    this.particles?.emitBurst({
      position: core.position,
      count: 24,
      color: seedColor,
      speed: 2.2,
      spread: 0.3,
      life: 1.1,
      size: 0.15,
      gravity: -2,
    });
    return growth;
  }

  update(dt) {
    for (const growth of [...this.growths]) {
      if (growth.finished) continue;
      growth.elapsed += dt;
      const seedColor = this.scratchColor.set(growth.seed?.color ?? '#6ff7e6');

      if (growth.core) {
        const pulse = 0.72 + Math.sin(growth.elapsed * 13) * 0.12;
        growth.core.scale.setScalar(1 + Math.sin(growth.elapsed * 6) * 0.18);
        growth.core.rotation.y += dt * 2.4;
        growth.core.rotation.x += dt * 0.9;
        growth.core.material.color.copy(seedColor).multiplyScalar(pulse * 1.15);
      }

      growth.sparkTimer -= dt;
      if (growth.sparkTimer <= 0) {
        growth.sparkTimer = 0.055;
        const active = growth.activeVoxels;
        if (active.length) {
          const candidate = active[Math.floor(Math.random() * active.length)];
          const local = Math.min(1, Math.max(0, (growth.elapsed - candidate.voxel.startDelay) / BLOCK_GROW_TIME));
          if (local > 0.05 && local < 0.95) {
            this.particles?.emitBurst({
              position: new THREE.Vector3(candidate.voxel.x + 0.5, candidate.voxel.y + 1.1, candidate.voxel.z + 0.5),
              count: 1 + Math.floor(Math.random() * 2),
              color: seedColor,
              speed: 0.6 + Math.random() * 1.1,
              spread: 0.2,
              life: 0.6 + Math.random() * 0.5,
              size: 0.09,
              gravity: 0.6,
            });
          }
        }
      }

      growth.dirtyMeshes.clear();
      for (const entry of growth.activeVoxels) {
        const voxel = entry.voxel;
        if (growth.elapsed < voxel.startDelay) continue;
        const local = Math.min(1, (growth.elapsed - voxel.startDelay) / BLOCK_GROW_TIME);
        const scale = Math.max(0.0001, easeOutBack(local));
        this.scratchPosition.set(voxel.x + 0.5, voxel.y + 0.5, voxel.z + 0.5);
        this.scratchRotation.identity();
        this.scratchScale.setScalar(scale);
        this.scratchMatrix.compose(this.scratchPosition, this.scratchRotation, this.scratchScale);
        entry.mesh.setMatrixAt(entry.index, this.scratchMatrix);
        growth.dirtyMeshes.add(entry.mesh);
      }
      for (const mesh of growth.dirtyMeshes) mesh.instanceMatrix.needsUpdate = true;

      if (growth.elapsed >= growth.totalDuration + BLOCK_GROW_TIME) {
        this.finishGrowth(growth);
      }
    }
  }

  finishGrowth(growth) {
    if (growth.finished) return;
    growth.finished = true;
    let placed = 0;
    const playerPos = growth.playerPosition?.();
    for (const voxel of growth.voxels) {
      if (this.world.getBlock(voxel.x, voxel.y, voxel.z) !== 0) continue;
      if (playerPos) {
        const px = playerPos.x;
        const py = playerPos.y;
        const pz = playerPos.z;
        if (
          voxel.x + 1 > px - 0.35 &&
          voxel.x < px + 0.35 &&
          voxel.z + 1 > pz - 0.35 &&
          voxel.z < pz + 0.35 &&
          voxel.y + 1 > py &&
          voxel.y < py + 1.8
        ) {
          continue;
        }
      }
      this.world.setBlock(voxel.x, voxel.y, voxel.z, voxel.type);
      placed += 1;
    }
    this.worldRenderer?.flushDirtyChunks(Number.POSITIVE_INFINITY);

    const finished = {
      seed: growth.seed,
      voxels: growth.voxels.length,
      placed,
      anchor: growth.anchor,
    };

    this.removeGrowthVisuals(growth);
    this.growths = this.growths.filter((entry) => entry !== growth);
    growth.onComplete?.(finished);
  }

  removeGrowthVisuals(growth) {
    for (const child of [...growth.group.children]) {
      growth.group.remove(child);
      if (child.geometry && child.geometry !== this.boxGeometry) child.geometry.dispose();
      if (child.material) {
        if (Array.isArray(child.material)) child.material.forEach((material) => material.dispose());
        else child.material.dispose();
      }
    }
    this.scene.remove(growth.group);
  }

  flushAll() {
    for (const growth of [...this.growths]) {
      growth.elapsed = growth.totalDuration + BLOCK_GROW_TIME + 1;
      this.finishGrowth(growth);
    }
    this.growths.length = 0;
  }

  dispose() {
    for (const growth of [...this.growths]) this.removeGrowthVisuals(growth);
    this.growths.length = 0;
    this.boxGeometry.dispose();
  }
}
