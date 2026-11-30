/**
 * BLOOMSTONE — hudRenderer
 * Everything the player needs is visible at once: stability, collapse timer,
 * score, bloom chain, survival time, structures, active biome, the current
 * objective, and the five-seed belt. Plus the toasts that narrate the run.
 */

import { SEED_ORDER, SEED_TYPES, getSeedType, seedGlyphSvg } from '../seeds/seedCatalog.js';
import { formatDuration, formatMultiplier, formatNumber } from './uiFormat.js';

export class HudRenderer {
  constructor({ onSelectSeed, onPause } = {}) {
    this.onSelectSeed = onSelectSeed;
    this.onPause = onPause;
    this.hud = document.getElementById('hud');
    this.stabilityValue = document.getElementById('stability-value');
    this.stabilityRate = document.getElementById('stability-rate');
    this.stabilityFill = document.getElementById('stability-fill');
    this.stabilityCard = document.querySelector('.stability-card');
    this.collapseCountdown = document.getElementById('collapse-countdown');
    this.auraReadout = document.getElementById('aura-readout');
    this.scoreValue = document.getElementById('score-value');
    this.comboChip = document.getElementById('combo-chip');
    this.scorePops = document.getElementById('score-pops');
    this.timeValue = document.getElementById('time-value');
    this.structuresValue = document.getElementById('structures-value');
    this.objectiveText = document.getElementById('objective-text');
    this.objectiveFill = document.getElementById('objective-fill');
    this.objectiveLabel = document.getElementById('objective-progress-label');
    this.objectiveReward = document.getElementById('objective-reward');
    this.objectiveIndex = document.getElementById('objective-index');
    this.biomeName = document.getElementById('biome-name');
    this.biomeNote = document.getElementById('biome-note');
    this.biomeDot = document.getElementById('biome-dot');
    this.seedSlotsEl = document.getElementById('seed-slots');
    this.activeSeedName = document.getElementById('active-seed-name');
    this.activeSeedAction = document.getElementById('active-seed-action');
    this.seedbelt = document.querySelector('.seedbelt');
    this.targetTag = document.getElementById('target-tag');
    this.targetName = document.getElementById('target-name');
    this.targetHint = document.getElementById('target-hint');
    this.crosshair = document.getElementById('crosshair');
    this.mineRing = document.getElementById('mine-ring');
    this.toastStack = document.getElementById('toast-stack');
    this.dangerVignette = document.getElementById('danger-vignette');
    this.pauseButton = document.getElementById('pause-button');

    this.displayedScore = 0;
    this.cache = {};
    this.toasts = [];
    this.seedSlots = new Map();

    this.buildSeedBelt();
    this.pauseButton?.addEventListener('click', () => this.onPause?.());
  }

  buildSeedBelt() {
    if (!this.seedSlotsEl) return;
    this.seedSlotsEl.innerHTML = '';
    SEED_ORDER.forEach((seedId, index) => {
      const seed = getSeedType(seedId);
      const slot = document.createElement('button');
      slot.type = 'button';
      slot.className = 'seed-slot';
      slot.dataset.seedId = seedId;
      slot.style.setProperty('--seed-color', seed.color);
      slot.setAttribute('aria-label', `${seed.name}: select (key ${index + 1})`);
      slot.innerHTML = `
        <span class="seed-slot-key">${index + 1}</span>
        ${seedGlyphSvg(seedId)}
        <span class="seed-slot-count">0</span>
        <span class="seed-slot-name">${seed.name.replace(' Seed', '')}</span>
      `;
      slot.addEventListener('click', (event) => {
        event.stopPropagation();
        this.onSelectSeed?.(seedId);
      });
      this.seedSlotsEl.appendChild(slot);
      this.seedSlots.set(seedId, slot);
    });
  }

  reset() {
    this.cache = {};
    this.displayedScore = 0;
    // The score is tweened, so update(0, …) will not rewrite it when the target
    // is already zero. Reset the visible value explicitly for every new run.
    this.scoreValue.textContent = '0';
    this.toastStack.innerHTML = '';
    this.toasts = [];
    this.scorePops.innerHTML = '';
    this.seedSlots.forEach((slot) => {
      slot.classList.remove('is-active', 'is-empty');
      slot.querySelector('.seed-slot-count').textContent = '0';
    });
    this.update(0, {
      stability: 68,
      netRate: 0.3,
      auraRate: 0,
      collapseIn: 22,
      danger: 0,
      score: 0,
      chain: 0,
      multiplier: 1,
      elapsed: 0,
      structures: 0,
      objective: null,
      biome: null,
    });
    this.setMiningProgress(0);
    this.setTarget(null);
  }

