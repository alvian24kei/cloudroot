// particles.js — chips, sparks and rubble in one draw call.
//
// All debris lives in a fixed pool drawn as a single THREE.Points. Dead slots are parked
// far below the world instead of being spliced out, and the ring buffer means a busy burst
// simply overwrites the oldest chips.
//
// Each particle keeps its original colour; the visible colour is recomputed from that base
// and the remaining life, so a chip dims smoothly without the colour drifting as it ages.

import * as THREE from '../vendor/three.module.min.js';

const POOL = 1400;
const PARKED = -999;

function chipSprite() {
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 32;
  const ctx = canvas.getContext('2d');
  const disc = ctx.createRadialGradient(16, 16, 1.5, 16, 16, 16);
  disc.addColorStop(0, 'rgba(255,255,255,1)');
  disc.addColorStop(0.5, 'rgba(255,255,255,0.88)');
  disc.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = disc;
  ctx.fillRect(0, 0, 32, 32);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export class Particles {
  constructor(scene) {
    this.pos = new Float32Array(POOL * 3);
    this.col = new Float32Array(POOL * 3);
    this.base = new Float32Array(POOL * 3);
    this.vel = new Float32Array(POOL * 3);
    this.age = new Float32Array(POOL);
    this.ttl = new Float32Array(POOL);
    this.pull = new Float32Array(POOL);
    this.head = 0;

    for (let i = 0; i < POOL; i += 1) this.pos[i * 3 + 1] = PARKED;

    const geometry = new THREE.BufferGeometry();
    const position = new THREE.BufferAttribute(this.pos, 3);
    const color = new THREE.BufferAttribute(this.col, 3);
    position.setUsage(THREE.DynamicDrawUsage);
    color.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('position', position);
    geometry.setAttribute('color', color);

    this.geometry = geometry;
    this.points = new THREE.Points(geometry, new THREE.PointsMaterial({
      size: 0.2,
      vertexColors: true,
      sizeAttenuation: true,
      map: chipSprite(),
      transparent: true,
      alphaTest: 0.08,
      depthWrite: false,
    }));
    this.points.frustumCulled = false;
    scene.add(this.points);
  }

  spawn(x, y, z, colour, settings = {}) {
    const {
      count = 10,
      speed = 2.6,
      gravity = 16,
      life = 0.9,
      spread = 0.45,
      rise = 1.4,
      rng = Math.random,
    } = settings;

    const tint = new THREE.Color(colour);
    for (let n = 0; n < count; n += 1) {
      const i = this.head;
      this.head = (this.head + 1) % POOL;

      this.pos[i * 3] = x + (rng() - 0.5) * spread * 2;
      this.pos[i * 3 + 1] = y + (rng() - 0.5) * spread * 2;
      this.pos[i * 3 + 2] = z + (rng() - 0.5) * spread * 2;

      const heading = rng() * Math.PI * 2;
      const lift = rng() * 0.9;
      const power = speed * (0.4 + rng());
      this.vel[i * 3] = Math.cos(heading) * Math.cos(lift) * power;
      this.vel[i * 3 + 1] = rise * rng() + 0.4;
      this.vel[i * 3 + 2] = Math.sin(heading) * Math.cos(lift) * power;

      this.base[i * 3] = tint.r;
      this.base[i * 3 + 1] = tint.g;
      this.base[i * 3 + 2] = tint.b;
      this.col[i * 3] = tint.r;
      this.col[i * 3 + 1] = tint.g;
      this.col[i * 3 + 2] = tint.b;

      this.ttl[i] = life * (0.6 + rng() * 0.7);
      this.age[i] = 0;
      this.pull[i] = gravity;
    }
    this.geometry.attributes.position.needsUpdate = true;
    this.geometry.attributes.color.needsUpdate = true;
  }

  clear() {
    for (let i = 0; i < POOL; i += 1) {
      this.age[i] = 0;
      this.ttl[i] = 0;
      this.pos[i * 3 + 1] = PARKED;
    }
    this.geometry.attributes.position.needsUpdate = true;
  }

  update(dt) {
    let alive = false;
    for (let i = 0; i < POOL; i += 1) {
      if (this.ttl[i] <= 0) continue;
      this.age[i] += dt;
      const left = 1 - this.age[i] / this.ttl[i];
      if (left <= 0) {
        this.ttl[i] = 0;
        this.pos[i * 3 + 1] = PARKED;
        alive = true;
        continue;
      }
      alive = true;
      this.vel[i * 3 + 1] -= this.pull[i] * dt;
      this.pos[i * 3] += this.vel[i * 3] * dt;
      this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;

      const glow = Math.sqrt(left);
      this.col[i * 3] = this.base[i * 3] * glow;
      this.col[i * 3 + 1] = this.base[i * 3 + 1] * glow;
      this.col[i * 3 + 2] = this.base[i * 3 + 2] * glow;
    }
    if (alive) {
      this.geometry.attributes.position.needsUpdate = true;
      this.geometry.attributes.color.needsUpdate = true;
    }
  }
}
