/**
 * BLOOMSTONE — screenFlow
 * Title, Field Manual, pause, and the end-of-run report. Owns transitions but
 * not the game loop: every meaningful action is delegated through callbacks.
 */

import { SEED_ORDER, SEED_TYPES, seedGlyphSvg } from '../seeds/seedCatalog.js';
import { formatDuration, formatNumber, formatSeedNumber } from './uiFormat.js';

const PANEL_IDS = {
  title: 'screen-title',
  controls: 'screen-controls',
  pause: 'screen-pause',
  gameover: 'screen-gameover',
  playing: null,
  boot: null,
};

export class ScreenFlow {
  constructor(callbacks = {}) {
    this.callbacks = callbacks;
    this.panels = {
      title: document.getElementById('screen-title'),
      controls: document.getElementById('screen-controls'),
      pause: document.getElementById('screen-pause'),
      gameover: document.getElementById('screen-gameover'),
    };
    this.bootScreen = document.getElementById('boot-screen');
    this.fadeLayer = document.getElementById('fade-layer');
    this.lockHint = document.getElementById('lock-hint');
    this.titleSeed = document.getElementById('title-world-seed');
    this.controlsSeed = document.getElementById('controls-world-seed');
    this.finalSeed = document.getElementById('final-world-seed');
    this.soundToggle = document.getElementById('sound-toggle');
    this.currentScreen = 'boot';
    this.controlsReturn = 'title';
    this.lastPauseStats = null;

    this.buildTitleSeedPreview();
    this.buildManualSeedArsenal();
    this.bindButtons();
    this.hideAllPanels();
  }

  buildTitleSeedPreview() {
    const container = document.getElementById('title-seed-preview');
    if (!container) return;
    container.innerHTML = '';
    for (const seedId of SEED_ORDER) {
      const seed = SEED_TYPES[seedId];
      const chip = document.createElement('div');
      chip.className = 'seed-chip';
      chip.style.setProperty('--seed-color', seed.color);
      chip.dataset.label = `${seed.name} → ${seed.structureName}`;
      chip.setAttribute('aria-label', `${seed.name}: grows a ${seed.structureName}`);
      chip.innerHTML = seedGlyphSvg(seedId);
      container.appendChild(chip);
    }
  }

  buildManualSeedArsenal() {
    const container = document.getElementById('manual-seed-grid');
    if (!container) return;
    container.innerHTML = '';
    for (const seedId of SEED_ORDER) {
      const seed = SEED_TYPES[seedId];
      const card = document.createElement('article');
      card.className = 'manual-seed-card';
      card.style.setProperty('--seed-color', seed.color);
      card.innerHTML = `
        <div class="seed-card-top">
          <div class="seed-card-glyph">${seedGlyphSvg(seedId)}</div>
          <div>
            <div class="seed-rarity">${seed.rarity}</div>
            <div class="seed-card-name">${seed.name.toUpperCase()}</div>
          </div>
        </div>
        <div class="seed-structure">${seed.structureName}</div>
        <p class="seed-desc">${seed.description}</p>
        <div class="seed-meta">
          <span><b>+${seed.stability}</b> STABILITY</span>
          <span><b>${formatNumber(seed.baseScore)}</b> BASE</span>
          <span>${seed.growSeconds.toFixed(1)}s GROWTH</span>
        </div>
      `;
      container.appendChild(card);
    }
  }

  bindButtons() {
    const on = (id, handler) => {
      document.getElementById(id)?.addEventListener('click', handler);
    };
    on('start-button', () => this.callbacks.onStart?.());
    on('controls-button', () => this.showControls('title'));
    on('controls-back', () => this.returnFromControls());
    on('controls-begin', () => {
      if (this.controlsReturn === 'pause') this.returnFromControls();
      else this.callbacks.onStart?.();
    });
    on('resume-button', () => this.callbacks.onResume?.());
    on('pause-controls-button', () => this.showControls('pause'));
    on('pause-restart-button', () => this.callbacks.onRestart?.());
    on('quit-button', () => this.callbacks.onQuit?.());
    on('restart-button', () => this.callbacks.onRestart?.());
    on('gameover-title-button', () => this.callbacks.onQuit?.());
    on('sound-toggle', () => this.callbacks.onToggleSound?.());
    this.lockHint?.addEventListener('click', () => this.callbacks.onRequestLock?.());
  }

  hideAllPanels() {
    for (const panel of Object.values(this.panels)) {
      if (panel) panel.hidden = true;
    }
  }

