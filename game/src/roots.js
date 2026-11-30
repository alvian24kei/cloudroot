// roots.js — glowseeds and the Root Trees they become.
//
// A seed planted in turf waits five seconds, then grows: a trunk of living root, two
// canopy layers, a ring of tendrils on the ground, and — the point of the whole game — a
// golden ring showing exactly how much ground the tree claims. Claimed ground never
// crumbles.
//
// While a seed waits, its ring widens from a seed's width out to the tree's full reach, so
// the player can see the area they are about to save before it is saved.

import * as THREE from '../vendor/three.module.min.js';
import { WORLD, BLOCK, RULES } from './config.js';

// Reach of a grown tree's ring where the anchor sphere meets the turf plane.
export const RING_REACH = Math.sqrt(Math.max(1, RULES.holdRadius ** 2 - 1));

const SPROUT_SHAPE = new THREE.ConeGeometry(0.22, 0.8, 6);
const BEAD_SHAPE = new THREE.SphereGeometry(0.16, 8, 6);
const TENDRIL_SHAPE = new THREE.BoxGeometry(0.16, 0.1, 2.4);
const RING_SHAPE = new THREE.RingGeometry(0.86, 1, 56);

// Stable scatter for canopy holes and tendril rotation.
function scatter(x, y, z) {
  let h = Math.imul(x + 7, 374761393) ^ Math.imul(y + 3, 668265263) ^ Math.imul(z + 11, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export class Roots {
  constructor(world, scene, sound, onGrown) {
    this.world = world;
    this.scene = scene;
    this.sound = sound;
    this.onGrown = onGrown ?? (() => {});
    this.sprouts = [];
    this.trees = [];
    this.clock = 0;

    this.sproutMaterial = new THREE.MeshBasicMaterial({ color: 0x9ff7e4 });
    this.beadMaterial = new THREE.MeshBasicMaterial({ color: 0xeaffff });
    this.tendrilMaterial = new THREE.MeshLambertMaterial({ color: 0xf0d6a4 });
    this.ringMaterial = new THREE.MeshBasicMaterial({
      color: 0xffd479,
      transparent: true,
      opacity: 0.5,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
  }

  // A seed goes only into the empty cell directly above turf.
  canPlant(x, y, z) {
    const below = this.world.get(x, y - 1, z);
    if (below !== BLOCK.GRASS && below !== BLOCK.DIRT) return false;
    return this.world.get(x, y, z) === BLOCK.AIR;
  }

  makeSprout(x, y, z) {
    const group = new THREE.Group();
    const tip = new THREE.Mesh(SPROUT_SHAPE, this.sproutMaterial);
    tip.position.y = 0.38;
    const bead = new THREE.Mesh(BEAD_SHAPE, this.beadMaterial);
    bead.position.y = 0.12;
    group.add(tip, bead);
    group.position.set(x + 0.5, y, z + 0.5);
    group.scale.setScalar(0.7);
    return group;
  }

  makeRing(x, y, z, reach = RING_REACH) {
    const ring = new THREE.Mesh(RING_SHAPE, this.ringMaterial);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x + 0.5, y + 0.035, z + 0.5);
    ring.scale.setScalar(reach);
    return ring;
  }

  // Plant at an empty voxel. Returns the sprout record, or null when that voxel is not
  // bare turf.
  plant(x, y, z) {
    if (!this.canPlant(x, y, z)) return null;
    const sprout = {
      x, y, z,
      timer: RULES.growSeconds,
      group: this.makeSprout(x, y, z),
      ring: this.makeRing(x, y, z, RING_REACH * 0.18),
    };
    this.scene.add(sprout.group, sprout.ring);
    this.sprouts.push(sprout);
    return sprout;
  }

  update(dt) {
    this.clock += dt;
    this.ringMaterial.opacity = 0.5 + Math.sin(this.clock * 2.4) * 0.1;

    for (let i = this.sprouts.length - 1; i >= 0; i -= 1) {
      const sprout = this.sprouts[i];
      sprout.timer -= dt;

      // The sprout swells and turns while it waits; its ring widens to the tree's reach.
      const progress = 1 - Math.max(0, sprout.timer) / RULES.growSeconds;
      sprout.group.scale.setScalar(0.7 + progress * 0.85);
      sprout.group.rotation.y += dt * (0.8 + progress * 2.4);
      sprout.ring.scale.setScalar(RING_REACH * (0.18 + progress * 0.82));

      if (sprout.timer <= 0) {
        this.sprouts.splice(i, 1);
        this.scene.remove(sprout.group, sprout.ring);
        this.growNow(sprout);
      }
    }
  }

  // The moment of growth: trunk, canopy, tendrils, ring, and the anchor sphere.
  growNow(sprout) {
    const { x, y, z } = sprout;
    const world = this.world;
    const trunk = 3;

    for (let height = 1; height <= trunk; height += 1) {
      if (world.get(x, y + height, z) === BLOCK.AIR) world.set(x, y + height, z, BLOCK.ROOT);
    }

    // Two canopy layers: a wide skirt under a narrow crown.
    for (let layer = 0; layer < 2; layer += 1) {
      const radius = layer === 0 ? 2 : 1;
      const canopyY = y + trunk + layer;
      for (let dx = -radius; dx <= radius; dx += 1) {
        for (let dz = -radius; dz <= radius; dz += 1) {
          if (Math.abs(dx) === radius && Math.abs(dz) === radius) continue;
          if (scatter(x + dx, layer, z + dz) < 0.18) continue;
          if (world.get(x + dx, canopyY, z + dz) !== BLOCK.AIR) continue;
          world.set(x + dx, canopyY, z + dz, BLOCK.LEAF);
        }
      }
    }

    // Tendrils plus the golden ring: the tree's visible claim on the ground.
    const group = new THREE.Group();
    const twist = scatter(x, y, z) * 0.8;
    for (let tendril = 0; tendril < 6; tendril += 1) {
      const angle = (tendril / 6) * Math.PI * 2 + twist;
      const mesh = new THREE.Mesh(TENDRIL_SHAPE, this.tendrilMaterial);
      mesh.position.set(
        x + 0.5 + Math.cos(angle) * 1.2,
        y - 0.44,
        z + 0.5 + Math.sin(angle) * 1.2,
      );
      mesh.rotation.y = -angle;
      group.add(mesh);
    }
    const ring = this.makeRing(x, y - 1, z);
    group.add(ring);
    this.scene.add(group);

    const fresh = world.anchorAround(x + 0.5, y + 0.5, z + 0.5, RULES.holdRadius);
    this.trees.push({ x, y, z, group, ring, anchored: fresh });
    if (this.sound) this.sound.grow();
    this.onGrown(fresh, { x, y, z });
  }
}
