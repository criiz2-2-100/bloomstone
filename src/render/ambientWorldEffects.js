/**
 * BLOOMSTONE — ambientWorldEffects
 * The air of the world: drifting motes, rim embers that intensify as the
 * world fails, plus the light beacon and shockwave that announce a grown
 * structure.
 */

import * as THREE from 'three';

function makeGlowSpriteTexture(colorStops) {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const context = canvas.getContext('2d');
  const gradient = context.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (const [stop, color] of colorStops) gradient.addColorStop(stop, color);
  context.fillStyle = gradient;
  context.fillRect(0, 0, 64, 64);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export class AmbientWorldEffects {
  constructor(scene, world) {
    this.scene = scene;
    this.world = world;
    this.group = new THREE.Group();
    this.group.name = 'AmbientWorldEffects';
    scene.add(this.group);
    this.time = 0;
    this.danger = 0;
    this.effects = [];
    this.moteTexture = makeGlowSpriteTexture([
      [0, 'rgba(255,255,255,.95)'],
      [0.35, 'rgba(140,255,235,.5)'],
      [1, 'rgba(0,0,0,0)'],
    ]);
    this.buildMotes();
    this.buildRimEmbers();
    this.buildHeartLight();
  }

  bindWorld(world) {
    this.world = world;
  }

  buildHeartLight() {
    this.heartAura = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.moteTexture,
        color: 0xffd98f,
        transparent: true,
        opacity: 0.2,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      }),
    );
    this.heartAura.scale.set(26, 26, 1);
    this.group.add(this.heartAura);

    this.heartLight = new THREE.PointLight(0xffd08a, 0, 30, 2);
    this.group.add(this.heartLight);
    this.heartPulse = Math.random() * Math.PI * 2;
  }

  setHeartLight(position, color = '#ffd36e') {
    if (!position || !this.heartAura) return;
    this.heartAura.position.set(position.x + 0.5, position.y + 5, position.z + 0.5);
    this.heartLight.position.set(position.x + 0.5, position.y + 7, position.z + 0.5);
    const tone = new THREE.Color(color);
    this.heartAura.material.color.copy(tone).lerp(new THREE.Color('#fff7d9'), 0.35);
    this.heartLight.color.copy(tone).lerp(new THREE.Color('#9dfff0'), 0.45);
    this.heartLight.intensity = 42;
  }

  buildMotes() {
    const count = 220;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const speeds = new Float32Array(count);
    this.moteData = [];
    for (let i = 0; i < count; i += 1) {
      const radius = 3 + Math.random() * 40;
      const angle = Math.random() * Math.PI * 2;
      const x = this.world.center.x + Math.cos(angle) * radius;
      const z = this.world.center.z + Math.sin(angle) * radius;
      const y = 8 + Math.random() * 30;
      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;
      const palette = [new THREE.Color('#7dffe8'), new THREE.Color('#d19bff'), new THREE.Color('#ffd88a')];
      const color = palette[Math.floor(Math.random() * palette.length)];
      colors[i * 3] = color.r;
      colors[i * 3 + 1] = color.g;
      colors[i * 3 + 2] = color.b;
      speeds[i] = 0.1 + Math.random() * 0.4;
      this.moteData.push({ baseX: x, baseZ: z, phase: Math.random() * Math.PI * 2, drift: 0.4 + Math.random() * 1.6 });
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.moteSpeeds = speeds;
    this.moteGeometry = geometry;
    const material = new THREE.PointsMaterial({
      size: 0.35,
      map: this.moteTexture,
      vertexColors: true,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    });
    this.motes = new THREE.Points(geometry, material);
    this.motes.frustumCulled = false;
    this.motes.name = 'BloomMotes';
    this.group.add(this.motes);
  }

  buildRimEmbers() {
    const count = 240;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    this.emberData = [];
    for (let i = 0; i < count; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const radius = 34 + Math.random() * 20;
      const x = this.world.center.x + Math.cos(angle) * radius;
      const z = this.world.center.z + Math.sin(angle) * radius;
      const y = 9 + Math.random() * 22;
      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;
      const color = Math.random() < 0.5 ? new THREE.Color('#ff5c8a') : new THREE.Color('#b582ff');
      colors[i * 3] = color.r;
      colors[i * 3 + 1] = color.g;
      colors[i * 3 + 2] = color.b;
      this.emberData.push({ x, y, z, speed: 0.25 + Math.random() * 1.4, phase: Math.random() * 10, minY: 6, maxY: 30 });
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.emberGeometry = geometry;
    const material = new THREE.PointsMaterial({
      size: 0.55,
      map: this.moteTexture,
      vertexColors: true,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.embers = new THREE.Points(geometry, material);
    this.embers.frustumCulled = false;
    this.embers.name = 'VoidEmbers';
    this.group.add(this.embers);
  }

  setDanger(danger) {
    this.danger = THREE.MathUtils.clamp(danger, 0, 1);
    this.embers.material.opacity = 0.04 + this.danger * 0.85;
    this.motes.material.opacity = 0.7 - this.danger * 0.3;
  }

  addGrowthBeacon(position, color, intensity = 1) {
    const count = Math.min(14, Math.max(6, Math.round(position.y * 0.1)));
    const group = new THREE.Group();
    group.position.copy(position);
    const colorObject = new THREE.Color(color);
    const pillarMaterial = new THREE.MeshBasicMaterial({
      color: colorObject,
      transparent: true,
      opacity: 0.4 * intensity,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.6, 18 * intensity, 8, 1, true), pillarMaterial);
    pillar.position.y = 9 * intensity;
    group.add(pillar);

    const ringMaterial = new THREE.MeshBasicMaterial({
      color: colorObject,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.7, 1, 48), ringMaterial);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.15;
    group.add(ring);

    this.group.add(group);
    this.effects.push({
      group,
      pillar,
      ring,
      life: 0,
      maxLife: 2.4,
      color: colorObject,
      count,
    });
  }

  update(dt) {
    this.time += dt;
    if (this.heartAura) {
      const pulse = 0.17 + Math.sin(this.time * 0.7 + this.heartPulse) * 0.045;
      this.heartAura.material.opacity = pulse;
      this.heartLight.intensity = 36 + Math.sin(this.time * 0.7 + this.heartPulse) * 9;
    }
    if (this.motes) {
      const positions = this.moteGeometry.attributes.position.array;
      for (let i = 0; i < this.moteData.length; i += 1) {
        const mote = this.moteData[i];
        positions[i * 3] = mote.baseX + Math.sin(this.time * 0.25 + mote.phase) * mote.drift;
        positions[i * 3 + 1] += this.moteSpeeds[i] * dt;
        if (positions[i * 3 + 1] > 39) positions[i * 3 + 1] = 8;
        positions[i * 3 + 2] = mote.baseZ + Math.cos(this.time * 0.2 + mote.phase) * mote.drift;
      }
      this.moteGeometry.attributes.position.needsUpdate = true;
    }

    if (this.embers) {
      const positions = this.emberGeometry.attributes.position.array;
      for (let i = 0; i < this.emberData.length; i += 1) {
        const ember = this.emberData[i];
        positions[i * 3 + 1] += ember.speed * dt * (0.4 + this.danger);
        if (positions[i * 3 + 1] > ember.maxY) {
          positions[i * 3 + 1] = ember.minY;
          positions[i * 3] = this.world.center.x + Math.cos(ember.phase + this.time * 0.04) * (35 + (i % 12));
          positions[i * 3 + 2] = this.world.center.z + Math.sin(ember.phase + this.time * 0.04) * (35 + (i % 12));
        }
        positions[i * 3] += Math.sin(this.time * 0.6 + ember.phase) * dt * 0.4;
      }
      this.emberGeometry.attributes.position.needsUpdate = true;
    }

    for (const effect of [...this.effects]) {
      effect.life += dt;
      const t = effect.life / effect.maxLife;
      if (t >= 1) {
        this.group.remove(effect.group);
        effect.pillar.geometry.dispose();
        effect.pillar.material.dispose();
        effect.ring.geometry.dispose();
        effect.ring.material.dispose();
        this.effects = this.effects.filter((entry) => entry !== effect);
        continue;
      }
      effect.pillar.material.opacity = 0.4 * (1 - t) * (0.6 + Math.sin(this.time * 12) * 0.2);
      effect.pillar.scale.x = 1 + t * 0.8;
      effect.pillar.scale.z = 1 + t * 0.8;
      effect.ring.scale.setScalar(1 + t * 9);
      effect.ring.material.opacity = 0.6 * (1 - t) ** 2;
    }
  }

  dispose() {
    this.scene.remove(this.group);
    this.moteGeometry.dispose();
    this.motes.material.dispose();
    this.emberGeometry.dispose();
    this.embers.material.dispose();
    this.moteTexture.dispose();
    this.heartAura?.material.dispose();
    for (const effect of this.effects) {
      effect.pillar.geometry.dispose();
      effect.pillar.material.dispose();
      effect.ring.geometry.dispose();
      effect.ring.material.dispose();
    }
    this.effects.length = 0;
  }
}
