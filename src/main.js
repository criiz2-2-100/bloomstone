/**
 * BLOOMSTONE — main
 * Boots the shard, stages the title camera, and routes intent between
 * pointer lock, screens, audio and the living GameSession.
 */

import * as THREE from 'three';
import { createSceneStudio } from './render/sceneStudio.js';
import { VoxelWorld } from './world/voxelWorld.js';
import { generateBloomTerrain } from './world/bloomTerrainGenerator.js';
import { VoxelChunkRenderer } from './render/voxelChunkRenderer.js';
import { ParticleField } from './fx/particleSystem.js';
import { AmbientWorldEffects } from './render/ambientWorldEffects.js';
import { VoxelTargetHighlight } from './render/voxelTargetHighlight.js';
import { ProceduralAudio } from './fx/proceduralAudio.js';
import { HudRenderer } from './ui/hudRenderer.js';
import { ScreenFlow } from './ui/screenFlow.js';
import { GameSession } from './game/gameSession.js';
import { seedToNumber } from './world/noiseCraft.js';
import { formatSeedNumber } from './ui/uiFormat.js';

const canvas = document.getElementById('world-canvas');
const studio = createSceneStudio(canvas);
const particles = new ParticleField(studio.scene);
const highlight = new VoxelTargetHighlight(studio.scene);
const audio = new ProceduralAudio();

let ambient = null;
let session = null;
let runtime = null;
let gameState = 'boot';
let controlsReturn = 'title';
let titleTime = 0;
let titleMoteTimer = 0;
let pointerWasLocked = false;
let loopStarted = false;
let lastFrameTime = performance.now();

const forceTouchControls = new URLSearchParams(window.location.search).get('touch') === '1';
const isTouchDevice =
  forceTouchControls ||
  window.matchMedia('(pointer: coarse)').matches ||
  (!window.matchMedia('(any-pointer: fine)').matches && navigator.maxTouchPoints > 0);
if (isTouchDevice) document.body.classList.add('touch-device');

let joystickEl = null;
let joystickKnobEl = null;
let joystickPointerId = null;
let joystickCenter = { x: 0, y: 0 };
let lookPointerId = null;
let lookLastX = 0;
let lookLastY = 0;
let touchMining = false;
const JOY_RADIUS = 44;

const hud = new HudRenderer({
  onSelectSeed: (seedId) => session?.selectSeed(seedId),
  onPause: () => pauseGame(),
});

const screens = new ScreenFlow({
  onStart: () => startGame(),
  onRestart: () => restartGame(),
  onResume: () => resumeGame(),
  onQuit: () => quitToTitle(),
  onToggleSound: () => toggleSound(),
  onRequestLock: () => requestPointerLock(),
  onControlsOpen: (returnTo) => {
    controlsReturn = returnTo;
    gameState = 'controls';
  },
  onControlsBack: (returnTo) => {
    controlsReturn = returnTo;
    gameState = returnTo === 'pause' ? 'paused' : 'title';
  },
});

function randomSeedNumber() {
  return seedToNumber(`${Date.now()}-${Math.random()}-${Math.random()}`);
}

function createRuntime(seedNumber) {
  if (runtime?.renderer) runtime.renderer.dispose();
  session?.growthAnimator?.dispose();
  if (session) session.growthAnimator = null;
  const world = new VoxelWorld();
  const terrain = generateBloomTerrain(world, seedNumber);
  const renderer = new VoxelChunkRenderer(studio.scene, world);
  runtime = { world, terrain, renderer };
  ambient?.bindWorld(world);
  ambient?.setHeartLight(terrain.grove, '#ffd36e');
  screens.setWorldSeed(terrain.seedNumber);
  return runtime;
}

function setupTitleCamera(resetTime = false) {
  if (resetTime) titleTime = 0;
  studio.camera.fov = 54;
  studio.camera.updateProjectionMatrix();
  updateTitleCamera(0);
}

function updateTitleCamera(dt) {
  titleTime += dt;
  const orbit = 3.92 + titleTime * 0.006 + Math.sin(titleTime * 0.055) * 0.045;
  const radius = 91 + Math.sin(titleTime * 0.1) * 3.2;
  const cameraX = 64 + Math.cos(orbit) * radius;
  const cameraZ = 64 + Math.sin(orbit) * radius;
  const cameraY = 48 + Math.sin(titleTime * 0.14) * 2.6;
  studio.camera.position.set(cameraX, cameraY, cameraZ);
  studio.camera.lookAt(61, 21, 63);
}

