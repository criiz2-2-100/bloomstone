/**
 * BLOOMSTONE — proceduralAudio
 * Every sound is synthesized at runtime: a breathing violet drone, glass
 * chimes in A minor pentatonic, granular mining, growth arpeggios, sub-bass
 * decay rumbles. No samples, no borrowed sound identity.
 */

const PENTATONIC = [440, 523.25, 587.33, 659.25, 783.99, 880];

export class ProceduralAudio {
  constructor() {
    this.context = null;
    this.master = null;
    this.ambienceBus = null;
    this.filter = null;
    this.muted = false;
    this.started = false;
    this.mode = 'title';
    this.time = 0;
    this.nextChime = 3;
    this.nextHeartbeat = 1.6;
    this.danger = 0;
    this.noiseBuffer = null;
    this.oscillators = [];
  }

  get available() {
    return Boolean(this.context);
  }

  async unlock() {
    if (!this.started) {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return;
      this.context = new AudioContextClass();
      const compressor = this.context.createDynamicsCompressor();
      compressor.threshold.value = -16;
      compressor.knee.value = 22;
      compressor.ratio.value = 5;
      compressor.attack.value = 0.006;
      compressor.release.value = 0.3;
      this.master = this.context.createGain();
      this.master.gain.value = this.muted ? 0 : 0.6;
      this.master.connect(compressor);
      compressor.connect(this.context.destination);
      this.noiseBuffer = this.createNoiseBuffer(2.4);
      this.buildAmbience();
      this.started = true;
    }
    if (this.context.state === 'suspended') {
      try {
        await this.context.resume();
      } catch {
        // Browsers may refuse until a later gesture; the next click retries.
      }
    }
  }

  createNoiseBuffer(seconds) {
    const length = Math.floor(this.context.sampleRate * seconds);
    const buffer = this.context.createBuffer(1, length, this.context.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i += 1) {
      const white = Math.random() * 2 - 1;
      last = 0.96 * last + 0.04 * white;
      data[i] = last * 3.2;
    }
    return buffer;
  }

  buildAmbience() {
    const context = this.context;
    this.ambienceBus = context.createGain();
    this.ambienceBus.gain.value = 0.24;
    this.filter = context.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.frequency.value = 520;
    this.filter.Q.value = 0.7;
    this.ambienceBus.connect(this.filter);
    const wet = context.createConvolver();
    wet.buffer = this.createReverbImpulse(3.2);
    const reverbGain = context.createGain();
    reverbGain.gain.value = 0.38;
    this.filter.connect(this.master);
    this.filter.connect(wet);
    wet.connect(reverbGain);
    reverbGain.connect(this.master);

    const chord = [
      { frequency: 55, type: 'sine', gain: 0.3, detune: -4 },
      { frequency: 82.41, type: 'triangle', gain: 0.15, detune: 5 },
      { frequency: 110, type: 'sine', gain: 0.18, detune: 0 },
      { frequency: 164.81, type: 'triangle', gain: 0.07, detune: 7 },
      { frequency: 220, type: 'sine', gain: 0.04, detune: -6 },
    ];
    for (const voice of chord) {
      const oscillator = context.createOscillator();
      oscillator.type = voice.type;
      oscillator.frequency.value = voice.frequency;
      oscillator.detune.value = voice.detune;
      const gain = context.createGain();
      gain.gain.value = voice.gain;
      const drift = context.createOscillator();
      drift.frequency.value = 0.025 + Math.random() * 0.04;
      const driftGain = context.createGain();
      driftGain.gain.value = voice.gain * 0.35;
      drift.connect(driftGain);
      driftGain.connect(gain.gain);
      oscillator.connect(gain);
      gain.connect(this.ambienceBus);
      oscillator.start();
      drift.start();
      this.oscillators.push(oscillator, drift);
    }

    const noise = context.createBufferSource();
    noise.buffer = this.noiseBuffer ?? this.createNoiseBuffer(2.4);
    noise.loop = true;
    const shimmer = context.createBiquadFilter();
    shimmer.type = 'bandpass';
    shimmer.frequency.value = 1800;
    shimmer.Q.value = 0.9;
    const shimmerGain = context.createGain();
    shimmerGain.gain.value = 0.018;
    const shimmerLfo = context.createOscillator();
    shimmerLfo.frequency.value = 0.07;
    const shimmerLfoGain = context.createGain();
    shimmerLfoGain.gain.value = 0.012;
    shimmerLfo.connect(shimmerLfoGain);
    shimmerLfoGain.connect(shimmerGain.gain);
    noise.connect(shimmer);
    shimmer.connect(shimmerGain);
    shimmerGain.connect(this.filter);
    noise.start();
    shimmerLfo.start();
    this.oscillators.push(noise, shimmerLfo);
  }

