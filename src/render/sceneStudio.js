/**
 * BLOOMSTONE — sceneStudio
 * The stage: a nebula-lit sky dome, twin moons, a star field falling into the
 * void, hemi/directional key light, and the bloom post-processing chain.
 */

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const WORLD_CENTER = new THREE.Vector3(64, 26, 64);

const skyVertexShader = /* glsl */ `
  varying vec3 vDirection;
  void main() {
    vDirection = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const skyFragmentShader = /* glsl */ `
  uniform float uTime;
  uniform vec3 uTop;
  uniform vec3 uMid;
  uniform vec3 uHorizon;
  uniform vec3 uGlow;
  uniform vec3 uAccent;
  varying vec3 vDirection;

  void main() {
    float h = vDirection.y;
    float above = smoothstep(-0.03, 0.38, h);
    vec3 color = mix(uHorizon, uMid, above);
    color = mix(color, uTop, smoothstep(0.26, 0.92, h));

    float horizonBand = exp(-pow((h - 0.02) * 7.5, 2.0));
    color += uGlow * horizonBand * 0.28;

    // Slow violet aurora curtains above the void.
    float ribbon = sin(vDirection.x * 5.4 + uTime * 0.045 + sin(vDirection.z * 3.7 + uTime * 0.02) * 1.8);
    ribbon = pow(clamp(ribbon, 0.0, 1.0), 9.0);
    float curtain = smoothstep(0.03, 0.26, h) * smoothstep(0.72, 0.28, h);
    color += uAccent * ribbon * curtain * 0.15;

    // Beneath the floating shard the sky turns to deep void.
    float below = smoothstep(0.01, -0.32, h);
    color = mix(color, vec3(0.016, 0.009, 0.035), below);

    gl_FragColor = vec4(color, 1.0);
  }