function emitTitleMotes(dt) {
  titleMoteTimer -= dt;
  if (titleMoteTimer > 0) return;
  titleMoteTimer = 0.055;
  const angle = Math.random() * Math.PI * 2;
  const radius = 6 + Math.sqrt(Math.random()) * 43;
  const palette = ['#6ff7e6', '#b18cff', '#ffd36e', '#ff9fe9'];
  particles.emitAmbientSpore(
    new THREE.Vector3(
      64 + Math.cos(angle) * radius,
      9 + Math.random() * 34,
      64 + Math.sin(angle) * radius,
    ),
    palette[Math.floor(Math.random() * palette.length)],
    0.1 + Math.random() * 0.22,
  );
}

function startRenderLoop() {
  if (loopStarted) return;
  loopStarted = true;
  lastFrameTime = performance.now();
  requestAnimationFrame(renderLoop);
}

function renderLoop(now) {
  const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameTime) / 1000));
  lastFrameTime = now;
  studio.update(dt);

  if (gameState === 'playing' && session) {
    session.update(dt);
    studio.setAtmosphere(session.decay.danger);
    runtime?.renderer.flushDirtyChunks(2);
  } else if (
    gameState === 'title' ||
    (gameState === 'controls' && controlsReturn === 'title')
  ) {
    updateTitleCamera(dt);
    emitTitleMotes(dt);
    studio.setAtmosphere(0);
  }

  ambient?.update(dt);
  particles.update(dt, now / 1000);
  audio.update(dt);
  studio.render();
  requestAnimationFrame(renderLoop);
}

function startGame() {
  if (!runtime || !session) return;
  if (gameState !== 'title' && gameState !== 'controls') return;
  if (gameState === 'controls' && controlsReturn === 'pause') return;
  audio.unlock();
  audio.setMode('game');
  document.activeElement?.blur?.();
  session.startRun();
  studio.setAtmosphere(0);
  gameState = 'playing';
  screens.enterPlaying();
  screens.showLockHint(false);
  studio.camera.fov = 72;
  studio.camera.updateProjectionMatrix();
  requestPointerLock();
  window.setTimeout(syncLockHint, 650);
}

function pauseGame() {
  if (gameState !== 'playing' || !session) return;
  resetTouchInput();
  gameState = 'paused';
  session.pause();
  screens.showPause(session.getPauseStats());
  screens.showLockHint(false);
  audio.setMode('paused');
  if (document.pointerLockElement === canvas) document.exitPointerLock();
  pointerWasLocked = false;
}

function resumeGame() {
  if (gameState !== 'paused' || !session) return;
  audio.unlock();
  audio.setMode('game');
  gameState = 'playing';
  session.resume();
  screens.enterPlaying();
  screens.showLockHint(false);
  document.activeElement?.blur?.();
  requestPointerLock();
  window.setTimeout(syncLockHint, 650);
}

function restartGame() {
  if (!session || gameState === 'transition') return;
  audio.unlock();
  audio.setMode('game');
  if (document.pointerLockElement !== canvas) requestPointerLock();
  session.stopRun();
  gameState = 'transition';
  screens.showLockHint(false);
  screens.fadeLayer?.classList.add('is-active');
  window.setTimeout(() => {
    try {
      const freshRuntime = createRuntime(randomSeedNumber());
      ambient?.bindWorld(freshRuntime.world);
      session.bindWorld(freshRuntime);
      gameState = 'playing';
      screens.enterPlaying();
      studio.camera.fov = 72;
      studio.camera.updateProjectionMatrix();
      session.startRun();
      studio.setAtmosphere(0);
      audio.setMode('game');
      document.activeElement?.blur?.();
      screens.fadeIn();
      requestPointerLock();
      window.setTimeout(syncLockHint, 650);
    } catch (error) {
      console.error(error);
      gameState = 'title';
      screens.showTitle(runtime?.terrain.seedNumber);
      screens.fadeIn();
    }
  }, 130);
}

function quitToTitle() {
  if (!session || gameState === 'transition') return;
  session.stopRun();
  gameState = 'transition';
  screens.showLockHint(false);
  if (document.pointerLockElement === canvas) document.exitPointerLock();
  pointerWasLocked = false;
  screens.fadeLayer?.classList.add('is-active');
  window.setTimeout(() => {
    try {
      const freshRuntime = createRuntime(randomSeedNumber());
      ambient?.bindWorld(freshRuntime.world);
      session.bindWorld(freshRuntime);
      setupTitleCamera(true);
      screens.showTitle(freshRuntime.terrain.seedNumber);
      studio.setAtmosphere(0);
      gameState = 'title';
      audio.setMode('title');
      screens.fadeIn();
    } catch (error) {
      console.error(error);
      gameState = 'title';
      screens.showTitle(runtime?.terrain.seedNumber);
      screens.fadeIn();
    }
  }, 130);
}

