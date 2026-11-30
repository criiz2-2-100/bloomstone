/**
 * BLOOMSTONE — gameSession
 * The living run: player physics, target pick, mining, seed planting, growth
 * callbacks, stability pressure, bloom chains, objectives, scoring and the
 * final run report. This is the heartbeat the render loop pumps.
 */

import * as THREE from 'three';
import { BIOMES, getBiome } from '../world/biomeAtlas.js';
import { BLOCK, getBlockDefinition } from '../world/blockCatalog.js';
import { WorldDecaySystem } from '../world/worldDecaySystem.js';
import { mulberry32 } from '../world/noiseCraft.js';
import { VoxelPlayerController } from '../player/voxelPlayerController.js';
import { GrowthAnimator } from '../seeds/growthAnimator.js';
import { generateSeedStructure } from '../seeds/growSeedStructure.js';
import {
  SEED_ORDER,
  SEED_TYPES,
  createStartingInventory,
  getSeedType,
} from '../seeds/seedCatalog.js';
import { bloomMultiplierForChain, calculateGrowthScore, rankForRun } from './scoreKeeper.js';
import { harvestBlockReward } from './miningRewards.js';
import { formatDuration, formatNumber } from '../ui/uiFormat.js';

const REACH = 6.4;
const MINE_SPEED = 1.75;
const BLOOM_CHAIN_WINDOW = 25;
const MIN_ROOT_DISTANCE = 3.0;

function hexColor(value) {
  return `#${(value >>> 0).toString(16).padStart(6, '0')}`;
}

export class GameSession {
  constructor({ camera, scene, particles, audio, hud, highlight, ambient, onRunEnded }) {
    this.camera = camera;
    this.scene = scene;
    this.particles = particles;
    this.audio = audio;
    this.hud = hud;
    this.highlight = highlight;
    this.ambient = ambient;
    this.onRunEnded = onRunEnded;

    this.world = null;
    this.terrain = null;
    this.worldRenderer = null;
    this.growthAnimator = null;

    this.player = new VoxelPlayerController(camera, null, {
      onFootstep: (blockId) => this.handleFootstep(blockId),
      onJump: () => this.audio?.playJump(),
      onLand: (impact) => {
        this.cameraShake = Math.max(this.cameraShake, Math.min(0.18, impact * 0.012));
      },
    });

    this.decay = new WorldDecaySystem({
      world: null,
      onTerrainCollapse: (event) => this.handleTerrainCollapse(event),
    });

    this.running = false;
    this.paused = false;
    this.resetRunState();

    this.objectives = [
      {
        id: 'harvest',
        label: 'Mine a glowing Seedpod and harvest its seeds.',
        goal: 1,
        reward: 150,
        progress: () => this.seedPodsMined,
      },
      {
        id: 'firstBloom',
        label: 'Plant a seed on the world and let it grow.',
        goal: 1,
        reward: 250,
        progress: () => this.structuresGrown,
      },
      {
        id: 'threeBlooms',
        label: 'Grow three seed-born structures.',
        goal: 3,
        reward: 350,
        progress: () => this.structuresGrown,
      },
      {
        id: 'twoMinutes',
        label: 'Survive two minutes in the unraveling world.',
        goal: 120,
        reward: 400,
        progress: () => this.elapsed,
        format: (progress) => `${formatDuration(Math.min(progress, 120))} / 02:00`,
      },
      {
        id: 'dangerBloom',
        label: 'Bloom while stability is under 35%.',
        goal: 1,
        reward: 500,
        progress: () => this.dangerBlooms,
      },
      {
        id: 'chainBloom',
        label: 'Reach a Bloom Chain of ×2.00.',
        goal: 5,
        reward: 600,
        progress: () => this.bestChain,
      },
      {
        id: 'fiveMinutes',
        label: 'Keep the shard alive for five minutes.',
        goal: 300,
        reward: 900,
        progress: () => this.elapsed,
        format: (progress) => `${formatDuration(Math.min(progress, 300))} / 05:00`,
      },
    ];
  }

