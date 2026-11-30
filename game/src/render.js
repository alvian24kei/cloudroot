// render.js — the sky Cloudroot hangs in, and the mood of the hour.
//
// Owns the renderer, the camera, the shared chunk materials and three palettes: clear
// morning, sunset, and a short fall into night. As island integrity drops the sky, fog,
// sun and lights slide from the first toward the second, and under a quarter integrity
// into the third — so the island's health is something the player can see, not only read.
//
// The dome is a gradient sphere; the sun and moon are additive sprites; clouds are a
// drifting belt of boxes far below the rim; stars fade in at nightfall. No asset is ever
// loaded: the block atlas is painted at load.

import * as THREE from '../vendor/three.module.min.js';
import { SKY } from './config.js';
import { createAtlasTexture } from './textures.js';
import { voxelHash } from './random.js';

const DOME_VERTEX = /* glsl */ `
varying vec3 skyRay;
void main() {
  skyRay = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const DOME_FRAGMENT = /* glsl */ `
uniform vec3 high;
uniform vec3 low;
uniform vec3 band;
varying vec3 skyRay;

void main() {
  float height = normalize(skyRay).y;
  float lift = smoothstep(-0.34, 0.6, height);
  vec3 colour = mix(low, high, lift);
  float glow = exp(-pow((height - 0.04) * 4.2, 2.0));
  colour = mix(colour, band, glow * 0.3);
  gl_FragColor = vec4(colour, 1.0);
}
`;

// A round, soft light: the sun, the moon, and the Feather's glow all use this shape.
function softDisc(inner, outer) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const disc = ctx.createRadialGradient(64, 64, 3, 64, 64, 63);
  disc.addColorStop(0, inner);
  disc.addColorStop(0.22, 'rgba(255,246,212,0.92)');
  disc.addColorStop(0.52, 'rgba(255,218,158,0.32)');
  disc.addColorStop(1, outer);
  ctx.fillStyle = disc;
  ctx.fillRect(0, 0, 128, 128);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

// A belt of puffs well under the island: looking over the rim should find weather, not a
// hole in the world.
function weatherBelt() {
  const group = new THREE.Group();
  const material = new THREE.MeshBasicMaterial({
    color: 0xf4faff, transparent: true, opacity: 0.68, fog: true,
  });
  const box = new THREE.BoxGeometry(1, 1, 1);

  for (let cluster = 0; cluster < 20; cluster += 1) {
    const angle = cluster * 0.31 + voxelHash(cluster, 3, 7) * 0.38;
    const spread = 50 + voxelHash(cluster, 0, 1) * 140;
    const cx = Math.cos(angle) * spread;
    const cz = Math.sin(angle) * spread;
    const cy = -12 + voxelHash(cluster, 9, 2) * 8;
    const puffs = 2 + Math.floor(voxelHash(cluster, 5, 5) * 4);

    for (let puff = 0; puff < puffs; puff += 1) {
      const mesh = new THREE.Mesh(box, material);
      mesh.scale.set(
        4 + voxelHash(cluster, puff, 11) * 9,
        1.1 + voxelHash(cluster, puff, 12) * 2,
        4 + voxelHash(cluster, puff, 13) * 8,
      );
      mesh.position.set(
        cx + (voxelHash(cluster, puff, 21) - 0.5) * 15,
        cy + (voxelHash(cluster, puff, 22) - 0.5) * 3,
        cz + (voxelHash(cluster, puff, 23) - 0.5) * 15,
      );
      group.add(mesh);
    }
  }
  return { group, material };
}

function starField() {
  const count = 520;
  const positions = new Float32Array(count * 3);
  for (let star = 0; star < count; star += 1) {
    // Only the upper hemisphere: stars below the horizon would show through the island.
    const theta = voxelHash(star, 1, 2) * Math.PI * 2;
    const y = 0.04 + voxelHash(star, 3, 4) * 0.95;
    const flat = Math.sqrt(1 - y * y);
    positions[star * 3] = Math.cos(theta) * flat * 470;
    positions[star * 3 + 1] = y * 470;
    positions[star * 3 + 2] = Math.sin(theta) * flat * 470;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const material = new THREE.PointsMaterial({
    color: 0xe2ebff,
    size: 2,
    sizeAttenuation: false,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    fog: false,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  return { points, material };
}

export class View {
  constructor(canvas) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(SKY.day.fog, 58, 230);

    this.camera = new THREE.PerspectiveCamera(72, 16 / 9, 0.08, 900);
    this.camera.rotation.order = 'YXZ';

    this.skyUniforms = {
      high: { value: new THREE.Color(SKY.day.top) },
      low: { value: new THREE.Color(SKY.day.bottom) },
      band: { value: new THREE.Color(0xeaf6ff) },
    };
    this.dome = new THREE.Mesh(
      new THREE.SphereGeometry(520, 30, 18),
      new THREE.ShaderMaterial({
        uniforms: this.skyUniforms,
        vertexShader: DOME_VERTEX,
        fragmentShader: DOME_FRAGMENT,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
      }),
    );
    this.dome.frustumCulled = false;
    this.scene.add(this.dome);

    this.sun = new THREE.Sprite(new THREE.SpriteMaterial({
      map: softDisc('rgba(255,255,246,1)', 'rgba(255,198,138,0)'),
      color: SKY.day.sun,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    }));
    this.sun.scale.set(165, 165, 1);
    this.sun.position.set(-215, 168, -238);
    this.scene.add(this.sun);

    this.moon = new THREE.Sprite(new THREE.SpriteMaterial({
      map: softDisc('rgba(248,252,255,1)', 'rgba(180,205,255,0)'),
      color: 0xd6e4ff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    }));
    this.moon.scale.set(92, 92, 1);
    this.moon.position.set(198, 182, 226);
    this.scene.add(this.moon);

    const stars = starField();
    this.stars = stars.points;
    this.starMaterial = stars.material;
    this.scene.add(this.stars);

    this.hemi = new THREE.HemisphereLight(SKY.day.hemiSky, SKY.day.hemiGround, SKY.day.hemi);
    this.scene.add(this.hemi);

    this.key = new THREE.DirectionalLight(0xfff2d6, SKY.day.key);
    this.key.position.set(-55, 110, 40);
    this.scene.add(this.key);

    this.fill = new THREE.AmbientLight(0xa3cbe9, 0.16);
    this.scene.add(this.fill);

    const belt = weatherBelt();
    this.clouds = belt.group;
    this.cloudMaterial = belt.material;
    this.scene.add(this.clouds);

    this.atlas = createAtlasTexture(THREE);

    this.terrainMaterial = new THREE.MeshLambertMaterial({
      map: this.atlas, vertexColors: true,
    });
    this.heldMaterial = new THREE.MeshBasicMaterial({
      vertexColors: true, transparent: true, opacity: 0.2,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    });
    this.dyingMaterial = new THREE.MeshBasicMaterial({
      vertexColors: true, transparent: true, opacity: 0.5,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    });
    this.sunMaterial = new THREE.MeshBasicMaterial({
      vertexColors: true, transparent: true, opacity: 0.24,
      blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, fog: false,
    });
    this.flowerMaterial = new THREE.MeshBasicMaterial({
      map: this.atlas, transparent: true, alphaTest: 0.35,
      side: THREE.DoubleSide, fog: true,
    });

    this.worldGroup = new THREE.Group();
    this.scene.add(this.worldGroup);

    this.palettes = {
      day: {
        top: new THREE.Color(SKY.day.top),
        bottom: new THREE.Color(SKY.day.bottom),
        fog: new THREE.Color(SKY.day.fog),
        sun: new THREE.Color(SKY.day.sun),
        hemiSky: new THREE.Color(SKY.day.hemiSky),
        hemiGround: new THREE.Color(SKY.day.hemiGround),
        cloud: new THREE.Color(0xf2f9ff),
      },
      dusk: {
        top: new THREE.Color(SKY.dusk.top),
        bottom: new THREE.Color(SKY.dusk.bottom),
        fog: new THREE.Color(SKY.dusk.fog),
        sun: new THREE.Color(SKY.dusk.sun),
        hemiSky: new THREE.Color(SKY.dusk.hemiSky),
        hemiGround: new THREE.Color(SKY.dusk.hemiGround),
        cloud: new THREE.Color(0xffb98c),
      },
      night: {
        top: new THREE.Color(SKY.night.top),
        bottom: new THREE.Color(SKY.night.bottom),
        fog: new THREE.Color(SKY.night.fog),
        sun: new THREE.Color(SKY.night.sun),
        hemiSky: new THREE.Color(SKY.night.hemiSky),
        hemiGround: new THREE.Color(SKY.night.hemiGround),
        cloud: new THREE.Color(0x5c6a92),
      },
    };

    // Reusable colour slots: setIntegrity runs every frame, and creating nine THREE.Color
    // objects per frame is garbage the renderer does not need.
    this.mixed = {
      top: new THREE.Color(), bottom: new THREE.Color(), fog: new THREE.Color(),
      sun: new THREE.Color(), hemiSky: new THREE.Color(), hemiGround: new THREE.Color(),
      cloud: new THREE.Color(),
    };
    this.lastIntegrity = -2;
    this.mood = 0;
    this.night = 0;
    this.resize();
  }

  resize() {
    const width = Math.max(1, window.innerWidth);
    const height = Math.max(1, window.innerHeight);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  // Blend one named colour from morning through sunset into night, in place.
  mix(key, duskWeight, nightWeight) {
    const { day, dusk, night } = this.palettes;
    return this.mixed[key].copy(day[key])
      .lerp(dusk[key], duskWeight)
      .lerp(night[key], nightWeight);
  }

  // integrity: 1 is a clear morning, 0 is the island's last hour under stars.
  setIntegrity(integrity) {
    const clamped = Math.max(0, Math.min(1, integrity));
    // Integrity is a ratio of thousands of blocks, so most frames change nothing.
    if (Math.abs(clamped - this.lastIntegrity) < 0.0015) return;
    this.lastIntegrity = clamped;

    const wear = 1 - clamped;
    const duskWeight = Math.min(1, wear / 0.66);
    const nightWeight = Math.max(0, Math.min(1, (wear - 0.7) / 0.3));
    this.mood = wear;
    this.night = nightWeight;

    const top = this.mix('top', duskWeight, nightWeight);
    const bottom = this.mix('bottom', duskWeight, nightWeight);
    const fog = this.mix('fog', duskWeight, nightWeight);
    const sun = this.mix('sun', duskWeight, nightWeight);
    const hemiSky = this.mix('hemiSky', duskWeight, nightWeight);
    const hemiGround = this.mix('hemiGround', duskWeight, nightWeight);
    const cloud = this.mix('cloud', duskWeight, nightWeight);

    this.skyUniforms.high.value.copy(top);
    this.skyUniforms.low.value.copy(bottom);
    this.skyUniforms.band.value.copy(sun);

    this.scene.fog.color.copy(fog);
    this.scene.fog.near = 58 - nightWeight * 22;
    this.scene.fog.far = 230 - nightWeight * 70;

    this.key.color.copy(sun);
    this.key.intensity = 1.0 - duskWeight * 0.26 - nightWeight * 0.4;
    this.hemi.color.copy(hemiSky);
    this.hemi.groundColor.copy(hemiGround);
    this.hemi.intensity = 0.52 - duskWeight * 0.18 - nightWeight * 0.14;
    this.sun.material.color.copy(sun);
    this.sun.material.opacity = 1 - nightWeight * 0.9;
    this.cloudMaterial.color.copy(cloud);
    this.cloudMaterial.opacity = 0.68 - nightWeight * 0.24;

    this.starMaterial.opacity = nightWeight * 0.95;
    this.stars.visible = nightWeight > 0.01;
    this.moon.material.opacity = nightWeight * 0.9;
  }

  tick(dt, time) {
    this.clouds.rotation.y += dt * 0.006;
    this.clouds.position.y = 13 + Math.sin(time * 0.1) * 1.9;
    // A slow heartbeat on the ember shells, so dying ground reads as alive.
    this.dyingMaterial.opacity = 0.5 + Math.sin(time * 5.2) * 0.13;
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }
}
