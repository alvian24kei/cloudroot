// player.js — the body the camera rides in.
//
// A small axis-aligned box resolved against the voxel grid one axis at a time: x, then z,
// then y. Resolving separately is what lets the player slide along a wall instead of
// snagging on its corner, and land on a block rather than through it.
//
// The Feather's grace lives here too: while it lasts one extra jump may be spent in
// mid-air, and touching ground refills the allowance.

import { PLAYER } from './config.js';

export class Player {
  constructor(world) {
    this.world = world;
    this.position = { x: 24, y: 26, z: 24 };
    this.velocityY = 0;
    this.onGround = false;
    this.justLanded = false;
    this.airJumps = 1;
    this.yaw = 0;
    this.pitch = 0;
    this.stepTime = 0;
    this.bob = 0;
  }

  placeAt(x, y, z) {
    this.position.x = x;
    this.position.y = y;
    this.position.z = z;
    this.velocityY = 0;
    this.onGround = false;
    this.justLanded = false;
    this.airJumps = 1;
    this.bob = 0;
    this.stepTime = 0;
  }

  // Does the box overlap a solid voxel at this position?
  collides(x = this.position.x, y = this.position.y, z = this.position.z) {
    const half = PLAYER.half;
    const x0 = Math.floor(x - half);
    const x1 = Math.floor(x + half);
    const y0 = Math.floor(y);
    const y1 = Math.floor(y + PLAYER.height - 0.001);
    const z0 = Math.floor(z - half);
    const z1 = Math.floor(z + half);

    for (let by = y0; by <= y1; by += 1) {
      for (let bz = z0; bz <= z1; bz += 1) {
        for (let bx = x0; bx <= x1; bx += 1) {
          if (this.world.solid(bx, by, bz)) return true;
        }
      }
    }
    return false;
  }

  // Returns true on the frame a mid-air Feather jump was spent.
  update(dt, move, jumpHeld, sprint, airJumpReady = false, jumpPressed = false) {
    const pace = sprint ? PLAYER.sprint : PLAYER.walk;
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);

    // The camera looks down -Z; forward is that direction rotated by yaw.
    let dx = (-sin * move.forward + cos * move.strafe) * pace * dt;
    let dz = (-cos * move.forward - sin * move.strafe) * pace * dt;
    const travel = Math.hypot(dx, dz);
    const cap = pace * dt;
    if (travel > cap) {
      dx = (dx / travel) * cap;
      dz = (dz / travel) * cap;
    }

    this.justLanded = false;
    let spentAirJump = false;
    if (this.onGround) this.airJumps = 1;

    if (this.onGround && jumpHeld) {
      this.velocityY = PLAYER.jump;
      this.onGround = false;
    } else if (!this.onGround && airJumpReady && jumpPressed && this.airJumps > 0) {
      this.velocityY = PLAYER.jump * 0.95;
      this.airJumps -= 1;
      spentAirJump = true;
    }

    this.velocityY = Math.max(-45, this.velocityY - PLAYER.gravity * dt);

    const beforeX = this.position.x;
    this.position.x += dx;
    if (this.collides()) this.position.x = beforeX;

    const beforeZ = this.position.z;
    this.position.z += dz;
    if (this.collides()) this.position.z = beforeZ;

    const beforeY = this.position.y;
    const drop = this.velocityY * dt;
    this.position.y += drop;
    if (this.collides()) {
      this.position.y = beforeY;
      if (drop < 0) {
        this.onGround = true;
        this.justLanded = true;
        this.airJumps = 1;
      }
      this.velocityY = 0;
    } else if (drop < 0) {
      this.onGround = false;
    }

    // Standing still: probe just under the feet, so the flag survives a frame with no fall.
    if (!this.onGround && this.velocityY <= 0) {
      this.onGround = this.collides(this.position.x, this.position.y - 0.05, this.position.z);
      if (this.onGround) this.airJumps = 1;
    }

    const striding = Math.hypot(dx, dz) > 0.001 && this.onGround;
    if (striding) this.stepTime += dt;
    const target = striding ? Math.sin(this.stepTime * 11) * 0.03 : 0;
    this.bob += (target - this.bob) * Math.min(1, dt * 10);

    return spentAirJump;
  }

  eye() {
    return {
      x: this.position.x,
      y: this.position.y + PLAYER.eye + this.bob,
      z: this.position.z,
    };
  }
}