  bindWorld({ world, terrain, renderer }) {
    this.world = world;
    this.terrain = terrain;
    this.worldRenderer = renderer;
    this.player.setWorld(world);
    this.decay.bindWorld(world);
    this.growthAnimator?.dispose();
    this.growthAnimator = new GrowthAnimator({
      scene: this.scene,
      world,
      worldRenderer: renderer,
      particles: this.particles,
      audio: this.audio,
    });
    this.highlight.hide();
    this.currentHit = null;
    this.currentPlantCell = null;
    this.lastBiomeKey = null;
  }

  resetRunState() {
    this.elapsed = 0;
    this.score = 0;
    this.blocksMined = 0;
    this.seedsFound = 0;
    this.seedPodsMined = 0;
    this.seedsPlanted = 0;
    this.structuresGrown = 0;
    this.dangerBlooms = 0;
    this.bloomChain = 0;
    this.bestChain = 0;
    this.lastGrowthAt = -999;
    this.bestStructure = null;
    this.inventory = createStartingInventory();
    this.selectedSeed = this.inventory.crystal > 0 ? 'crystal' : 'plateau';
    this.mineHeld = false;
    this.mineProgress = 0;
    this.mineKey = null;
    this.mineHitTimer = 0;
    this.plantCooldown = 0;
    this.currentHit = null;
    this.currentPlantCell = null;
    this.cameraShake = 0;
    this.ambientTimer = 0;
    this.objectiveIndex = 0;
    this.objectiveCooldown = 0;
    this.voidCooldown = 0;
    this.lastBiomeKey = null;
  }

  startRun() {
    if (!this.world || !this.terrain) return;
    this.running = true;
    this.paused = false;
    this.resetRunState();
    this.decay.reset(this.world);
    this.player.respawn(this.terrain.spawn);
    this.player.setEnabled(true);
    this.highlight.hide();
    this.highlight.showPlantAnchor(null);
    this.hud.reset();
    this.hud.setSeedInventory(this.inventory, this.selectedSeed);
    this.hud.update(0, this.buildHudState());
    this.hud.notify({
      title: 'THE BLOOM BEGINS',
      body: 'Mine the glowing seedpods. Plant what they give you. The rim is already falling.',
      color: '#6ff7e6',
      meta: 'SHARD ONLINE',
    });
    this.audio?.setMode('game');
  }

  pause() {
    if (!this.running) return;
    this.running = false;
    this.paused = true;
    this.mineHeld = false;
    this.mineProgress = 0;
    this.player.setEnabled(false);
    this.hud.setMiningProgress(0);
    this.highlight.hide();
    this.audio?.setMode('paused');
  }

  resume() {
    if (!this.paused) return;
    this.running = true;
    this.paused = false;
    this.player.setEnabled(true);
    this.audio?.setMode('game');
  }

  stopRun() {
    this.running = false;
    this.paused = false;
    this.player.setEnabled(false);
    this.highlight.hide();
    this.mineHeld = false;
    this.mineProgress = 0;
    this.growthAnimator?.dispose();
    this.growthAnimator = null;
  }

  getPauseStats() {
    return {
      stability: this.decay.stability,
      score: this.score,
      elapsed: this.elapsed,
      structures: this.structuresGrown,
    };
  }

  update(dt) {
    if (!this.running) return;
    const step = Math.min(dt, 0.05);
    this.elapsed += step;
    this.plantCooldown = Math.max(0, this.plantCooldown - step);
    this.objectiveCooldown = Math.max(0, this.objectiveCooldown - step);
    this.voidCooldown = Math.max(0, this.voidCooldown - step);

    this.player.update(step);
    this.growthAnimator?.update(step);

    if (this.bloomChain > 0 && this.elapsed - this.lastGrowthAt > BLOOM_CHAIN_WINDOW) {
      this.bloomChain = 0;
    }

    this.decay.updateWorldStability(step);
    this.updateInteraction(step);
    this.emitAmbientSpores(step);
    this.checkObjectives();
    this.applyCameraShake(step);
    this.hud.update(step, this.buildHudState());

    this.ambient.setDanger(this.decay.danger);
    this.audio?.setDanger(this.decay.danger);

    if (this.player.position.y < -8 && this.voidCooldown <= 0) {
      this.handleVoidFall();
    }
    if (this.decay.stability <= 0) {
      this.endRun();
    }
  }