  update(dt, state) {
    const stability = Math.round(state.stability);
    if (this.cache.stability !== stability) {
      this.cache.stability = stability;
      this.stabilityValue.textContent = String(stability);
      this.stabilityFill.style.width = `${Math.max(0, Math.min(100, stability))}%`;
      const danger = stability <= 35;
      const critical = stability <= 20;
      this.stabilityCard.classList.toggle('is-danger', danger);
      this.stabilityCard.classList.toggle('is-critical', critical);
      document.body.dataset.critical = critical ? 'true' : 'false';
    }

    // netRate is decay minus bloom aura: positive means stability is falling.
    const rate = state.netRate ?? 0;
    const gaining = rate < 0;
    const rateLabel = gaining ? `+${Math.abs(rate).toFixed(2)} /s` : `−${Math.abs(rate).toFixed(2)} /s`;
    if (this.cache.rateLabel !== rateLabel) {
      this.cache.rateLabel = rateLabel;
      this.stabilityRate.textContent = rateLabel;
      this.stabilityRate.classList.toggle('is-positive', gaining);
    }
    const auraLabel = `AURA +${(state.auraRate ?? 0).toFixed(2)}`;
    if (this.cache.auraLabel !== auraLabel) {
      this.cache.auraLabel = auraLabel;
      this.auraReadout.textContent = auraLabel;
      this.auraReadout.classList.toggle('is-active', (state.auraRate ?? 0) > 0.02);
    }
    const collapseLabel = `EDGE COLLAPSE IN ${Math.ceil(state.collapseIn ?? 0)}s`;
    if (this.cache.collapseLabel !== collapseLabel) {
      this.cache.collapseLabel = collapseLabel;
      this.collapseCountdown.textContent = collapseLabel;
    }

    const dangerAmount = Math.max(0, Math.min(1, state.danger ?? 0));
    if (this.cache.danger !== dangerAmount) {
      this.cache.danger = dangerAmount;
      this.hud.style.setProperty('--danger', (dangerAmount * 0.9).toFixed(3));
    }

    const score = Math.max(0, Math.round(state.score ?? 0));
    if (this.displayedScore !== score) {
      const difference = score - this.displayedScore;
      const step = Math.max(1, Math.ceil(Math.abs(difference) * Math.min(1, dt * 9)));
      this.displayedScore += Math.sign(difference) * step;
      if (Math.abs(score - this.displayedScore) < 2) this.displayedScore = score;
      this.scoreValue.textContent = formatNumber(this.displayedScore);
    }

    const chain = state.chain ?? 0;
    const multiplierText = `BLOOM CHAIN ${formatMultiplier(state.multiplier ?? 1)}`;
    if (this.cache.multiplierText !== multiplierText) {
      this.cache.multiplierText = multiplierText;
      this.comboChip.textContent = multiplierText;
      this.comboChip.classList.toggle('is-hot', chain >= 2);
    }

    const time = formatDuration(state.elapsed ?? 0);
    if (this.cache.time !== time) {
      this.cache.time = time;
      this.timeValue.textContent = time;
    }
    const structures = String(state.structures ?? 0);
    if (this.cache.structures !== structures) {
      this.cache.structures = structures;
      this.structuresValue.textContent = structures;
    }

    if (state.objective) this.renderObjective(state.objective);
    if (state.biome) this.renderBiome(state.biome);
  }

  renderObjective(objective) {
    const signature = `${objective.index}|${objective.label}|${objective.progress}|${objective.goal}|${objective.reward}`;
    if (this.cache.objectiveSignature === signature) return;
    this.cache.objectiveSignature = signature;
    this.objectiveText.textContent = objective.label;
    this.objectiveIndex.textContent = objective.index ?? '01';
    const goal = Math.max(1, objective.goal);
    const ratio = Math.max(0, Math.min(1, objective.progress / goal));
    this.objectiveFill.style.width = `${ratio * 100}%`;
    const progressLabel =
      objective.progressLabel ??
      `${Math.min(objective.progress, objective.goal)} / ${objective.goal}`;
    this.objectiveLabel.textContent = progressLabel;
    this.objectiveReward.textContent = objective.reward > 0 ? `+${formatNumber(objective.reward)} SCORE` : 'ENDURE';
  }

