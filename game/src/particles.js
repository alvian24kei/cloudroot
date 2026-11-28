// A pooled particle field: chips fly when a block is mined and rubble falls away when the
// edge crumbles. One Points object keeps it to a single draw call.
// Slots are a fixed ring buffer; a dead particle is parked at y = -999, below the island.

import * as THREE from '../vendor/three.module.min.js';

const MAX = 1200;

export class Particles {
  constructor(scene) {
    this.positions = new Float32Array(MAX * 3);
    this.colors = new Float32Array(MAX * 3);
    this.velocities = new Float32Array(MAX * 3);
    this.life = new Float32Array(MAX);
    this.maxLife = new Float32Array(MAX);
    this.gravity = new Float32Array(MAX);
    this.cursor = 0;

    for (let i = 0; i < MAX; i += 1) this.positions[i * 3 + 1] = -999;

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(this.colors, 3));

    // A soft square chip sprite keeps the debris readable without a texture file.
    const sprite = document.createElement('canvas');
    sprite.width = 32;
    sprite.height = 32;
    const g = sprite.getContext('2d');
    const gradient = g.createRadialGradient(16, 16, 2, 16, 16, 16);
    gradient.addColorStop(0, 'rgba(255,255,255,1)');
    gradient.addColorStop(0.55, 'rgba(255,255,255,0.85)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gradient;
    g.fillRect(0, 0, 32, 32);
    const spriteTexture = new THREE.CanvasTexture(sprite);
    spriteTexture.colorSpace = THREE.SRGBColorSpace;

    this.points = new THREE.Points(
      geometry,
      new THREE.PointsMaterial({
        size: 0.2,
        vertexColors: true,
        sizeAttenuation: true,
        map: spriteTexture,
        transparent: true,
        alphaTest: 0.08,
        depthWrite: false,
      }),
    );
    this.points.frustumCulled = false;
    scene.add(this.points);
  }

  spawn(x, y, z, color, { count = 10, speed = 2.6, gravity = 16, life = 0.9, spread = 0.45, rise = 1.4, rng = Math.random } = {}) {
    const c = new THREE.Color(color);
    for (let n = 0; n < count; n += 1) {
      const i = this.cursor;
      this.cursor = (this.cursor + 1) % MAX;
      this.positions[i * 3] = x + (rng() - 0.5) * spread * 2;
      this.positions[i * 3 + 1] = y + (rng() - 0.5) * spread * 2;
      this.positions[i * 3 + 2] = z + (rng() - 0.5) * spread * 2;
      const theta = rng() * Math.PI * 2;
      const phi = rng() * 0.9;
      const s = speed * (0.4 + rng());
      this.velocities[i * 3] = Math.cos(theta) * Math.cos(phi) * s;
      this.velocities[i * 3 + 1] = rise * rng() + 0.4;
      this.velocities[i * 3 + 2] = Math.sin(theta) * Math.cos(phi) * s;
      this.colors[i * 3] = c.r;
      this.colors[i * 3 + 1] = c.g;
      this.colors[i * 3 + 2] = c.b;
      this.life[i] = life * (0.6 + rng() * 0.7);
      this.maxLife[i] = this.life[i];
      this.gravity[i] = gravity;
    }
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.attributes.color.needsUpdate = true;
  }

  clear() {
    for (let i = 0; i < MAX; i += 1) {
      this.life[i] = 0;
      this.positions[i * 3 + 1] = -999;
    }
    this.points.geometry.attributes.position.needsUpdate = true;
  }

  update(dt) {
    let active = false;
    for (let i = 0; i < MAX; i += 1) {
      if (this.life[i] <= 0) continue;
      active = true;
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        this.positions[i * 3 + 1] = -999;
        continue;
      }
      this.velocities[i * 3 + 1] -= this.gravity[i] * dt;
      this.positions[i * 3] += this.velocities[i * 3] * dt;
      this.positions[i * 3 + 1] += this.velocities[i * 3 + 1] * dt;
      this.positions[i * 3 + 2] += this.velocities[i * 3 + 2] * dt;
      // Fade by shrinking the colour toward the sky, cheap but readable.
      const k = Math.max(0, this.life[i] / this.maxLife[i]);
      this.colors[i * 3] *= 1 - dt * (1 - k) * 1.5;
      this.colors[i * 3 + 1] *= 1 - dt * (1 - k) * 1.5;
      this.colors[i * 3 + 2] *= 1 - dt * (1 - k) * 1.5;
    }
    if (active) {
      this.points.geometry.attributes.position.needsUpdate = true;
      this.points.geometry.attributes.color.needsUpdate = true;
    }
  }
}