  updateInteraction(step) {
    const hit = this.player.getTargetedVoxel(REACH);
    this.currentHit = hit;
    let plantCell = null;
    if (hit) {
      const anchor = {
        x: hit.x + hit.normal[0],
        y: hit.y + hit.normal[1],
        z: hit.z + hit.normal[2],
      };
      if (
        anchor.y >= 0 &&
        anchor.y < this.world.height &&
        anchor.x >= 0 &&
        anchor.z >= 0 &&
        anchor.x < this.world.width &&
        anchor.z < this.world.depth &&
        this.world.getBlock(anchor.x, anchor.y, anchor.z) === BLOCK.AIR
      ) {
        plantCell = anchor;
      }
    }
    this.currentPlantCell = plantCell;
    this.highlight.showTarget(hit);
    const seed = getSeedType(this.selectedSeed);
    const rootDistance = plantCell
      ? Math.hypot(plantCell.x + 0.5 - this.player.position.x, plantCell.z + 0.5 - this.player.position.z)
      : 0;
    const hasRootRoom = rootDistance >= MIN_ROOT_DISTANCE;
    const hasSeed = (this.inventory[this.selectedSeed] ?? 0) > 0;
    const canPlant = Boolean(plantCell && hasRootRoom && hasSeed);
    this.highlight.showPlantAnchor(canPlant ? plantCell : null, seed?.color ?? '#6ff7e6');
    this.hud.setTarget(this.buildTargetInfo(hit, canPlant, seed, plantCell, hasRootRoom, hasSeed));

    if (!this.mineHeld || !hit) {
      this.mineProgress = 0;
      this.hud.setMiningProgress(0);
      return;
    }

    const key = `${hit.x},${hit.y},${hit.z}`;
    if (this.mineKey !== key) {
      this.mineKey = key;
      this.mineProgress = 0;
    }
    const definition = getBlockDefinition(hit.blockId);
    const hardness = Math.max(0.25, definition.hardness ?? 0.8);
    this.mineProgress += (step * MINE_SPEED) / hardness;
    this.mineHitTimer -= step;
    if (this.mineHitTimer <= 0) {
      this.mineHitTimer = 0.15;
      const blockColor = definition.glow ? hexColor(definition.topColor ?? definition.color) : hexColor(definition.color);
      this.particles.emitMiningChips(
        new THREE.Vector3(hit.x + 0.5 + hit.normal[0] * 0.5, hit.y + 0.5 + hit.normal[1] * 0.5, hit.z + 0.5 + hit.normal[2] * 0.5),
        blockColor,
        new THREE.Vector3(hit.normal[0], hit.normal[1], hit.normal[2]),
      );
      this.audio?.playMineTick(hit.blockId);
      this.cameraShake = Math.max(this.cameraShake, 0.035);
    }
    if (this.mineProgress >= 1) {
      this.breakBlock(hit);
      this.mineProgress = 0;
      this.mineKey = null;
    }
    this.hud.setMiningProgress(this.mineProgress);
  }

  buildTargetInfo(hit, canPlant, seed, plantCell, hasRootRoom, hasSeed) {
    if (plantCell && !hasRootRoom && hasSeed) {
      return {
        plant: false,
        name: 'THE SEED NEEDS ROOM',
        hint: 'STEP BACK FROM THE TARGET',
        color: '#ffd36e',
      };
    }
    if (canPlant && seed) {
      return {
        plant: true,
        name: `PLANT ${seed.name.toUpperCase()}`,
        hint: `${seed.structureName.toUpperCase()} · +${seed.stability} STABILITY`,
        color: seed.color,
      };
    }
    if (!hit) return null;
    const definition = getBlockDefinition(hit.blockId);
    let hint = 'MINE VOXEL';
    if (hit.blockId === BLOCK.SEEDPOD) hint = 'MINE FOR SEEDS';
    else if (definition.glow) hint = 'PRISM SOURCE · MINE';
    return {
      plant: false,
      name: definition.name.toUpperCase(),
      hint,
      color: definition.glow ? hexColor(definition.topColor ?? definition.color) : '#a6c4c5',
    };
  }