  createReverbImpulse(seconds) {
    const rate = this.context.sampleRate;
    const length = Math.floor(rate * seconds);
    const impulse = this.context.createBuffer(2, length, rate);
    for (let channel = 0; channel < 2; channel += 1) {
      const data = impulse.getChannelData(channel);
      for (let i = 0; i < length; i += 1) {
        const decay = (1 - i / length) ** 2.8;
        data[i] = (Math.random() * 2 - 1) * decay * 0.7;
      }
    }
    return impulse;
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) {
      this.master.gain.cancelScheduledValues(this.context.currentTime);
      this.master.gain.setTargetAtTime(muted ? 0 : 0.6, this.context.currentTime, 0.08);
    }
  }

  toggleMuted() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  setMode(mode) {
    this.mode = mode;
    if (!this.context || !this.filter) return;
    const now = this.context.currentTime;
    const target = mode === 'game' ? 640 : mode === 'danger' ? 420 : 500;
    this.filter.frequency.setTargetAtTime(target, now, 1.5);
  }

  setDanger(danger) {
    this.danger = Math.max(0, Math.min(1, danger));
    if (!this.context || !this.filter) return;
    const frequency = 640 - this.danger * 260;
    this.filter.frequency.setTargetAtTime(frequency, this.context.currentTime, 0.8);
  }

  update(dt) {
    if (!this.context || this.context.state !== 'running' || this.muted) return;
    this.time += dt;
    this.nextChime -= dt;
    if (this.nextChime <= 0) {
      this.nextChime = (this.mode === 'title' ? 4.5 : 5.5) + Math.random() * 6;
      this.playChime();
    }
    if (this.mode === 'game' && this.danger > 0.35) {
      this.nextHeartbeat -= dt;
      if (this.nextHeartbeat <= 0) {
        this.nextHeartbeat = 1.25 - this.danger * 0.35;
        this.playHeartbeat();
      }
    }
  }

  playChime() {
    if (!this.context) return;
    const now = this.context.currentTime;
    const frequency = PENTATONIC[Math.floor(Math.random() * PENTATONIC.length)] * (Math.random() < 0.3 ? 0.5 : 1);
    const pan = new StereoPannerNode(this.context, { pan: Math.random() * 1.4 - 0.7 });
    const oscillator = this.context.createOscillator();
    oscillator.type = 'sine';
    oscillator.frequency.value = frequency;
    const harmonic = this.context.createOscillator();
    harmonic.type = 'sine';
    harmonic.frequency.value = frequency * 2.01;
    const gain = this.context.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(0.035, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 2.8);
    const harmonicGain = this.context.createGain();
    harmonicGain.gain.value = 0.3;
    oscillator.connect(gain);
    harmonic.connect(harmonicGain);
    harmonicGain.connect(gain);
    gain.connect(pan);
    pan.connect(this.master);
    oscillator.start(now);
    harmonic.start(now);
    oscillator.stop(now + 3);
    harmonic.stop(now + 3);
  }

  playHeartbeat() {
    if (!this.context) return;
    const now = this.context.currentTime;
    const oscillator = this.context.createOscillator();
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(64, now);
    oscillator.frequency.exponentialRampToValueAtTime(38, now + 0.3);
    const gain = this.context.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.085, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
    oscillator.connect(gain);
    gain.connect(this.master);
    oscillator.start(now);
    oscillator.stop(now + 0.5);
  }

  playUiClick(pitch = 640) {
    if (!this.context) return;
    const now = this.context.currentTime;
    const oscillator = this.context.createOscillator();
    oscillator.type = 'triangle';
    oscillator.frequency.setValueAtTime(pitch, now);
    oscillator.frequency.exponentialRampToValueAtTime(pitch * 1.3, now + 0.05);
    const gain = this.context.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.06, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
    oscillator.connect(gain);
    gain.connect(this.master);
    oscillator.start(now);
    oscillator.stop(now + 0.16);
  }

  playMineTick(blockType) {
    if (!this.context) return;
    const now = this.context.currentTime;
    const noise = this.context.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = this.context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 650 + Math.random() * 1100;
    filter.Q.value = 1.2;
    const gain = this.context.createGain();
    gain.gain.setValueAtTime(0.055, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    noise.start(now);
    noise.stop(now + 0.1);
    void blockType;
  }

  playBlockBreak(blockType, glow = false) {
    if (!this.context) return;
    const now = this.context.currentTime;
    const noise = this.context.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const noiseFilter = this.context.createBiquadFilter();
    noiseFilter.type = 'lowpass';
    noiseFilter.frequency.value = 1200;
    const noiseGain = this.context.createGain();
    noiseGain.gain.setValueAtTime(0.13, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
    noise.connect(noiseFilter);
    noiseFilter.connect(noiseGain);
    noiseGain.connect(this.master);
    noise.start(now);
    noise.stop(now + 0.25);

    const tone = this.context.createOscillator();
    tone.type = glow ? 'sine' : 'triangle';
    tone.frequency.setValueAtTime(glow ? 880 : 220 + Math.random() * 80, now);
    tone.frequency.exponentialRampToValueAtTime(glow ? 1320 : 90, now + 0.18);
    const toneGain = this.context.createGain();
    toneGain.gain.setValueAtTime(0.07, now);
    toneGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);
    tone.connect(toneGain);
    toneGain.connect(this.master);
    tone.start(now);
    tone.stop(now + 0.32);
    void blockType;
  }

  playSeedCollected(seed) {
    if (!this.context || !seed) return;
    const now = this.context.currentTime;
    const start = seed.rootNote ?? 392;
    [1, 1.25, 1.5].forEach((ratio, index) => {
      const oscillator = this.context.createOscillator();
      oscillator.type = 'sine';
      oscillator.frequency.value = start * ratio;
      const gain = this.context.createGain();
      const at = now + index * 0.07;
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.linearRampToValueAtTime(0.05, at + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.55);
      oscillator.connect(gain);
      gain.connect(this.master);
      oscillator.start(at);
      oscillator.stop(at + 0.6);
    });
  }

  playSeedPlant(seed) {
    if (!this.context) return;
    const now = this.context.currentTime;
    const oscillator = this.context.createOscillator();
    oscillator.type = 'triangle';
    const start = seed?.rootNote ? seed.rootNote * 0.5 : 196;
    oscillator.frequency.setValueAtTime(start, now);
    oscillator.frequency.exponentialRampToValueAtTime(start * 2.4, now + 0.55);
    const gain = this.context.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.08, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.8);
    oscillator.connect(gain);
    gain.connect(this.master);
    oscillator.start(now);
    oscillator.stop(now + 0.85);

    const noise = this.context.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = this.context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 680;
    const noiseGain = this.context.createGain();
    noiseGain.gain.setValueAtTime(0.06, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.4);
    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(this.master);
    noise.start(now);
    noise.stop(now + 0.42);
  }

  playStructureComplete(seed) {
    if (!this.context) return;
    const now = this.context.currentTime;
    const root = (seed?.rootNote ?? 329) / 2;
    [1, 1.25, 1.5, 2].forEach((ratio, index) => {
      const oscillator = this.context.createOscillator();
      oscillator.type = index === 3 ? 'sine' : 'triangle';
      oscillator.frequency.value = root * ratio;
      const filter = this.context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 2600;
      const gain = this.context.createGain();
      const at = now + index * 0.11;
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.linearRampToValueAtTime(0.06, at + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 1.4);
      oscillator.connect(filter);
      filter.connect(gain);
      gain.connect(this.master);
      oscillator.start(at);
      oscillator.stop(at + 1.5);
    });
  }

  playTerrainCollapse() {
    if (!this.context) return;
    const now = this.context.currentTime;
    const noise = this.context.createBufferSource();
    noise.buffer = this.noiseBuffer;
    noise.playbackRate.value = 0.5;
    const filter = this.context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(320, now);
    filter.frequency.exponentialRampToValueAtTime(70, now + 1.8);
    const gain = this.context.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.22, now + 0.15);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 2);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    noise.start(now);
    noise.stop(now + 2.1);
  }

  playVoidTouch() {
    if (!this.context) return;
    const now = this.context.currentTime;
    const oscillator = this.context.createOscillator();
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(300, now);
    oscillator.frequency.exponentialRampToValueAtTime(60, now + 1.1);
    const gain = this.context.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.2);
    oscillator.connect(gain);
    gain.connect(this.master);
    oscillator.start(now);
    oscillator.stop(now + 1.3);
  }

  playGameOver() {
    if (!this.context) return;
    const now = this.context.currentTime;
    [220, 174.61, 146.83, 110].forEach((frequency, index) => {
      const oscillator = this.context.createOscillator();
      oscillator.type = 'triangle';
      oscillator.frequency.value = frequency;
      const gain = this.context.createGain();
      const at = now + index * 0.28;
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.linearRampToValueAtTime(0.055, at + 0.12);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 2.4);
      oscillator.connect(gain);
      gain.connect(this.master);
      oscillator.start(at);
      oscillator.stop(at + 2.5);
    });
  }

  playObjectiveComplete() {
    if (!this.context) return;
    const now = this.context.currentTime;
    [523.25, 659.25, 783.99].forEach((frequency, index) => {
      const oscillator = this.context.createOscillator();
      oscillator.type = 'sine';
      oscillator.frequency.value = frequency;
      const gain = this.context.createGain();
      const at = now + index * 0.09;
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.linearRampToValueAtTime(0.06, at + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.9);
      oscillator.connect(gain);
      gain.connect(this.master);
      oscillator.start(at);
      oscillator.stop(at + 1);
    });
  }

  playFootstep(surfaceGlow = false) {
    if (!this.context) return;
    const now = this.context.currentTime;
    const noise = this.context.createBufferSource();
    noise.buffer = this.noiseBuffer;
    noise.playbackRate.value = 1.4 + Math.random() * 0.7;
    const filter = this.context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = surfaceGlow ? 1400 : 450;
    const gain = this.context.createGain();
    gain.gain.setValueAtTime(0.025, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    noise.start(now);
    noise.stop(now + 0.11);
  }

  playJump() {
    if (!this.context) return;
    const now = this.context.currentTime;
    const oscillator = this.context.createOscillator();
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(180, now);
    oscillator.frequency.exponentialRampToValueAtTime(320, now + 0.12);
    const gain = this.context.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.035, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
    oscillator.connect(gain);
    gain.connect(this.master);
    oscillator.start(now);
    oscillator.stop(now + 0.2);
  }

  playError() {
    if (!this.context) return;
    const now = this.context.currentTime;
    const oscillator = this.context.createOscillator();
    oscillator.type = 'square';
    oscillator.frequency.value = 130;
    const gain = this.context.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.03, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
    oscillator.connect(gain);
    gain.connect(this.master);
    oscillator.start(now);
    oscillator.stop(now + 0.16);
  }

  dispose() {
    for (const node of this.oscillators) {
      try {
        node.stop?.();
      } catch {
        // already stopped
      }
    }
    this.oscillators.length = 0;
    this.context?.close?.();
    this.context = null;
  }
}