  renderBiome(biome) {
    if (this.cache.biomeKey === biome.key) return;
    this.cache.biomeKey = biome.key;
    this.biomeName.textContent = biome.name;
    this.biomeNote.textContent = biome.note;
    this.biomeDot.style.setProperty('--biome-tone', biome.tone);
    this.biomeDot.style.background = biome.tone;
    this.biomeDot.style.boxShadow = `0 0 9px ${biome.tone}`;
  }

  setSeedInventory(inventory, selectedSeedId) {
    const seed = getSeedType(selectedSeedId) ?? getSeedType('plateau');
    this.seedbelt?.style.setProperty('--seed-color', seed.color);
    for (const seedId of SEED_ORDER) {
      const count = inventory[seedId] ?? 0;
      const slot = this.seedSlots.get(seedId);
      if (!slot) continue;
      slot.classList.toggle('is-active', seedId === selectedSeedId);
      slot.classList.toggle('is-empty', count <= 0);
      const countEl = slot.querySelector('.seed-slot-count');
      countEl.textContent = String(count);
      countEl.classList.toggle('is-zero', count <= 0);
    }
    this.activeSeedName.textContent = seed.name.toUpperCase();
    this.activeSeedName.style.color = seed.color;
    const count = inventory[seed.id] ?? 0;
    this.activeSeedAction.textContent =
      count > 0
        ? `RIGHT CLICK · GROW ${seed.structureName.toUpperCase()}`
        : 'NO SEEDS · MINE A GLOWING SEEDPOD';
    this.activeSeedAction.style.color = count > 0 ? '' : '#b98592';
  }

  setTarget(target) {
    if (!target) {
      this.targetTag?.classList.remove('is-visible', 'is-plant');
      return;
    }
    this.targetTag.classList.add('is-visible');
    this.targetTag.classList.toggle('is-plant', Boolean(target.plant));
    this.targetTag.style.setProperty('--target-color', target.color ?? '#6ff7e6');
    this.targetName.textContent = target.name;
    this.targetHint.textContent = target.hint;
  }

  setMiningProgress(progress) {
    const clamped = Math.max(0, Math.min(1, progress));
    this.crosshair.style.setProperty('--mine', clamped.toFixed(3));
    this.crosshair.classList.toggle('is-mining', clamped > 0.02);
  }

  popScore(amount, tone = 'gold') {
    if (!amount || amount <= 0) return;
    const pop = document.createElement('span');
    pop.className = `score-pop${tone === 'cyan' ? ' is-cyan' : ''}`;
    pop.textContent = `+${formatNumber(amount)}`;
    pop.style.left = `${(Math.random() - 0.5) * 110}px`;
    pop.style.top = `${Math.random() * 6}px`;
    this.scorePops.appendChild(pop);
    window.setTimeout(() => pop.remove(), 1500);
  }

  notify({ title = 'THE BLOOM', body = '', color = '#6ff7e6', meta = '' }) {
    if (!this.toastStack) return;
    while (this.toasts.length >= 4) {
      const oldest = this.toasts.shift();
      oldest?.remove();
    }
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.style.setProperty('--toast-color', color);
    const titleRow = document.createElement('div');
    titleRow.className = 'toast-title';
    const titleText = document.createElement('span');
    titleText.textContent = title;
    const metaText = document.createElement('small');
    metaText.textContent = meta;
    titleRow.append(titleText, metaText);
    const bodyText = document.createElement('div');
    bodyText.className = 'toast-body';
    bodyText.textContent = body;
    toast.append(titleRow, bodyText);
    this.toastStack.appendChild(toast);
    this.toasts.push(toast);
    const removeTimer = window.setTimeout(() => {
      toast.classList.add('is-out');
      window.setTimeout(() => {
        toast.remove();
        this.toasts = this.toasts.filter((entry) => entry !== toast);
      }, 400);
    }, 4200);
    toast.addEventListener('click', () => {
      window.clearTimeout(removeTimer);
      toast.classList.add('is-out');
      window.setTimeout(() => toast.remove(), 400);
    });
  }

  flashVoid() {
    this.dangerVignette.animate(
      [
        { opacity: 1, filter: 'brightness(2)' },
        { opacity: 0.6, filter: 'brightness(1)' },
        { opacity: 0 },
      ],
      { duration: 650, easing: 'ease-out' },
    );
  }

  setVisible(visible) {
    this.hud?.classList.toggle('is-visible', visible);
  }
}
