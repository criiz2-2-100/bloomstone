/**
 * BLOOMSTONE — worldDecaySystem
 * The antagonist. Stability bleeds, the rim falls into the void, and the
 * baseline decay accelerates with time. Growth is the only counter-pressure.
 *
 * Key functions:
 *   updateWorldStability(dt) — continuous pressure
 *   triggerTerrainDecay()    — carve the rim away in a ragged ring
 *   restoreStabilityFromGrowth()
 *   addBloomAura()
 */

import { BLOCK } from './blockCatalog.js';
import { clamp } from './noiseCraft.js';

export const STARTING_STABILITY = 68;
const STARTING_SAFE_RADIUS = 58;
const BASE_DECAY = 0.3;
const DECAY_RAMP = 0.0028;
const MAX_DECAY = 1.85;
const COLLAPSE_INTERVAL = 22;
const COLLAPSE_RADIUS_STEP = 2.4;

export class WorldDecaySystem {
  constructor({ world, onTerrainCollapse, onStabilityTick } = {}) {
    this.world = world;
    this.onTerrainCollapse = onTerrainCollapse;
    this.onStabilityTick = onStabilityTick;
    this.reset(world);
  }

  bindWorld(world) {
    this.world = world;
    this.reset(world);
  }

  reset(world = this.world) {
    this.world = world;
    this.stability = STARTING_STABILITY;
    this.elapsed = 0;
    this.safeRadius = STARTING_SAFE_RADIUS;
    this.collapseTimer = COLLAPSE_INTERVAL;
    this.collapseCount = 0;
    this.recentAuras = [];
    this.totalRestored = 0;
    this.totalLost = 0;
    this.lastCollapseAt = -99;
    this.collapseHistory = [];
  }

  get decayRate() {
    return Math.min(MAX_DECAY, BASE_DECAY + this.elapsed * DECAY_RAMP);
  }

  get auraRate() {
    let total = 0;
    for (const aura of this.recentAuras) {
      if (aura.expires > this.elapsed) total += aura.rate;
    }
    return Math.min(0.85, total);
  }

  get netRate() {
    return this.decayRate - this.auraRate;
  }

  get danger() {
    return clamp((46 - this.stability) / 46, 0, 1);
  }

  get secondsToCollapse() {
    return Math.max(0, this.collapseTimer);
  }

  addBloomAura(rate, seconds = 30) {
    this.recentAuras.push({ rate, expires: this.elapsed + seconds });
    if (this.recentAuras.length > 24) this.recentAuras.shift();
  }

  restoreStabilityFromGrowth(amount, at = null) {
    const before = this.stability;
    this.stability = clamp(this.stability + amount, 0, 100);
    this.totalRestored += this.stability - before;
    if (at) {
      this.addBloomAura(0.055, 34);
    }
    return this.stability - before;
  }

  updateWorldStability(dt) {
    this.elapsed += dt;
    this.recentAuras = this.recentAuras.filter((aura) => aura.expires > this.elapsed);
    const loss = this.netRate * dt;
    this.stability = clamp(this.stability - loss, 0, 100);
    if (loss > 0) this.totalLost += loss;

    this.collapseTimer -= dt;
    let collapsed = null;
    if (this.collapseTimer <= 0 && this.stability > 0) {
      this.collapseTimer = Math.max(12.5, COLLAPSE_INTERVAL - this.collapseCount * 0.85);
      collapsed = this.triggerTerrainDecay();
    }
    this.onStabilityTick?.(this);
    return { stability: this.stability, collapsed };
  }

  measureOuterSolidRadius() {
    let outer = 0;
    const center = this.world.center;
    for (let x = 0; x < this.world.width; x += 1) {
      for (let z = 0; z < this.world.depth; z += 1) {
        if (this.world.findHighestSolidY(x, z) <= 0) continue;
        const distance = Math.hypot(x - center.x, z - center.z);
        if (distance > outer) outer = distance;
      }
    }
    return outer;
  }

  triggerTerrainDecay() {
    if (!this.world) return null;
    this.collapseCount += 1;
    this.lastCollapseAt = this.elapsed;
    let previousRadius = this.safeRadius;
    let nextRadius = Math.max(20, this.safeRadius - COLLAPSE_RADIUS_STEP);

    // STARTING_SAFE_RADIUS can sit outside a seed's actual island. On the first
    // collapse, derive the cut from the real rim so the edge always visibly falls.
    if (this.collapseCount === 1) {
      const outerRim = this.measureOuterSolidRadius();
      if (outerRim > 24) {
        previousRadius = Math.max(previousRadius, outerRim + 0.01);
        nextRadius = Math.max(20, Math.min(nextRadius, outerRim - 2.8));
      }
    }

    this.safeRadius = nextRadius;
    const center = this.world.center;
    const debris = [];
    let removed = 0;
    let columnsCut = 0;

    for (let x = 0; x < this.world.width; x += 1) {
      for (let z = 0; z < this.world.depth; z += 1) {
        const dx = x - center.x;
        const dz = z - center.z;
        const distance = Math.hypot(dx, dz);
        const angle = Math.atan2(dz, dx);
        const raggedness = Math.sin(angle * 7 + this.collapseCount * 1.7) * 1.6 + Math.sin(angle * 13) * 0.9;
        if (distance <= this.safeRadius + raggedness) continue;
        if (distance > previousRadius + raggedness + 4) {
          // A previous collapse already cleared this column; skip the deep scan.
          continue;
        }
        let columnRemoved = 0;
        for (let y = 0; y < this.world.height; y += 1) {
          if (this.world.getBlock(x, y, z) !== BLOCK.AIR) {
            this.world.setBlock(x, y, z, BLOCK.AIR);
            removed += 1;
            columnRemoved += 1;
          }
        }
        if (columnRemoved > 0) {
          columnsCut += 1;
          const top = this.world.findHighestSolidY(x, z);
          if (debris.length < 48 && Math.random() < 0.16) {
            debris.push({ x: x + 0.5, y: Math.max(top + 1, 8), z: z + 0.5 });
          }
        }
      }
    }

    this.stability = clamp(this.stability - 1.6, 0, 100);
    this.collapseHistory.push({ at: this.elapsed, removed, radius: this.safeRadius });
    const event = {
      collapseNumber: this.collapseCount,
      removed,
      columnsCut,
      safeRadius: this.safeRadius,
      previousRadius,
      debris,
    };
    this.onTerrainCollapse?.(event);
    return event;
  }
}