  breakBlock(hit) {
    if (!this.running) return;
    const blockId = hit.blockId;
    if (blockId === BLOCK.AIR) return;
    const definition = getBlockDefinition(blockId);
    const biome = getBiome(this.world.getBiomeAt(hit.x, hit.z));
    const reward = harvestBlockReward({ blockId, biomeKey: biome.key, random: Math.random });
    this.world.setBlock(hit.x, hit.y, hit.z, BLOCK.AIR);
    this.blocksMined += 1;
    if (blockId === BLOCK.SEEDPOD) this.seedPodsMined += 1;

    const blockColor = definition.glow ? hexColor(definition.topColor ?? definition.color) : hexColor(definition.color);
    const center = new THREE.Vector3(hit.x + 0.5, hit.y + 0.9, hit.z + 0.5);
    this.particles.emitBlockBreak(center, blockColor);
    this.audio?.playBlockBreak(blockId, Boolean(definition.glow));
    this.cameraShake = Math.max(this.cameraShake, 0.09);

    this.score += reward.score;
    if (reward.stability > 0) {
      this.decay.restoreStabilityFromGrowth(reward.stability, hit);
      this.hud.notify({
        title: 'BLOOMSTONE PULSE',
        body: `The old heart answers: +${reward.stability.toFixed(1)} stability.`,
        color: '#d7fff8',
        meta: 'RELIC',
      });
    }

    if (reward.seeds.length > 0) {
      const counts = new Map();
      for (const seedId of reward.seeds) {
        this.inventory[seedId] = (this.inventory[seedId] ?? 0) + 1;
        this.seedsFound += 1;
        counts.set(seedId, (counts.get(seedId) ?? 0) + 1);
      }
      const firstSeed = getSeedType(reward.seeds[0]);
      const label = [...counts.entries()]
        .map(([seedId, count]) => `${SEED_TYPES[seedId].name} ×${count}`)
        .join(' · ');
      const rarityScore = reward.seedRarityScore;
      this.score += rarityScore;
      this.hud.notify({
        title: 'SEEDS HARVESTED',
        body: `${label} — plant with right click.`,
        color: firstSeed?.color ?? '#6ff7e6',
        meta: blockId === BLOCK.SEEDPOD ? 'SEEDPOD' : 'RARE FIND',
      });
      this.hud.popScore(rarityScore, 'cyan');
      this.particles.emitSeedPickup(center, firstSeed?.color ?? '#6ff7e6');
      this.audio?.playSeedCollected(firstSeed);

      if ((this.inventory[this.selectedSeed] ?? 0) <= 0) {
        const replacement = this.firstSeedInStock();
        if (replacement) this.selectSeed(replacement, false);
      }
      this.hud.setSeedInventory(this.inventory, this.selectedSeed);
    }

    if (blockId === BLOCK.SEEDPOD || blockId === BLOCK.BLOOMSTONE) {
      this.hud.popScore(reward.score, 'gold');
    }
    this.worldRenderer?.flushDirtyChunks(3);
  }

  beginMining() {
    if (!this.running) return;
    this.mineHeld = true;
    this.mineHitTimer = 0;
  }

  endMining() {
    this.mineHeld = false;
    this.mineProgress = 0;
    this.mineKey = null;
    this.hud.setMiningProgress(0);
  }

