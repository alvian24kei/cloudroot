// player.js — the body the camera lives in.
//
// A small axis-aligned box, one unit and a bit tall, resolved against the voxel grid one
// axis at a time: x, then z, then y. That order is what lets you slide along a wall and
// land on a block instead of catching on its corner.

import { PLAYER } from './config.js';

export class Player {
  constructor(world) {
    this.world = world;
    this.position = { x: 24, y: 26, z: 24 };
    this.velocityY = 0;
    this.onGround = false;
    this.yaw = 0;
    this.pitch = 0;
    this.bobTime = 0;   // accumulates only while walking, so the bob is deterministic
    this.bob = 0;       // smoothed vertical eye offset, in blocks
  }

  placeAt(x, y, z) {
    this.position.x = x;
    this.position.y = y;
    this.position.z = z;
    this.velocityY = 0;
    this.onGround = false;
    this.bob = 0;
    this.bobTime = 0;
  }

  // Does the player's box overlap any solid voxel at this position?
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

    // Camera looks down -Z, so forward is that direction rotated by yaw.
    let dx = (-sin * move.forward + cos * move.strafe) * speed * dt;
    let dz = (-cos * move.forward - sin * move.strafe) * speed * dt;

    // Diagonal movement must not be faster than straight movement.
    const length = Math.hypot(dx, dz);
    const limit = speed * dt;
    if (length > limit && length > 0) {
      dx = (dx / length) * limit;
      dz = (dz / length) * limit;
    }

    if (jump && this.onGround) {
      this.velocityY = PLAYER.jump;
      this.onGround = false;
    }
    this.velocityY = Math.max(-45, this.velocityY - PLAYER.gravity * dt);

    const fromX = this.position.x;
    this.position.x += dx;
    if (this.collides()) this.position.x = fromX;

    const fromZ = this.position.z;
    this.position.z += dz;
    if (this.collides()) this.position.z = fromZ;

    const fromY = this.position.y;
    const stepY = this.velocityY * dt;
    this.position.y += stepY;
    if (this.collides()) {
      this.position.y = fromY;
      if (stepY < 0) this.onGround = true;
      this.velocityY = 0;
    } else if (stepY < 0) {
      this.onGround = false;
    }

    // Standing still: probe just below the feet so the flag survives a frame of zero fall.
    if (!this.onGround && this.velocityY <= 0) {
      this.onGround = this.collides(this.position.x, this.position.y - 0.05, this.position.z);
    }

    const walking = Math.hypot(dx, dz) > 0.001 && this.onGround;
    if (walking) this.bobTime += dt;
    const target = walking ? Math.sin(this.bobTime * 11) * 0.03 : 0;
    this.bob += (target - this.bob) * Math.min(1, dt * 10);
  }

  eye() {
    return { x: this.position.x, y: this.position.y + PLAYER.eye + this.bob, z: this.position.z };
  }
}
