// The look of Cloudroot: sky dome, sun, drifting clouds, fog and the day light that warms
// toward sunset as the island loses integrity. Owns the renderer, camera and shared materials.

import * as THREE from '../vendor/three.module.min.js';
import { SKY } from './config.js';
import { createAtlasTexture } from './textures.js';

const SKY_VERTEX = `
varying vec3 vWorld;
void main() {
  vWorld = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const SKY_FRAGMENT = `
uniform vec3 topColor;
uniform vec3 bottomColor;
varying vec3 vWorld;
void main() {
  float h = normalize(vWorld).y;
  float t = smoothstep(-0.18, 0.62, h);
  gl_FragColor = vec4(mix(bottomColor, topColor, t), 1.0);
}
`;

function sunTexture(THREE) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const g = canvas.getContext('2d');
  const gradient = g.createRadialGradient(64, 64, 4, 64, 64, 64);
  gradient.addColorStop(0, 'rgba(255,255,245,1)');
  gradient.addColorStop(0.22, 'rgba(255,244,205,0.95)');
  gradient.addColorStop(0.55, 'rgba(255,214,150,0.32)');
  gradient.addColorStop(1, 'rgba(255,200,140,0)');
  g.fillStyle = gradient;
  g.fillRect(0, 0, 128, 128);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function buildClouds() {
  const group = new THREE.Group();
  const material = new THREE.MeshBasicMaterial({ color: 0xf4fbff, transparent: true, opacity: 0.72, fog: true });
  const box = new THREE.BoxGeometry(1, 1, 1);
  let seed = 1337;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  for (let i = 0; i < 16; i += 1) {
    const angle = rand() * Math.PI * 2;
    const distance = 55 + rand() * 120;
    const baseX = Math.cos(angle) * distance;
    const baseZ = Math.sin(angle) * distance;
    const baseY = -6 + rand() * 5;
    const puffs = 2 + Math.floor(rand() * 3);
    for (let p = 0; p < puffs; p += 1) {
      const puff = new THREE.Mesh(box, material);
      const w = 4 + rand() * 7;
      const h = 1.2 + rand() * 1.8;
      const d = 4 + rand() * 6;
      puff.scale.set(w, h, d);
      puff.position.set(baseX + (rand() - 0.5) * 12, baseY + (rand() - 0.5) * 2.4, baseZ + (rand() - 0.5) * 12);
      group.add(puff);
    }
  }
  group.position.y = 2;
  return group;
}

export class View {
  constructor(canvas) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    // Capped at 2x so a HiDPI laptop still renders the island at 60 fps.
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(SKY.fog, 55, 210);

    this.camera = new THREE.PerspectiveCamera(72, 16 / 9, 0.08, 900);
    this.camera.rotation.order = 'YXZ';

    this.skyUniforms = {
      topColor: { value: new THREE.Color(SKY.high) },
      bottomColor: { value: new THREE.Color(SKY.low) },
    };
    this.sky = new THREE.Mesh(
      new THREE.SphereGeometry(520, 24, 16),
      new THREE.ShaderMaterial({
        uniforms: this.skyUniforms,
        vertexShader: SKY_VERTEX,
        fragmentShader: SKY_FRAGMENT,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
      }),
    );
    this.sky.frustumCulled = false;
    this.scene.add(this.sky);

    const sun = sunTexture(THREE);
    this.sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: sun, color: SKY.sun, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    this.sunSprite.scale.set(150, 150, 1);
    this.sunSprite.position.set(190, 170, -230);
    this.scene.add(this.sunSprite);

    this.hemi = new THREE.HemisphereLight(0xd8f0ff, 0x4a3b2a, 0.5);
    this.scene.add(this.hemi);

    this.sunLight = new THREE.DirectionalLight(0xfff1d2, 1.0);
    this.sunLight.position.set(60, 110, 35);
    this.scene.add(this.sunLight);

    this.ambient = new THREE.AmbientLight(0x9fc7e8, 0.16);
    this.scene.add(this.ambient);

    this.clouds = buildClouds();
    this.scene.add(this.clouds);

    const atlas = createAtlasTexture(THREE);
    this.terrainMaterial = new THREE.MeshLambertMaterial({ map: atlas, vertexColors: true });
    this.glowMaterial = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.16,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    this.flowerMaterial = new THREE.MeshBasicMaterial({ map: atlas, transparent: true, alphaTest: 0.35, side: THREE.DoubleSide, fog: true });

    this.worldGroup = new THREE.Group();
    this.scene.add(this.worldGroup);

    this.high = new THREE.Color(SKY.high);
    this.low = new THREE.Color(SKY.low);
    this.fogDay = new THREE.Color(SKY.fog);
    this.sunDay = new THREE.Color(SKY.sun);
    this.sunsetHigh = new THREE.Color(SKY.sunsetHigh);
    this.sunsetLow = new THREE.Color(SKY.sunsetLow);
    this.sunsetFog = new THREE.Color(SKY.sunsetFog);
    this.sunsetSun = new THREE.Color(SKY.sunsetSun);
    this.scratch = new THREE.Color();
    this.warmth = 0;

    this.resize();
  }

  resize() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
  }

  // integrity: 1 is a healthy island, 0 is the sunset of a doomed one.
  setIntegrity(integrity) {
    const warmth = 1 - Math.max(0, Math.min(1, integrity));
    this.warmth = warmth;
    this.skyUniforms.topColor.value.lerpColors(this.high, this.sunsetHigh, warmth * 0.9);
    this.skyUniforms.bottomColor.value.lerpColors(this.low, this.sunsetLow, warmth * 0.9);
    this.skyUniforms.bottomColor.value.lerp(this.scratch.setRGB(1, 0.82, 0.72), warmth * 0.25);
    this.scene.fog.color.lerpColors(this.fogDay, this.sunsetFog, warmth * 0.85);
    this.sunLight.color.lerpColors(this.sunDay, this.sunsetSun, warmth);
    this.sunLight.intensity = 1.0 - warmth * 0.3;
    this.hemi.intensity = 0.5 - warmth * 0.18;
    this.sunSprite.material.color.lerpColors(this.sunDay, this.sunsetSun, warmth);
  }

  update(dt, elapsed) {
    this.clouds.rotation.y += dt * 0.006;
    this.clouds.position.y = 12 + Math.sin(elapsed * 0.12) * 1.6;
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }
}