  plantSelectedSeed() {
    if (!this.running || this.plantCooldown > 0) return;
    const seed = getSeedType(this.selectedSeed);
    if (!seed) return;
    const available = this.inventory[seed.id] ?? 0;
    if (available <= 0) {
      this.audio?.playError();
      this.hud.notify({
        title: 'NO SEEDS IN HAND',
        body: `Find a seedpod in the ${seed.yieldBiomes.map((key) => key.toUpperCase()).join(' or ')} biome, or mine glowing crystal for a lucky drop.`,
        color: '#ffb3a0',
        meta: 'EMPTY POCKET',
      });
      return;
    }
    const hit = this.player.getTargetedVoxel(REACH);
    if (!hit) {
      this.hud.notify({
        title: 'AIM AT THE WORLD',
        body: 'Look at a surface within reach to plant a seed against it.',
        color: '#ffd36e',
        meta: 'NO TARGET',
      });
      return;
    }
    const anchor = {
      x: hit.x + hit.normal[0],
      y: hit.y + hit.normal[1],
      z: hit.z + hit.normal[2],
    };
    if (
      anchor.y < 1 ||
      anchor.y >= this.world.height ||
      anchor.x < 0 ||
      anchor.z < 0 ||
      anchor.x >= this.world.width ||
      anchor.z >= this.world.depth ||
      this.world.getBlock(anchor.x, anchor.y, anchor.z) !== BLOCK.AIR
    ) {
      this.audio?.playError();
      this.hud.notify({
        title: 'NO ROOM TO ROOT',
        body: 'That face has no open voxel beside it for the seed to take hold.',
        color: '#ffb3a0',
        meta: 'BLOCKED',
      });
      return;
    }

    const rootDistance = Math.hypot(
      anchor.x + 0.5 - this.player.position.x,
      anchor.z + 0.5 - this.player.position.z,
    );
    if (rootDistance < MIN_ROOT_DISTANCE) {
      this.audio?.playError();
      this.hud.notify({
        title: 'THE SEED NEEDS ROOM',
        body: 'Step back from the target. A structure roots around its seed and will grow into you.',
        color: '#ffd36e',
        meta: 'GIVE IT SPACE',
      });
      return;
    }

    const facing = this.player.getHorizontalForward();
    const direction =
      hit.normal[1] === 1 || hit.normal[1] === -1
        ? { x: facing.x, z: facing.z }
        : { x: hit.normal[0], z: hit.normal[2] };
    const random = mulberry32(
      (this.terrain.seedNumber + this.seedsPlanted * 7919 + Math.floor(this.elapsed * 97) + this.structuresGrown * 104729) >>> 0,
    );
    const blueprint = generateSeedStructure(seed.id, {
      world: this.world,
      anchor,
      direction,
      normal: hit.normal,
      random,
    });
    if (!blueprint || blueprint.voxels.length < 5) {
      this.audio?.playError();
      this.hud.notify({
        title: 'THE SEED RESISTS',
        body: 'There is not enough open space for this structure. Aim outward from an edge or into the air.',
        color: '#ffb3a0',
        meta: 'TRY ANOTHER FACE',
      });
      return;
    }

    this.inventory[seed.id] -= 1;
    this.seedsPlanted += 1;
    this.plantCooldown = 0.65;
    this.score += 25;
    this.hud.popScore(25, 'cyan');
    this.hud.setSeedInventory(this.inventory, this.selectedSeed);
    this.growthAnimator.startGrowth({
      seed,
      voxels: blueprint.voxels,
      anchor,
      onComplete: (result) => this.handleGrowthComplete(result, seed),
      playerPosition: () => this.player.position,
    });
    this.hud.notify({
      title: 'SEED PLANTED',
      body: `${seed.name} → ${seed.structureName}. It is growing now.`,
      color: seed.color,
      meta: 'ROOTED',
    });
    this.particles.emitSeedPickup(
      new THREE.Vector3(anchor.x + 0.5, anchor.y + 0.6, anchor.z + 0.5),
      seed.color,
    );
    this.audio?.playUiClick(seed.rootNote ?? 520);
  }

  handleGrowthComplete(result, seed) {
    if (!this.running) return;
    const stabilityBefore = this.decay.stability;
    const dangerBloom = stabilityBefore < 35;
    this.decay.restoreStabilityFromGrowth(seed.stability, result.anchor);
    this.decay.addBloomAura(0.06 + Math.min(0.04, result.placed / 2400), 32);
    this.structuresGrown += 1;
    if (dangerBloom) this.dangerBlooms += 1;
    if (!this.bestStructure || seed.baseScore > this.bestStructure.baseScore) {
      this.bestStructure = { name: seed.structureName, baseScore: seed.baseScore };
    }
    this.bloomChain = this.elapsed - this.lastGrowthAt <= BLOOM_CHAIN_WINDOW ? this.bloomChain + 1 : 1;
    this.lastGrowthAt = this.elapsed;
    this.bestChain = Math.max(this.bestChain, this.bloomChain);
    const multiplier = bloomMultiplierForChain(this.bloomChain);
    const breakdown = calculateGrowthScore({
      seed,
      blocksPlaced: result.placed,
      stabilityRestored: seed.stability,
      bloomChain: this.bloomChain,
      dangerBloom,
    });
    this.score += breakdown.total;

    const center = new THREE.Vector3(result.anchor.x + 0.5, result.anchor.y + 1, result.anchor.z + 0.5);
    this.particles.emitGrowthBurst(center, seed.color);
    this.ambient.addGrowthBeacon(center, seed.color, 1);
    this.audio?.playStructureComplete(seed);
    this.cameraShake = Math.max(this.cameraShake, 0.25);
    this.hud.popScore(breakdown.total, 'gold');
    this.hud.notify({
      title: `${seed.structureName.toUpperCase()} BLOOMED`,
      body: `+${seed.stability} stability · +${formatNumber(breakdown.total)} score${dangerBloom ? ' · DANGER BLOOM ×1.5' : ''}${this.bloomChain >= 2 ? ` · CHAIN ×${multiplier.toFixed(2)}` : ''}`,
      color: seed.color,
      meta: 'GROWTH COMPLETE',
    });
    this.hud.setSeedInventory(this.inventory, this.selectedSeed);
    this.checkObjectives();
  }