function handleRunEnded(summary) {
  resetTouchInput();
  gameState = 'gameover';
  screens.showLockHint(false);
  screens.showGameOver(summary);
  if (document.pointerLockElement === canvas) document.exitPointerLock();
  pointerWasLocked = false;
}

function toggleSound() {
  audio.unlock();
  const muted = audio.toggleMuted();
  screens.setSoundMuted(muted);
  if (gameState === 'playing') {
    hud.notify({
      title: muted ? 'SOUND MUTED' : 'SOUND RETURNED',
      body: muted ? 'Press M any time to bring the bloom back.' : 'The void hums again.',
      color: '#b18cff',
      meta: 'AUDIO',
    });
  }
}

function resetTouchInput() {
  joystickPointerId = null;
  lookPointerId = null;
  joystickEl?.classList.remove('is-active');
  if (joystickKnobEl) joystickKnobEl.style.transform = 'translate(0px, 0px)';
  if (touchMining) {
    touchMining = false;
    document.getElementById('touch-mine')?.classList.remove('is-active');
    session?.endMining();
  }
  session?.player?.setTouchMove?.(0, 0);
}

function requestPointerLock() {
  if (isTouchDevice) {
    screens.showLockHint(false);
    return;
  }
  if (!canvas.requestPointerLock) return;
  if (document.pointerLockElement === canvas) return;
  try {
    const result = canvas.requestPointerLock({ unadjustedMovement: false });
    if (result && typeof result.catch === 'function') {
      result.catch(() => {
        if (gameState === 'playing') screens.showLockHint(true);
      });
    }
  } catch {
    if (gameState === 'playing') screens.showLockHint(true);
  }
}

function syncLockHint() {
  if (isTouchDevice) {
    screens.showLockHint(false);
    return;
  }
  screens.showLockHint(gameState === 'playing' && document.pointerLockElement !== canvas);
}

function handleKeyDown(event) {
  if (event.code === 'KeyM') {
    event.preventDefault();
    toggleSound();
    return;
  }
  if (gameState === 'playing') {
    if (event.code === 'Escape') {
      event.preventDefault();
      pauseGame();
    } else if (/^Digit[1-5]$/.test(event.code)) {
      session?.selectSeedByIndex(Number(event.code.slice(-1)) - 1);
    }
    return;
  }
  if (gameState === 'title') {
    if (event.code === 'Enter' || event.code === 'NumpadEnter') {
      event.preventDefault();
      startGame();
    }
    return;
  }
  if (gameState === 'paused') {
    if (event.code === 'Escape') {
      event.preventDefault();
      resumeGame();
    }
    return;
  }
  if (gameState === 'controls') {
    if (event.code === 'Escape') {
      event.preventDefault();
      screens.returnFromControls();
    }
    return;
  }
  if (gameState === 'gameover') {
    if (event.code === 'KeyR') {
      event.preventDefault();
      restartGame();
    }
  }
}

function handleMouseDown(event) {
  if (isTouchDevice) return;
  if (gameState !== 'playing' || !session) return;
  if (event.target instanceof Element && event.target.closest('button, a, input, .lock-hint')) return;
  if (document.pointerLockElement !== canvas) {
    requestPointerLock();
    return;
  }
  if (event.button === 0) {
    event.preventDefault();
    session.beginMining();
  } else if (event.button === 2) {
    event.preventDefault();
    session.plantSelectedSeed();
  }
}

function handleMouseUp(event) {
  if (event.button === 0) session?.endMining();
}

