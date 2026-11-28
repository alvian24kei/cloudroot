// Glowseeds and root trees: plant a seed in turf, wait twenty seconds, and a root tree
// grows, anchoring every block around it. Anchored ground never crumbles and glows faintly.

import * as THREE from '../vendor/three.module.min.js';
import { WORLD, BLOCK } from './config.js';

const sproutGeometry = () => new THREE.ConeGeometry(0.22, 0.8, 6);
const seedGeometry = () => new THREE.SphereGeometry(0.16, 8, 6);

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
    this.onGrow = onGrow || (() => {});
    this.sprouts = [];
    this.trees = [];
    this.sproutMaterial = new THREE.MeshBasicMaterial({ color: 0x9ff7e4 });
    this.seedMaterial = new THREE.MeshBasicMaterial({ color: 0xe8ffff });
  }

  canPlant(x, y, z) {
    const w = this.world;
    const below = w.get(x, y - 1, z);
    return (below === BLOCK.GRASS || below === BLOCK.DIRT) && w.get(x, y, z) === BLOCK.AIR;
  }

  makeSproutMesh(x, y, z) {
    const group = new THREE.Group();
    const cone = new THREE.Mesh(sproutGeometry(), this.sproutMaterial);
    cone.position.y = 0.38;
    const seed = new THREE.Mesh(seedGeometry(), this.seedMaterial);
    seed.position.y = 0.12;
    group.add(cone, seed);
    group.position.set(x + 0.5, y, z + 0.5);
    group.scale.setScalar(0.7);
    return group;
  }

  // Plants at the voxel above solid turf and returns the sprout, or null if the spot is wrong.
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
    const w = this.world;
    const height = 3;

    for (let h = 1; h <= height; h += 1) {
      if (w.get(x, y + h, z) === BLOCK.AIR) w.set(x, y + h, z, BLOCK.ROOT);
    }
    for (let dy = 0; dy <= 1; dy += 1) {
      const radius = dy === 1 ? 1 : 2;
      for (let dx = -radius; dx <= radius; dx += 1) {
        for (let dz = -radius; dz <= radius; dz += 1) {
          if (Math.abs(dx) === radius && Math.abs(dz) === radius) continue;
          if (hash3(x + dx, y + dy, z + dz) < 0.18) continue;
          const tx = x + dx;
          const ty = y + height + dy;
          const tz = z + dz;
          if (w.get(tx, ty, tz) === BLOCK.AIR) w.set(tx, ty, tz, BLOCK.LEAVES);
        }
      }
    }

    // Root tendrils lying across the turf, a visible promise that this ground holds.
    const rootGroup = new THREE.Group();
    const rootMaterial = new THREE.MeshLambertMaterial({ color: 0xf0d6a4 });
    const rootBox = new THREE.BoxGeometry(0.16, 0.1, 2.4);
    for (let i = 0; i < 6; i += 1) {
      const angle = (i / 6) * Math.PI * 2 + hash3(x, y, z) * 0.8;
      const tendril = new THREE.Mesh(rootBox, rootMaterial);
      tendril.position.set(x + 0.5 + Math.cos(angle) * 1.2, y - 0.45, z + 0.5 + Math.sin(angle) * 1.2);
      tendril.rotation.y = -angle;
      rootGroup.add(tendril);
    }
    this.scene.add(rootGroup);

    const fresh = w.anchorAround(x + 0.5, y + 0.5, z + 0.5, WORLD.anchorRadius);
    this.trees.push({ x, y, z, group: rootGroup, anchored: fresh });
    if (this.sound) this.sound.grow();
    this.onGrow(fresh, { x, y, z });
  }
}
