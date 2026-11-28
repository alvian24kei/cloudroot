// The player's body: a small AABB that walks, jumps, sprints and falls off the island
// with simple voxel collision, resolved one axis at a time (x, then z, then y).

import { PLAYER } from './config.js';

export class Player {
  constructor(world) {
    this.world = world;
    this.position = { x: 24, y: 24, z: 24 };
    this.velocityY = 0;
    this.onGround = false;
    this.yaw = 0;
    this.pitch = 0;
    this.eyeHeight = 0;
  }

  placeAt(x, y, z) {
    this.position.x = x;
    this.position.y = y;
    this.position.z = z;
    this.velocityY = 0;
  }

  // True when the box at (x, y, z) overlaps any solid voxel.
  collides(x = this.position.x, y = this.position.y, z = this.position.z) {
    const half = PLAYER.half;
    const minX = Math.floor(x - half);
    const maxX = Math.floor(x + half);
    const minY = Math.floor(y);
    const maxY = Math.floor(y + PLAYER.height - 0.001);
    const minZ = Math.floor(z - half);
    const maxZ = Math.floor(z + half);
    for (let by = minY; by <= maxY; by += 1) {
      for (let bz = minZ; bz <= maxZ; bz += 1) {
        for (let bx = minX; bx <= maxX; bx += 1) {
          if (this.world.isSolid(bx, by, bz)) return true;
        }
      }
    }
    return false;
  }

  update(dt, move, jump, sprint) {
    const speed = sprint ? PLAYER.sprint : PLAYER.walk;
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    // Forward is -Z rotated by yaw, matching three.js's camera convention.
    let dx = (-sin * move.forward + cos * move.strafe) * speed * dt;
    let dz = (-cos * move.forward - sin * move.strafe) * speed * dt;

    const targetLength = Math.hypot(dx, dz);
    const maxLength = speed * dt;
    if (targetLength > maxLength && targetLength > 0) {
      dx = (dx / targetLength) * maxLength;
      dz = (dz / targetLength) * maxLength;
    }

    if (jump && this.onGround) {
      this.velocityY = PLAYER.jump;
      this.onGround = false;
    }
    this.velocityY = Math.max(-45, this.velocityY - PLAYER.gravity * dt);

    const startX = this.position.x;
    this.position.x += dx;
    if (this.collides()) this.position.x = startX;

    const startZ = this.position.z;
    this.position.z += dz;
    if (this.collides()) this.position.z = startZ;

    const startY = this.position.y;
    const fall = this.velocityY * dt;
    this.position.y += fall;
    if (this.collides()) {
      this.position.y = startY;
      if (fall < 0) this.onGround = true;
      this.velocityY = 0;
    } else if (fall < 0) {
      this.onGround = false;
    }

    // Standing still on the ground keeps the flag fresh without a jump.
    if (!this.onGround && this.velocityY <= 0) {
      this.onGround = this.collides(this.position.x, this.position.y - 0.05, this.position.z);
    }

    const bob = Math.hypot(dx, dz) > 0.001 && this.onGround ? Math.sin(performance.now() * 0.012) * 0.03 : 0;
    this.eyeHeight += (bob - this.eyeHeight) * Math.min(1, dt * 10);
  }

  eye() {
    return { x: this.position.x, y: this.position.y + PLAYER.eye + this.eyeHeight, z: this.position.z };
  }
}