  setScreenState(name) {
    this.currentScreen = name;
    document.body.dataset.screen = name;
    this.lockHint.hidden = true;
    const visiblePanelKey = name === 'paused' ? 'pause' : name;
    for (const [key, panel] of Object.entries(this.panels)) {
      if (!panel) continue;
      panel.hidden = key !== visiblePanelKey;
    }
    const panel = PANEL_IDS[visiblePanelKey] ? this.panels[visiblePanelKey] : null;
    if (panel) {
      panel.classList.remove('screen-enter');
      void panel.offsetWidth;
      panel.classList.add('screen-enter');
    }
  }

  showTitle(seedNumber) {
    this.hideAllPanels();
    this.setScreenState('title');
    if (seedNumber !== undefined) this.setWorldSeed(seedNumber);
    this.lockHint.hidden = true;
  }

  showControls(returnTo = 'title') {
    this.controlsReturn = returnTo;
    this.setScreenState('controls');
    const begin = document.getElementById('controls-begin');
    if (begin) begin.textContent = returnTo === 'pause' ? 'BACK TO PAUSE' : 'ENTER THE BLOOM';
    const backButton = document.getElementById('controls-back');
    if (backButton) backButton.textContent = returnTo === 'pause' ? '← BACK TO PAUSE' : '← BACK';
    document.querySelector('.manual')?.scrollTo({ top: 0 });
    this.callbacks.onControlsOpen?.(returnTo);
  }

  returnFromControls() {
    const returnTo = this.controlsReturn;
    if (returnTo === 'pause') {
      this.showPause(this.lastPauseStats);
    } else {
      this.showTitle();
    }
    this.callbacks.onControlsBack?.(returnTo);
  }

  enterPlaying() {
    this.setScreenState('playing');
    this.lockHint.hidden = true;
  }

  showPause(stats) {
    if (stats) this.lastPauseStats = stats;
    this.setScreenState('paused');
    const values = this.lastPauseStats ?? {};
    const put = (id, text) => {
      const el = document.getElementById(id);
      if (el) el.textContent = text;
    };
    put('pause-stability', `${Math.round(values.stability ?? 0)}%`);
    put('pause-score', formatNumber(values.score ?? 0));
    put('pause-time', formatDuration(values.elapsed ?? 0));
    put('pause-structures', String(values.structures ?? 0));
    window.setTimeout(() => document.getElementById('resume-button')?.focus({ preventScroll: true }), 80);
  }

  refreshPauseStats(stats) {
    this.lastPauseStats = stats;
  }

  showGameOver(summary) {
    this.setScreenState('gameover');
    const put = (id, text) => {
      const el = document.getElementById(id);
      if (el) el.textContent = text;
    };
    put('final-score', formatNumber(summary.score));
    put('final-time', formatDuration(summary.elapsed));
    put('final-structures', String(summary.structures));
    put('final-blocks', String(summary.blocksMined));
    put('final-seeds', String(summary.seedsFound));
    put('final-best', summary.bestStructure || '—');
    put('final-world-seed', formatSeedNumber(summary.seedNumber));
    put('gameover-copy', summary.rank?.blurb ?? 'The void has taken the last warm ground.');
    const badge = document.getElementById('rank-badge');
    if (badge) {
      badge.textContent = summary.rank?.name ?? 'SEEDLING';
      badge.style.setProperty('--rank-color', summary.rank?.tone ?? '#ffd36e');
    }
    window.setTimeout(() => document.getElementById('restart-button')?.focus({ preventScroll: true }), 100);
  }

  setWorldSeed(seedNumber) {
    const label = formatSeedNumber(seedNumber);
    if (this.titleSeed) this.titleSeed.textContent = label;
    if (this.controlsSeed) this.controlsSeed.textContent = `WORLD ${label}`;
    if (this.finalSeed) this.finalSeed.textContent = label;
  }

  setSoundMuted(muted) {
    if (this.soundToggle) this.soundToggle.textContent = muted ? 'SOUND OFF' : 'SOUND ON';
  }

  showLockHint(visible) {
    if (!this.lockHint) return;
    this.lockHint.hidden = !visible;
  }

  finishBoot() {
    this.bootScreen?.classList.add('is-hidden');
  }

  setBootStatus(text) {
    const el = document.getElementById('boot-status');
    if (el) el.textContent = text;
  }

  fadeOut(callback, duration = 380) {
    this.fadeLayer?.classList.add('is-active');
    window.setTimeout(() => {
      callback?.();
      window.setTimeout(() => this.fadeLayer?.classList.remove('is-active'), 60);
    }, duration);
  }

  fadeIn() {
    this.fadeLayer?.classList.remove('is-active');
  }
}