  selectSeed(seedId, playSound = true) {
    if (!SEED_TYPES[seedId]) return;
    this.selectedSeed = seedId;
    this.hud.setSeedInventory(this.inventory, this.selectedSeed);
    if (playSound) this.audio?.playUiClick(680);
  }

  selectSeedByIndex(index) {
    const seedId = SEED_ORDER[index];
    if (seedId) this.selectSeed(seedId);
  }

  cycleSeed(direction) {
    if (!SEED_ORDER.length) return;
    const index = SEED_ORDER.indexOf(this.selectedSeed);
    const next = (index + direction + SEED_ORDER.length) % SEED_ORDER.length;
    this.selectSeed(SEED_ORDER[next]);
  }

  firstSeedInStock() {
    return SEED_ORDER.find((seedId) => (this.inventory[seedId] ?? 0) > 0) ?? null;
  }

  handleTerrainCollapse(event) {
    if (!this.running) return;
    for (const point of event.debris.slice(0, 20)) {
      this.particles.emitDecayAsh(point, Math.random() < 0.5 ? '#ff6b86' : '#b18cff');
    }
    this.audio?.playTerrainCollapse();
    this.cameraShake = Math.max(this.cameraShake, 0.65);
    this.hud.notify({
      title: 'THE EDGE GIVES WAY',
      body: `${formatNumber(event.removed)} voxels fell into the void. The safe shelf is shrinking.`,
      color: '#ff6b86',
      meta: `COLLAPSE ${String(event.collapseNumber).padStart(2, '0')}`,
    });
    this.hud.flashVoid();
    this.worldRenderer?.flushDirtyChunks(8);
  }

  handleVoidFall() {
    this.voidCooldown = 2.2;
    this.decay.stability = Math.max(0, this.decay.stability - 9);
    this.player.respawn(this.terrain.spawn);
    this.player.setEnabled(true);
    this.mineHeld = false;
    this.mineProgress = 0;
    this.cameraShake = Math.max(this.cameraShake, 0.8);
    this.audio?.playVoidTouch();
    this.hud.flashVoid();
    this.hud.notify({
      title: 'THE VOID TOUCHED YOU',
      body: '−9 stability. The shard spat you back to the Heart Grove. The edge is no longer a place to stand.',
      color: '#ff6b86',
      meta: 'VOID FALL',
    });
  }

  handleFootstep(blockId) {
    if (!this.running) return;
    const definition = getBlockDefinition(blockId);
    this.audio?.playFootstep(Boolean(definition.glow));
    const color = definition.glow ? hexColor(definition.topColor ?? definition.color) : '#6f8f8a';
    this.particles.emitFootfall(
      new THREE.Vector3(this.player.position.x, this.player.position.y + 0.08, this.player.position.z),
      color,
    );
  }

  emitAmbientSpores(step) {
    this.ambientTimer -= step;
    if (this.ambientTimer > 0) return;
    this.ambientTimer = 0.075;
    const palette = ['#6ff7e6', '#b18cff', '#ffd36e', '#ff9fe9'];
    const angle = Math.random() * Math.PI * 2;
    const radius = 2 + Math.random() * 10;
    const position = new THREE.Vector3(
      this.player.position.x + Math.cos(angle) * radius,
      this.player.position.y + 0.4 + Math.random() * 4.5,
      this.player.position.z + Math.sin(angle) * radius,
    );
    this.particles.emitAmbientSpore(
      position,
      palette[Math.floor(Math.random() * palette.length)],
      0.08 + Math.random() * 0.1,
    );
  }