`;

function makeRadialTexture(inner = 'rgba(255,255,255,1)', mid = 'rgba(120,255,235,.5)', size = 256) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  const gradient = context.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, inner);
  gradient.addColorStop(0.32, mid);
  gradient.addColorStop(1, 'rgba(0,0,0,0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function makeMoonTexture(base = '#bafff6') {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const context = canvas.getContext('2d');
  const glow = context.createRadialGradient(128, 128, 24, 128, 128, 128);
  glow.addColorStop(0, 'rgba(255,255,255,0.24)');
  glow.addColorStop(0.54, 'rgba(140,255,238,0.08)');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  context.fillStyle = glow;
  context.fillRect(0, 0, 256, 256);
  context.fillStyle = base;
  context.beginPath();
  context.arc(128, 128, 74, 0, Math.PI * 2);
  context.fill();
  const shade = context.createRadialGradient(104, 100, 8, 128, 128, 76);
  shade.addColorStop(0, 'rgba(255,255,255,0.55)');
  shade.addColorStop(0.7, 'rgba(110,255,235,0.12)');
  shade.addColorStop(1, 'rgba(20,70,80,0.35)');
  context.fillStyle = shade;
  context.beginPath();
  context.arc(128, 128, 74, 0, Math.PI * 2);
  context.fill();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function createStarField() {
  const count = 1300;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const palette = [new THREE.Color('#dffff9'), new THREE.Color('#9de8ff'), new THREE.Color('#ffd9a1'), new THREE.Color('#d3b3ff')];
  for (let i = 0; i < count; i += 1) {
    const radius = 250 + Math.random() * 70;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    positions[i * 3] = WORLD_CENTER.x + Math.sin(phi) * Math.cos(theta) * radius;
    positions[i * 3 + 1] = WORLD_CENTER.y + Math.cos(phi) * radius;
    positions[i * 3 + 2] = WORLD_CENTER.z + Math.sin(phi) * Math.sin(theta) * radius;
    const color = palette[Math.floor(Math.random() * palette.length)];
    colors[i * 3] = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const material = new THREE.PointsMaterial({
    size: 1.5,
    sizeAttenuation: false,
    vertexColors: true,
    transparent: true,
    opacity: 0.82,
    depthWrite: false,
    fog: false,
    blending: THREE.AdditiveBlending,
  });
  return new THREE.Points(geometry, material);
}

export function createSceneStudio(canvas) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.7));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x160d29, 56, 228);

  const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.08, 620);
  camera.rotation.order = 'YXZ';
  scene.add(camera);

  const skyMaterial = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uTop: { value: new THREE.Color('#04020e') },
      uMid: { value: new THREE.Color('#241248') },
      uHorizon: { value: new THREE.Color('#0e4a56') },
      uGlow: { value: new THREE.Color('#6ffff0') },
      uAccent: { value: new THREE.Color('#ff82d8') },
    },
    vertexShader: skyVertexShader,
    fragmentShader: skyFragmentShader,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(330, 32, 24), skyMaterial);
  sky.position.copy(WORLD_CENTER);
  sky.name = 'NebulaSky';
  scene.add(sky);

  const stars = createStarField();
  scene.add(stars);

  const moonTexture = makeMoonTexture('#cafff8');
  const moon = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: moonTexture,
      transparent: true,
      depthWrite: false,
      fog: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  moon.scale.set(112, 112, 1);
  moon.position.set(-140, 140, -220);
  scene.add(moon);

  const emberMoon = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: makeMoonTexture('#ffc871'),
      transparent: true,
      depthWrite: false,
      fog: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  emberMoon.scale.set(52, 52, 1);
  emberMoon.position.set(168, 88, -240);
  scene.add(emberMoon);

  const voidHaze = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: makeRadialTexture('rgba(72,214,204,.32)', 'rgba(94,60,180,.3)'),
      transparent: true,
      opacity: 0.17,
      depthWrite: false,
      fog: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  voidHaze.scale.set(220, 140, 1);
  voidHaze.position.set(WORLD_CENTER.x, -46, WORLD_CENTER.z);
  scene.add(voidHaze);

  const aura = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: makeRadialTexture('rgba(220,132,220,.24)', 'rgba(74,222,204,.16)'),
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
      fog: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  aura.scale.set(280, 150, 1);
  aura.position.set(WORLD_CENTER.x, 55, WORLD_CENTER.z + 190);
  scene.add(aura);

  const hemisphere = new THREE.HemisphereLight(0xa8fff3, 0x341a55, 1.22);
  scene.add(hemisphere);
  const keySun = new THREE.DirectionalLight(0xf1fffb, 1.68);
  keySun.position.set(-70, 140, -35);
  keySun.target.position.copy(WORLD_CENTER);
  scene.add(keySun);
  scene.add(keySun.target);
  const violetRim = new THREE.DirectionalLight(0x9468ff, 0.78);
  violetRim.position.set(90, 58, 92);
  violetRim.target.position.copy(WORLD_CENTER);
  scene.add(violetRim);
  scene.add(violetRim.target);
  const emberRim = new THREE.DirectionalLight(0xffb764, 0.36);
  emberRim.position.set(105, 46, -88);
  emberRim.target.position.copy(WORLD_CENTER);
  scene.add(emberRim);
  scene.add(emberRim.target);

  const composer = new EffectComposer(renderer);
  composer.setPixelRatio(renderer.getPixelRatio());
  composer.setSize(window.innerWidth, window.innerHeight);
  composer.addPass(new RenderPass(scene, camera));
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(window.innerWidth, window.innerHeight),
    0.32,
    0.42,
    0.86,
  );
  composer.addPass(bloomPass);
  composer.addPass(new OutputPass());

  const baseFogColor = new THREE.Color('#190f2c');
  const dangerFogColor = new THREE.Color('#2d0a20');
  const baseHorizon = new THREE.Color('#0e4a56');
  const dangerHorizon = new THREE.Color('#4c0f24');
  const baseGlow = new THREE.Color('#6ffff0');
  const dangerGlow = new THREE.Color('#ff6b8b');

  let atmosphereAmount = 0;
  let time = 0;

  function resize() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.7));
    renderer.setSize(width, height, false);
    composer.setPixelRatio(renderer.getPixelRatio());
    composer.setSize(width, height);
    bloomPass.setSize(width, height);
  }
  window.addEventListener('resize', resize);

  function setAtmosphere(danger = 0) {
    atmosphereAmount = THREE.MathUtils.clamp(danger, 0, 1);
    scene.fog.color.copy(baseFogColor).lerp(dangerFogColor, atmosphereAmount * 0.85);
    scene.fog.near = THREE.MathUtils.lerp(56, 28, atmosphereAmount);
    scene.fog.far = THREE.MathUtils.lerp(228, 120, atmosphereAmount);
    skyMaterial.uniforms.uHorizon.value.copy(baseHorizon).lerp(dangerHorizon, atmosphereAmount * 0.8);
    skyMaterial.uniforms.uGlow.value.copy(baseGlow).lerp(dangerGlow, atmosphereAmount * 0.75);
    aura.material.opacity = 0.2 + atmosphereAmount * 0.2;
    aura.material.color.setRGB(1, 1 - atmosphereAmount * 0.35, 1 - atmosphereAmount * 0.2);
  }

  function update(dt) {
    time += dt;
    skyMaterial.uniforms.uTime.value = time;
    voidHaze.material.opacity = 0.15 + Math.sin(time * 0.45) * 0.035;
    stars.material.opacity = 0.75 + Math.sin(time * 0.24) * 0.08;
    // A very slow parallax drift keeps the sky alive without distraction.
    aura.position.x = WORLD_CENTER.x + Math.sin(time * 0.035) * 22;
  }

  function render() {
    composer.render();
  }

  return {
    renderer,
    scene,
    camera,
    composer,
    bloomPass,
    sky,
    stars,
    resize,
    setAtmosphere,
    update,
    render,
    glowTexture: makeRadialTexture('rgba(255,255,255,.95)', 'rgba(108,255,236,.5)'),
    worldCenter: WORLD_CENTER,
  };
}
