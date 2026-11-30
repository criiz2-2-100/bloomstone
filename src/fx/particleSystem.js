/**
 * BLOOMSTONE — particleSystem
 * One additive field for every spark in the game: mining chips, growth edges,
 * seedpickup halos, void ash, footfall dust and ambient spores.
 */

import * as THREE from 'three';

const VERTEX_SHADER = /* glsl */ `
  attribute float size;
  attribute float alpha;
  uniform float uPixelRatio;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vColor = color;
    vAlpha = alpha;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = size * (420.0 / max(0.6, -mvPosition.z)) * uPixelRatio;
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec2 coord = gl_PointCoord - 0.5;
    float distanceToCenter = length(coord);
    if (distanceToCenter > 0.5) discard;
    float soft = smoothstep(0.5, 0.06, distanceToCenter);
    gl_FragColor = vec4(vColor, vAlpha * soft);
  }
`;

export class ParticleField {
  constructor(scene, { max = 1800 } = {}) {
    this.max = max;
    this.scene = scene;
    this.cursor = 0;
    this.activeCount = 0;
    this.time = 0;
    this.particles = Array.from({ length: max }, () => ({
      active: false,
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      life: 0,
      maxLife: 1,
      size: 0.12,
      gravity: 0,
      drag: 0.98,
      r: 1,
      g: 1,
      b: 1,
      twinkle: 0,
    }));

    this.positions = new Float32Array(max * 3);
    this.colors = new Float32Array(max * 3);
    this.sizes = new Float32Array(max);
    this.alphas = new Float32Array(max);
    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3).setUsage(THREE.DynamicDrawUsage));
    this.geometry.setAttribute('color', new THREE.BufferAttribute(this.colors, 3).setUsage(THREE.DynamicDrawUsage));
    this.geometry.setAttribute('size', new THREE.BufferAttribute(this.sizes, 1).setUsage(THREE.DynamicDrawUsage));
    this.geometry.setAttribute('alpha', new THREE.BufferAttribute(this.alphas, 1).setUsage(THREE.DynamicDrawUsage));
    this.geometry.setDrawRange(0, 0);

    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 1.8) },
      },
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: THREE.AdditiveBlending,
    });

    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;
    this.points.name = 'BloomstoneParticles';
    scene.add(this.points);
    this.tempColor = new THREE.Color();
  }

  setPixelRatio(ratio) {
    this.material.uniforms.uPixelRatio.value = Math.min(ratio, 1.8);
  }

  acquire() {
    for (let i = 0; i < this.max; i += 1) {
      const index = (this.cursor + i) % this.max;
      if (!this.particles[index].active) {
        this.cursor = (index + 1) % this.max;
        return this.particles[index];
      }
    }
    const fallback = this.particles[this.cursor];
    this.cursor = (this.cursor + 1) % this.max;
    return fallback;
  }

  emitBurst({
    position,
    count = 12,
    color = '#ffffff',
    speed = 2,
    spread = 0.45,
    life = 0.9,
    size = 0.12,
    gravity = -4,
    direction = null,
    drag = 0.96,
    upward = 0.25,
  } = {}) {
    if (!position) return;
    this.tempColor.set(color);
    for (let i = 0; i < count; i += 1) {
      const particle = this.acquire();
      particle.active = true;
      particle.x = position.x + (Math.random() - 0.5) * spread;
      particle.y = position.y + (Math.random() - 0.5) * spread;
      particle.z = position.z + (Math.random() - 0.5) * spread;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      let vx = Math.sin(phi) * Math.cos(theta);
      let vy = Math.cos(phi) * 0.8 + upward;
      let vz = Math.sin(phi) * Math.sin(theta);
      if (direction) {
        vx = direction.x + (Math.random() - 0.5) * 0.8;
        vy = direction.y + (Math.random() - 0.5) * 0.8;
        vz = direction.z + (Math.random() - 0.5) * 0.8;
      }
      const magnitude = speed * (0.35 + Math.random() * 0.85);
      particle.vx = vx * magnitude;
      particle.vy = vy * magnitude;
      particle.vz = vz * magnitude;
      particle.maxLife = life * (0.55 + Math.random() * 0.8);
      particle.life = particle.maxLife;
      particle.size = size * (0.5 + Math.random() * 0.9);
      particle.gravity = gravity;
      particle.drag = drag;
      particle.r = this.tempColor.r * (0.75 + Math.random() * 0.4);
      particle.g = this.tempColor.g * (0.75 + Math.random() * 0.4);
      particle.b = this.tempColor.b * (0.75 + Math.random() * 0.4);
      particle.twinkle = Math.random() * Math.PI * 2;
    }
  }

  emitMiningChips(position, blockColor, direction) {
    this.emitBurst({
      position,
      count: 6,
      color: blockColor,
      speed: 2.4,
      spread: 0.3,
      life: 0.55,
      size: 0.09,
      gravity: -12,
      direction,
      upward: 0.25,
    });
  }

  emitBlockBreak(position, blockColor) {
    this.emitBurst({
      position,
      count: 22,
      color: blockColor,
      speed: 3.4,
      spread: 0.5,
      life: 1.0,
      size: 0.16,
      gravity: -10,
      upward: 0.35,
    });
    this.emitBurst({
      position,
      count: 8,
      color: '#ffffff',
      speed: 1.4,
      spread: 0.5,
      life: 1.4,
      size: 0.22,
      gravity: 1.2,
    });
  }

  emitSeedPickup(position, color) {
    this.emitBurst({
      position,
      count: 28,
      color,
      speed: 1.6,
      spread: 0.4,
      life: 1.4,
      size: 0.2,
      gravity: 1.8,
      upward: 0.6,
    });
    this.emitBurst({
      position,
      count: 10,
      color: '#ffffff',
      speed: 0.7,
      spread: 0.6,
      life: 1.8,
      size: 0.26,
      gravity: 0.6,
    });
  }

  emitGrowthBurst(position, color) {
    this.emitBurst({
      position,
      count: 42,
      color,
      speed: 5,
      spread: 0.8,
      life: 1.7,
      size: 0.18,
      gravity: -3,
      upward: 0.5,
    });
    this.emitBurst({
      position,
      count: 18,
      color: '#ffffff',
      speed: 2.2,
      spread: 1.4,
      life: 2.0,
      size: 0.24,
      gravity: 1.2,
      upward: 0.4,
    });
  }

  emitFootfall(position, color) {
    this.emitBurst({
      position,
      count: 4,
      color,
      speed: 0.8,
      spread: 0.15,
      life: 0.6,
      size: 0.1,
      gravity: 1.4,
      upward: 0.5,
    });
  }

  emitDecayAsh(position, color = '#b168ff') {
    this.emitBurst({
      position,
      count: 3,
      color,
      speed: 1.0,
      spread: 0.9,
      life: 2.2,
      size: 0.2,
      gravity: -3.2,
      upward: 0.5,
    });
  }

  emitAmbientSpore(position, color, size = 0.12) {
    this.emitBurst({
      position,
      count: 1,
      color,
      speed: 0.35,
      spread: 0.2,
      life: 4,
      size,
      gravity: 0.15,
      upward: 0.6,
      drag: 0.995,
    });
  }

  update(dt, time) {
    this.time = time;
    let visible = 0;
    for (const particle of this.particles) {
      if (!particle.active) continue;
      particle.life -= dt;
      if (particle.life <= 0) {
        particle.active = false;
        continue;
      }
      particle.vy += particle.gravity * dt;
      const drag = particle.drag ** (dt * 60);
      particle.vx *= drag;
      particle.vy *= drag;
      particle.vz *= drag;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.z += particle.vz * dt;
      const lifeRatio = particle.life / particle.maxLife;
      const twinkle = 0.75 + Math.sin(time * 6 + particle.twinkle) * 0.25;
      const alpha = Math.min(1, lifeRatio * 2.2) * twinkle;

      this.positions[visible * 3] = particle.x;
      this.positions[visible * 3 + 1] = particle.y;
      this.positions[visible * 3 + 2] = particle.z;
      this.colors[visible * 3] = particle.r;
      this.colors[visible * 3 + 1] = particle.g;
      this.colors[visible * 3 + 2] = particle.b;
      this.sizes[visible] = particle.size * (0.65 + lifeRatio * 0.6);
      this.alphas[visible] = alpha;
      visible += 1;
    }

    this.activeCount = visible;
    this.geometry.setDrawRange(0, visible);
    this.geometry.attributes.position.needsUpdate = true;
    this.geometry.attributes.color.needsUpdate = true;
    this.geometry.attributes.size.needsUpdate = true;
    this.geometry.attributes.alpha.needsUpdate = true;
  }

  dispose() {
    this.scene.remove(this.points);
    this.geometry.dispose();
    this.material.dispose();
  }
}
