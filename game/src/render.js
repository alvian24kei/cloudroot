// render.js — the sky the island hangs in.
//
// Owns the WebGL renderer, the camera and the shared materials, and warms the whole
// palette toward sunset as the island loses integrity. Sky is a gradient dome, the sun a
// soft additive sprite, the clouds a drifting ring of boxes below the island. No textures
// are loaded; the block atlas is painted by textures.js.

import * as THREE from '../vendor/three.module.min.js';
import { SKY } from './config.js';
import { createAtlasTexture } from './textures.js';

const SKY_VERTEX = /* glsl */ `
varying vec3 vWorld;
void main() {
  vWorld = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const SKY_FRAGMENT = /* glsl */ `
uniform vec3 topColor;
uniform vec3 bottomColor;
varying vec3 vWorld;
void main() {
  // Two-stop vertical gradient, softened around the horizon.
  float h = normalize(vWorld).y;
  float t = smoothstep(-0.18, 0.62, h);
  gl_FragColor = vec4(mix(bottomColor, topColor, t), 1.0);
}
`;

function makeSunTexture() {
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

// A ring of puffy boxes well below the island, so looking down over the rim shows sky
// and weather rather than an empty void.
function makeClouds() {
  const group = new THREE.Group();
  const material = new THREE.MeshBasicMaterial({ color: 0xf4fbff, transparent: true, opacity: 0.72, fog: true });
  const box = new THREE.BoxGeometry(1, 1, 1);

  let state = 1337;
  const rand = () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };

  for (let cluster = 0; cluster < 16; cluster += 1) {
    const angle = rand() * Math.PI * 2;
    const distance = 55 + rand() * 120;
    const baseX = Math.cos(angle) * distance;
    const baseZ = Math.sin(angle) * distance;
    const baseY = -6 + rand() * 5;
    const puffs = 2 + Math.floor(rand() * 3);

    for (let p = 0; p < puffs; p += 1) {
      const puff = new THREE.Mesh(box, material);
      puff.scale.set(4 + rand() * 7, 1.2 + rand() * 1.8, 4 + rand() * 6);
      puff.position.set(
        baseX + (rand() - 0.5) * 12,
        baseY + (rand() - 0.5) * 2.4,
        baseZ + (rand() - 0.5) * 12,
      );
      group.add(puff);
    }
  }

  group.position.y = 2;
  return group;
}

export class View {
  constructor(canvas) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    // Cap the pixel ratio: a HiDPI screen should not pay for four times the fragments.
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(SKY.fog, 55, 210);

    this.camera = new THREE.PerspectiveCamera(72, 16 / 9, 0.08, 900);
    this.camera.rotation.order = 'YXZ';

    // ---- sky dome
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

    // ---- sun
    this.sunSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: makeSunTexture(),
        color: SKY.sun,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      }),
    );
    this.sunSprite.scale.set(150, 150, 1);
    this.sunSprite.position.set(190, 170, -230);
    this.scene.add(this.sunSprite);

    // ---- light: cool sky bounce, warm key, a little ambient so undersides keep detail
    this.hemi = new THREE.HemisphereLight(0xd8f0ff, 0x4a3b2a, 0.5);
    this.scene.add(this.hemi);

    this.sunLight = new THREE.DirectionalLight(0xfff1d2, 1.0);
    this.sunLight.position.set(60, 110, 35);
    this.scene.add(this.sunLight);

    this.ambient = new THREE.AmbientLight(0x9fc7e8, 0.16);
    this.scene.add(this.ambient);

    this.clouds = makeClouds();
    this.scene.add(this.clouds);

    // ---- materials shared by every chunk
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
    this.flowerMaterial = new THREE.MeshBasicMaterial({
      map: atlas,
      transparent: true,
      alphaTest: 0.35,
      side: THREE.DoubleSide,
      fog: true,
    });

    this.worldGroup = new THREE.Group();
    this.scene.add(this.worldGroup);

    // ---- palette scratch for the sunset blend
    this.dayHigh = new THREE.Color(SKY.high);
    this.dayLow = new THREE.Color(SKY.low);
    this.dayFog = new THREE.Color(SKY.fog);
    this.daySun = new THREE.Color(SKY.sun);
    this.duskHigh = new THREE.Color(SKY.sunsetHigh);
    this.duskLow = new THREE.Color(SKY.sunsetLow);
    this.duskFog = new THREE.Color(SKY.sunsetFog);
    this.duskSun = new THREE.Color(SKY.sunsetSun);
    this.ember = new THREE.Color(1, 0.82, 0.72);
    this.scratch = new THREE.Color();
    this.warmth = 0;

    this.resize();
  }

  resize() {
    const width = window.innerWidth;
    const height = Math.max(1, window.innerHeight);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  // integrity 1 = a healthy blue morning; 0 = the island's last orange hour.
  setIntegrity(integrity) {
    const warmth = 1 - Math.max(0, Math.min(1, integrity));
    this.warmth = warmth;

    this.skyUniforms.topColor.value.lerpColors(this.dayHigh, this.duskHigh, warmth * 0.9);
    this.skyUniforms.bottomColor.value.lerpColors(this.dayLow, this.duskLow, warmth * 0.9);
    this.skyUniforms.bottomColor.value.lerp(this.scratch.setRGB(1, 0.82, 0.72), warmth * 0.25);

    this.scene.fog.color.lerpColors(this.dayFog, this.duskFog, warmth * 0.85);
    this.sunLight.color.lerpColors(this.daySun, this.duskSun, warmth);
    this.sunLight.intensity = 1.0 - warmth * 0.3;
    this.hemi.intensity = 0.5 - warmth * 0.18;
    this.sunSprite.material.color.lerpColors(this.daySun, this.duskSun, warmth);
  }

  update(dt, elapsed) {
    this.clouds.rotation.y += dt * 0.006;
    this.clouds.position.y = 12 + Math.sin(elapsed * 0.12) * 1.6;
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }
}