function bindTouchControls() {
  if (!isTouchDevice) return;
  joystickEl = document.getElementById('touch-joystick');
  joystickKnobEl = document.getElementById('touch-joystick-knob');
  const mineButton = document.getElementById('touch-mine');
  const plantButton = document.getElementById('touch-plant');
  const jumpButton = document.getElementById('touch-jump');
  const pauseButton = document.getElementById('touch-pause');

  const moveJoystick = (event) => {
    if (!joystickEl) return;
    const dx = event.clientX - joystickCenter.x;
    const dy = event.clientY - joystickCenter.y;
    const distance = Math.hypot(dx, dy);
    const scale = distance > JOY_RADIUS ? JOY_RADIUS / distance : 1;
    const x = dx * scale;
    const y = dy * scale;
    if (joystickKnobEl) joystickKnobEl.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    session?.player?.setTouchMove(x / JOY_RADIUS, -y / JOY_RADIUS);
  };

  joystickEl?.addEventListener('pointerdown', (event) => {
    if ((event.pointerType === 'mouse' && !forceTouchControls) || gameState !== 'playing') return;
    event.preventDefault();
    event.stopPropagation();
    audio.unlock();
    joystickPointerId = event.pointerId;
    try {
      joystickEl.setPointerCapture(event.pointerId);
    } catch {
      // Ignore capture failures; movement still works while the pointer stays on the pad.
    }
    const rect = joystickEl.getBoundingClientRect();
    joystickCenter = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    joystickEl.classList.add('is-active');
    moveJoystick(event);
  });

  joystickEl?.addEventListener('pointermove', (event) => {
    if (event.pointerId !== joystickPointerId) return;
    event.preventDefault();
    moveJoystick(event);
  });

  const endJoystick = (event) => {
    if (joystickPointerId === null) return;
    if (event && event.pointerId !== undefined && event.pointerId !== joystickPointerId) return;
    joystickPointerId = null;
    joystickEl?.classList.remove('is-active');
    if (joystickKnobEl) joystickKnobEl.style.transform = 'translate(0px, 0px)';
    session?.player?.setTouchMove(0, 0);
  };
  joystickEl?.addEventListener('pointerup', endJoystick);
  joystickEl?.addEventListener('pointercancel', endJoystick);
  joystickEl?.addEventListener('lostpointercapture', endJoystick);

  jumpButton?.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    event.stopPropagation();
    audio.unlock();
    if (gameState === 'playing') session?.player?.requestJump();
  });

  mineButton?.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    event.stopPropagation();
    audio.unlock();
    if (gameState !== 'playing') return;
    touchMining = true;
    mineButton.classList.add('is-active');
    try {
      mineButton.setPointerCapture(event.pointerId);
    } catch {
      // Ignore capture failures.
    }
    session?.beginMining();
  });

  const endMiningTouch = (event) => {
    if (event) event.preventDefault();
    if (!touchMining) return;
    touchMining = false;
    mineButton?.classList.remove('is-active');
    session?.endMining();
  };
  mineButton?.addEventListener('pointerup', endMiningTouch);
  mineButton?.addEventListener('pointercancel', endMiningTouch);
  mineButton?.addEventListener('lostpointercapture', endMiningTouch);

  plantButton?.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    event.stopPropagation();
    audio.unlock();
    if (gameState !== 'playing') return;
    plantButton.classList.add('is-active');
    window.setTimeout(() => plantButton.classList.remove('is-active'), 140);
    session?.plantSelectedSeed();
  });

  pauseButton?.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    pauseGame();
  });

  canvas.addEventListener('pointerdown', (event) => {
    if ((event.pointerType === 'mouse' && !forceTouchControls) || gameState !== 'playing') return;
    lookPointerId = event.pointerId;
    lookLastX = event.clientX;
    lookLastY = event.clientY;
    try {
      canvas.setPointerCapture(event.pointerId);
    } catch {
      // Ignore capture failures.
    }
    event.preventDefault();
  });

  canvas.addEventListener('pointermove', (event) => {
    if (event.pointerId !== lookPointerId || gameState !== 'playing') return;
    const dx = event.clientX - lookLastX;
    const dy = event.clientY - lookLastY;
    lookLastX = event.clientX;
    lookLastY = event.clientY;
    session?.player?.look(dx * 2.2, dy * 2.2);
    event.preventDefault();
  });

  const endLook = (event) => {
    if (event.pointerId !== lookPointerId) return;
    lookPointerId = null;
  };
  canvas.addEventListener('pointerup', endLook);
  canvas.addEventListener('pointercancel', endLook);
  canvas.addEventListener('lostpointercapture', endLook);
}

