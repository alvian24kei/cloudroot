// particles.js — chips and rubble.
//
// One THREE.Points object holds the whole field, so debris costs a single draw call.
// Slots form a ring buffer; a dead particle is parked far below the island rather than
// removed, and its colour is dimmed as its life drains so chips fade into the sky.

import * as THREE from '../vendor/three.module.min.js';

const CAPACITY = 1200;
const PARKED_Y = -999;

// A soft round sprite drawn to a canvas: cheaper and softer than a hard square texel.
function makeChipTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 32;
  const g = canvas.getContext('2d');
  const gradient = g.createRadialGradient(16, 16, 2, 16, 16, 16);
  gradient.addColorStop(0, 'rgba(255,255,255,1)');
  gradient.addColorStop(0.55, 'rgba(255,255,255,0.85)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gradient;
  g.fillRect(0, 0, 32, 32);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export class Particles {
  constructor(scene) {
    this.position = new Float32Array(CAPACITY * 3);
    this.color = new Float32Array(CAPACITY * 3);
    this.velocity = new Float32Array(CAPACITY * 3);
    this.life = new Float32Array(CAPACITY);
    this.maxLife = new Float32Array(CAPACITY);
    this.gravity = new Float32Array(CAPACITY);
    this.cursor = 0;

    for (let i = 0; i < CAPACITY; i += 1) this.position[i * 3 + 1] = PARKED_Y;

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(this.position, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(this.color, 3));

    this.points = new THREE.Points(
      geometry,
      new THREE.PointsMaterial({
        size: 0.2,
        vertexColors: true,
        sizeAttenuation: true,
        map: makeChipTexture(),
        transparent: true,
        alphaTest: 0.08,
        depthWrite: false,
      }),
    );
    this.points.frustumCulled = false;
    scene.add(this.points);
  }

  // Emits `count` chips at a point. Every knob has a sane default so callers stay short.
  spawn(x, y, z, color, options = {}) {
    const {
      count = 10,
      speed = 2.6,
      gravity = 16,
      life = 0.9,
      spread = 0.45,
      rise = 1.4,
      rng = Math.random,
    } = options;

    const rgb = new THREE.Color(color);
    for (let n = 0; n < count; n += 1) {
      const i = this.cursor;
      this.cursor = (this.cursor + 1) % CAPACITY;

      this.position[i * 3] = x + (rng() - 0.5) * spread * 2;
      this.position[i * 3 + 1] = y + (rng() - 0.5) * spread * 2;
      this.position[i * 3 + 2] = z + (rng() - 0.5) * spread * 2;

      const angle = rng() * Math.PI * 2;
      const lift = rng() * 0.9;
      const magnitude = speed * (0.4 + rng());
      this.velocity[i * 3] = Math.cos(angle) * Math.cos(lift) * magnitude;
      this.velocity[i * 3 + 1] = rise * rng() + 0.4;
      this.velocity[i * 3 + 2] = Math.sin(angle) * Math.cos(lift) * magnitude;

      this.color[i * 3] = rgb.r;
      this.color[i * 3 + 1] = rgb.g;
      this.color[i * 3 + 2] = rgb.b;

      this.life[i] = life * (0.6 + rng() * 0.7);
      this.maxLife[i] = this.life[i];
      this.gravity[i] = gravity;
    }
    this.touch();
  }

  touch() {
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.attributes.color.needsUpdate = true;
  }

  clear() {
    for (let i = 0; i < CAPACITY; i += 1) {
      this.life[i] = 0;
      this.position[i * 3 + 1] = PARKED_Y;
    }
    this.touch();
  }

  update(dt) {
    let active = false;
    for (let i = 0; i < CAPACITY; i += 1) {
      if (this.life[i] <= 0) continue;
      active = true;
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        this.position[i * 3 + 1] = PARKED_Y;
        continue;
      }

      this.velocity[i * 3 + 1] -= this.gravity[i] * dt;
      this.position[i * 3] += this.velocity[i * 3] * dt;
      this.position[i * 3 + 1] += this.velocity[i * 3 + 1] * dt;
      this.position[i * 3 + 2] += this.velocity[i * 3 + 2] * dt;

      // Dim toward black as the chip dies; the sprite keeps its size and softness.
      const remaining = Math.max(0, this.life[i] / this.maxLife[i]);
      const fade = 1 - dt * (1 - remaining) * 1.5;
      this.color[i * 3] *= fade;
      this.color[i * 3 + 1] *= fade;
      this.color[i * 3 + 2] *= fade;
    }
    if (active) this.touch();
  }
}