  applyCameraShake(step) {
    if (this.cameraShake <= 0.002) {
      this.cameraShake = 0;
      return;
    }
    const shake = this.cameraShake;
    this.camera.position.x += (Math.random() * 2 - 1) * shake;
    this.camera.position.y += (Math.random() * 2 - 1) * shake * 0.65;
    this.camera.rotation.z += (Math.random() * 2 - 1) * shake * 0.09;
    this.cameraShake *= Math.exp(-step * 6.5);
  }

  checkObjectives() {
    if (this.objectiveCooldown > 0 || this.objectiveIndex >= this.objectives.length) return;
    const objective = this.objectives[this.objectiveIndex];
    if (!objective) return;
    const progress = objective.progress();
    if (progress < objective.goal) return;
    this.objectiveCooldown = 0.5;
    this.score += objective.reward;
    this.objectiveIndex += 1;
    this.audio?.playObjectiveComplete();
    this.hud.popScore(objective.reward, 'cyan');
    this.hud.notify({
      title: 'NEXT BLOOM SECURED',
      body: `${objective.label} +${formatNumber(objective.reward)} score.`,
      color: '#ffd36e',
      meta: 'OBJECTIVE COMPLETE',
    });
  }

  getObjectiveForHud() {
    if (this.objectiveIndex >= this.objectives.length) {
      return {
        index: '∞',
        label: 'The shard still stands. Keep growing, keep moving.',
        progress: 1,
        goal: 1,
        reward: 0,
        progressLabel: 'ETERNAL',
      };
    }
    const objective = this.objectives[this.objectiveIndex];
    const progress = Math.max(0, objective.progress());
    const displayProgress = objective.format ? objective.format(progress) : `${Math.min(progress, objective.goal)} / ${objective.goal}`;
    return {
      index: String(this.objectiveIndex + 1).padStart(2, '0'),
      label: objective.label,
      progress: Math.min(progress, objective.goal),
      goal: objective.goal,
      reward: objective.reward,
      progressLabel: displayProgress,
    };
  }

  getCurrentBiome() {
    if (!this.world) return getBiome(BIOMES[0].id);
    if (this.player.position.y > 32) return getBiome(5);
    const biomeId = this.world.getBiomeAt(
      Math.floor(this.player.position.x),
      Math.floor(this.player.position.z),
    );
    return getBiome(biomeId);
  }

  buildHudState() {
    const biome = this.getCurrentBiome();
    if (this.lastBiomeKey !== biome.key) this.lastBiomeKey = biome.key;
    return {
      stability: this.decay.stability,
      netRate: this.decay.netRate,
      auraRate: this.decay.auraRate,
      collapseIn: this.decay.secondsToCollapse,
      danger: this.decay.danger,
      score: this.score,
      chain: this.bloomChain,
      multiplier: bloomMultiplierForChain(this.bloomChain || 1),
      elapsed: this.elapsed,
      structures: this.structuresGrown,
      objective: this.getObjectiveForHud(),
      biome,
    };
  }

  endRun() {
    if (!this.running) return;
    this.running = false;
    this.paused = false;
    this.player.setEnabled(false);
    this.highlight.hide();
    this.hud.setTarget(null);
    this.hud.setMiningProgress(0);
    this.audio?.setMode('gameover');
    this.audio?.playGameOver();
    const rank = rankForRun({
      score: this.score,
      seconds: this.elapsed,
      structures: this.structuresGrown,
    });
    this.onRunEnded?.({
      score: Math.round(this.score),
      elapsed: this.elapsed,
      structures: this.structuresGrown,
      blocksMined: this.blocksMined,
      seedsFound: this.seedsFound,
      seedsPlanted: this.seedsPlanted,
      bestStructure: this.bestStructure?.name ?? null,
      seedNumber: this.terrain?.seedNumber ?? 0,
      rank,
    });
  }
}
