// roots.js — glowseeds and the trees they become.
//
// A seed planted in turf waits twenty seconds, then grows: a trunk of living root, a
// cap of leaves, and a ring of tendrils lying across the ground. The tree anchors every
// ground block in a sphere around it. Anchored ground never crumbles, which is the whole
// answer to the island falling apart.

import * as THREE from '../vendor/three.module.min.js';
import { WORLD, BLOCK } from './config.js';

// Shared geometry and materials: a sprout is one cone plus a seed bead, a tree adds
// six tendrils. Built once and reused so planting stays cheap.
const SPROUT_GEOMETRY = new THREE.ConeGeometry(0.22, 0.8, 6);
const SEED_GEOMETRY = new THREE.SphereGeometry(0.16, 8, 6);
const TENDRIL_GEOMETRY = new THREE.BoxGeometry(0.16, 0.1, 2.4);

function hash3(x, y, z) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export class Roots {
  constructor(world, scene, sound, onGrow) {
    this.world = world;
    this.scene = scene;
    this.sound = sound;
    this.onGrow = onGrow ?? (() => {});
    this.sprouts = [];
    this.trees = [];
    this.sproutMaterial = new THREE.MeshBasicMaterial({ color: 0x9ff7e4 });
    this.seedMaterial = new THREE.MeshBasicMaterial({ color: 0xe8ffff });
    this.tendrilMaterial = new THREE.MeshLambertMaterial({ color: 0xf0d6a4 });
  }

  // A seed may only go into the empty cell directly above turf.
  canPlant(x, y, z) {
    const below = this.world.get(x, y - 1, z);
    if (below !== BLOCK.GRASS && below !== BLOCK.DIRT) return false;
    return this.world.get(x, y, z) === BLOCK.AIR;
  }

  makeSproutMesh(x, y, z) {
    const group = new THREE.Group();
    const tip = new THREE.Mesh(SPROUT_GEOMETRY, this.sproutMaterial);
    tip.position.y = 0.38;
    const bead = new THREE.Mesh(SEED_GEOMETRY, this.seedMaterial);
    bead.position.y = 0.12;
    group.add(tip, bead);
    group.position.set(x + 0.5, y, z + 0.5);
    group.scale.setScalar(0.7);
    return group;
  }

  // Plants a seed at the given (empty) voxel and returns the sprout, or null.
  plant(x, y, z) {
    if (!this.canPlant(x, y, z)) return null;
    const sprout = { x, y, z, timer: WORLD.growSeconds, group: this.makeSproutMesh(x, y, z) };
    this.scene.add(sprout.group);
    this.sprouts.push(sprout);
    return sprout;
  }

  update(dt) {
    for (let i = this.sprouts.length - 1; i >= 0; i -= 1) {
      const sprout = this.sprouts[i];
      sprout.timer -= dt;

      // The sprout swells and turns while it waits, so the player can see it is working.
      const progress = 1 - Math.max(0, sprout.timer) / WORLD.growSeconds;
      sprout.group.scale.setScalar(0.7 + progress * 0.8);
      sprout.group.rotation.y += dt * 0.8;

      if (sprout.timer <= 0) {
        this.sprouts.splice(i, 1);
        this.scene.remove(sprout.group);
        this.growNow(sprout);
      }
    }
  }

  growNow(sprout) {
    const { x, y, z } = sprout;
    const world = this.world;
    const trunk = 3;

    for (let h = 1; h <= trunk; h += 1) {
      if (world.get(x, y + h, z) === BLOCK.AIR) world.set(x, y + h, z, BLOCK.ROOT);
    }

    // Two leaf layers: a narrow crown and a wider one under it.
    for (let layer = 0; layer <= 1; layer += 1) {
      const radius = layer === 1 ? 1 : 2;
      const ty = y + trunk + layer;
      for (let dx = -radius; dx <= radius; dx += 1) {
        for (let dz = -radius; dz <= radius; dz += 1) {
          if (Math.abs(dx) === radius && Math.abs(dz) === radius) continue;
          if (hash3(x + dx, y + layer, z + dz) < 0.18) continue;
          if (world.get(x + dx, ty, z + dz) === BLOCK.AIR) world.set(x + dx, ty, z + dz, BLOCK.LEAVES);
        }
      }
    }

    // Tendrils on the turf: a visible claim that this patch of ground will hold.
    const group = new THREE.Group();
    const base = hash3(x, y, z) * 0.8;
    for (let i = 0; i < 6; i += 1) {
      const angle = (i / 6) * Math.PI * 2 + base;
      const tendril = new THREE.Mesh(TENDRIL_GEOMETRY, this.tendrilMaterial);
      tendril.position.set(x + 0.5 + Math.cos(angle) * 1.2, y - 0.45, z + 0.5 + Math.sin(angle) * 1.2);
      tendril.rotation.y = -angle;
      group.add(tendril);
    }
    this.scene.add(group);

    const fresh = world.anchorAround(x + 0.5, y + 0.5, z + 0.5, WORLD.anchorRadius);
    this.trees.push({ x, y, z, group, anchored: fresh });
    if (this.sound) this.sound.grow();
    this.onGrow(fresh, { x, y, z });
  }
}