function bindInput() {
  window.addEventListener('keydown', handleKeyDown, { passive: false });
  window.addEventListener('mousedown', handleMouseDown);
  window.addEventListener('mouseup', handleMouseUp);
  window.addEventListener('mousemove', (event) => {
    if (gameState === 'playing' && document.pointerLockElement === canvas) {
      session?.player.look(event.movementX ?? 0, event.movementY ?? 0);
    }
  });
  window.addEventListener(
    'wheel',
    (event) => {
      if (gameState !== 'playing') return;
      event.preventDefault();
      session?.cycleSeed(event.deltaY > 0 ? 1 : -1);
    },
    { passive: false },
  );
  window.addEventListener('contextmenu', (event) => {
    if (gameState === 'playing' || gameState === 'paused') event.preventDefault();
  });
  document.addEventListener('pointerlockchange', () => {
    if (isTouchDevice) return;
    const locked = document.pointerLockElement === canvas;
    if (!locked && gameState === 'playing' && pointerWasLocked) {
      pauseGame();
    }
    pointerWasLocked = locked;
    screens.showLockHint(gameState === 'playing' && !locked);
  });
  document.addEventListener('pointerlockerror', () => {
    if (!isTouchDevice && gameState === 'playing') screens.showLockHint(true);
  });
  document.addEventListener('pointerdown', () => {
    audio.unlock();
  });
  canvas.addEventListener('click', () => {
    if (gameState === 'playing' && document.pointerLockElement !== canvas) requestPointerLock();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && gameState === 'playing') pauseGame();
  });
  window.addEventListener('resize', () => {
    particles.setPixelRatio(window.devicePixelRatio || 1);
  });
  bindTouchControls();
}

async function bootGame() {
  try {
    screens.setBootStatus('SEEDING A DYING WORLD');
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    screens.setBootStatus('CARVING THE UNRAVELING RIFT');
    const seed = randomSeedNumber();
    const freshRuntime = createRuntime(seed);
    ambient = new AmbientWorldEffects(studio.scene, freshRuntime.world);
    ambient.setHeartLight(freshRuntime.terrain.grove, '#ffd36e');
    session = new GameSession({
      camera: studio.camera,
      scene: studio.scene,
      particles,
      audio,
      hud,
      highlight,
      ambient,
      onRunEnded: handleRunEnded,
    });
    session.bindWorld(freshRuntime);
    screens.setBootStatus('RAISING THE SKY BLOOMS');
    await Promise.race([
      document.fonts?.ready ?? Promise.resolve(),
      new Promise((resolve) => window.setTimeout(resolve, 1400)),
    ]);
    setupTitleCamera(true);
    screens.setWorldSeed(freshRuntime.terrain.seedNumber);
    screens.showTitle(freshRuntime.terrain.seedNumber);
    await new Promise((resolve) => window.setTimeout(resolve, 320));
    updateTitleCamera(0);
    studio.render();
    screens.finishBoot();
    gameState = 'title';
    startRenderLoop();
    exposeDebugApi();
    console.info(
      `%cBLOOMSTONE%c shard ${formatSeedNumber(freshRuntime.terrain.seedNumber)} rooted. The bloom is waiting.`,
      'color:#6ff7e6;font-weight:bold;letter-spacing:.2em',
      'color:#8fa9ae',
    );
  } catch (error) {
    console.error('BLOOMSTONE failed to root:', error);
    screens.setBootStatus('THE SEED FAILED TO ROOT · CHECK THE CONSOLE');
  }
}

function exposeDebugApi() {
  if (!import.meta.env.DEV) return;
  window.__BLOOMSTONE__ = {
    get gameState() {
      return gameState;
    },
    get session() {
      return session;
    },
    get runtime() {
      return runtime;
    },
    get studio() {
      return studio;
    },
    startGame,
    pauseGame,
    resumeGame,
    restartGame,
    quitToTitle,
    teleport(x, y, z, yaw = 0, pitch = 0) {
      if (!session) return;
      session.player.position.set(x, y, z);
      session.player.yaw = yaw;
      session.player.pitch = pitch;
      session.player.velocity.set(0, 0, 0);
      session.player.syncCamera(0, true);
    },
    giveSeeds(amount = 3) {
      if (!session) return;
      for (const seedId of Object.keys(session.inventory)) {
        session.inventory[seedId] += amount;
      }
      session.hud.setSeedInventory(session.inventory, session.selectedSeed);
    },
    advance(seconds) {
      if (!session) return;
      const steps = Math.min(12000, Math.ceil(seconds / 0.05));
      for (let i = 0; i < steps; i += 1) session.update(0.05);
    },
    setStability(value) {
      if (!session) return;
      session.decay.stability = Math.max(0, Math.min(100, value));
    },
    syncLockHint,
    hideInterface() {
      document.querySelectorAll('.screen, .hud, .lock-hint').forEach((node) => {
        node.style.display = 'none';
      });
    },
  };
}

bindInput();
bootGame();
