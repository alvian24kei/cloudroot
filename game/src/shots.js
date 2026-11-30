// shots.js — the three staged scenes behind the screenshots.
//
// ?shot=start|play|end builds the real world and then lets the real rules run for a while:
// the decay eats the rim, a glowseed is planted and grows on its timer, crystals are dug
// out. The simulation is then frozen with game.frozen; the render loop keeps drawing, so
// every captured frame is a genuine render of a genuine world state.
//
// Everything is seeded and stepped in fixed increments, so one seed always gives the same
// picture.

import { WORLD, BLOCK, RULES } from './config.js';

export function stageShot(game, shot) {
  if (shot === 'start') stageStart(game);
  else if (shot === 'play') stagePlay(game);
  else if (shot === 'end') stageEnd(game);
}

function stageStart(game) {
  game.state = 'title';
  game.screens.show('title');
  game.hud.setVisible(false);
  game.update(0.05);

  const mx = WORLD.sx / 2;
  const mz = WORLD.sz / 2;
  game.view.camera.position.set(mx + Math.cos(0.9) * 27, 31, mz + Math.sin(0.9) * 27);
  game.view.camera.lookAt(mx, 24.5, mz);
  game.frozen = true;
}

// The closest bare turf cell to (x, z) inside radius, or null.
function turfNear(world, x, z, radius) {
  let found = null;
  let closest = Infinity;
  for (let dz = -radius; dz <= radius; dz += 1) {
    for (let dx = -radius; dx <= radius; dx += 1) {
      const bx = Math.round(x) + dx;
      const bz = Math.round(z) + dz;
      const top = world.topGround(bx, bz);
      if (top < 0) continue;
      if (world.get(bx, top, bz) !== BLOCK.GRASS) continue;
      if (world.get(bx, top + 1, bz) !== BLOCK.AIR) continue;
      if (world.get(bx, top + 2, bz) !== BLOCK.AIR) continue;
      const gap = dx * dx + dz * dz;
      if (gap < closest) {
        closest = gap;
        found = { x: bx, y: top + 1, z: bz };
      }
    }
  }
  return found;
}

// Find a standpoint where the picture reads in order: level turf underfoot, a flat run to
// a tree spot, then the rim and open sky.
function chooseView(world, mx, mz) {
  let backup = null;

  for (let index = 0; index < 48; index += 1) {
    const angle = (index / 48) * Math.PI * 2;
    const fx = Math.cos(angle);
    const fz = Math.sin(angle);
    const rx = -fz;
    const rz = fx;

    for (let radius = 12; radius >= 5; radius -= 1) {
      const bx = Math.round(mx + fx * radius);
      const bz = Math.round(mz + fz * radius);
      const top = world.topGround(bx, bz);
      if (top < 0) continue;
      if (world.get(bx, top + 1, bz) !== BLOCK.AIR) continue;
      if (world.get(bx, top + 2, bz) !== BLOCK.AIR) continue;

      let level = true;
      let voids = 0;
      let firstVoid = 99;
      for (let step = 2; step <= 12; step += 1) {
        const ahead = world.topGround(Math.round(bx + fx * step), Math.round(bz + fz * step));
        if (ahead === -1) {
          voids += 1;
          firstVoid = Math.min(firstVoid, step);
        } else if (ahead > top + 1) {
          level = false;
          break;
        }
      }
      if (!level || voids < 2 || firstVoid < 4) continue;

      const reach = Math.max(2, firstVoid - 1);
      const candidate = {
        angle, fx, fz, rx, rz,
        x: bx + 0.5, z: bz + 0.5, top,
        treeSpot: turfNear(
          world,
          bx + 0.5 + fx * reach + rx * 2.2,
          bz + 0.5 + fz * reach + rz * 2.2,
          2,
        ),
      };

      if (candidate.treeSpot) {
        // Turf between the camera and the tree must stay level, or the trunk reads as
        // floating over a dip.
        const spot = candidate.treeSpot;
        let flat = Math.abs(spot.y - 1 - top) <= 1;
        for (let i = 1; i <= 8 && flat; i += 1) {
          const t = i / 8;
          const sx = Math.round(candidate.x + (spot.x + 0.5 - candidate.x) * t);
          const sz = Math.round(candidate.z + (spot.z + 0.5 - candidate.z) * t);
          const ground = world.topGround(sx, sz);
          if (ground === -1 || Math.abs(ground - top) > 1) flat = false;
        }
        if (flat) return candidate;
      }
      if (!backup) backup = candidate;
    }
  }

  if (backup) return backup;
  return {
    angle: 2.25, fx: Math.cos(2.25), fz: Math.sin(2.25),
    rx: -Math.sin(2.25), rz: Math.cos(2.25),
    x: mx + 0.5, z: mz + 0.5,
    top: Math.max(world.topGround(Math.round(mx), Math.round(mz)), 22),
    treeSpot: null,
  };
}

function stagePlay(game) {
  game.state = 'play';
  game.screens.hideAll();
  game.hud.setVisible(true);

  const world = game.world;
  const mx = WORLD.sx / 2;
  const mz = WORLD.sz / 2;

  // Let the rim work: some columns gone, some cracked, some burning.
  const groundAtStart = world.groundCount;
  for (let step = 0; step < 240; step += 1) {
    game.crumble.update(0.5);
    if (step % 4 === 0 && groundAtStart - world.groundCount >= 420) break;
  }
  for (let step = 0; step < 24; step += 1) game.crumble.update(0.5);

  const view = chooseView(world, mx, mz);

  // The tree is grown by the real rule: planted, then its timer is allowed to finish.
  if (view.treeSpot) {
    game.roots.plant(view.treeSpot.x, view.treeSpot.y, view.treeSpot.z);
    game.roots.update(RULES.growSeconds + 0.5);
  }

  // A few crystals already dug, as the HUD reports.
  let mined = 0;
  for (let y = WORLD.sy - 1; y >= 0 && mined < 4; y -= 1) {
    for (let x = 0; x < WORLD.sx && mined < 4; x += 1) {
      for (let z = 0; z < WORLD.sz && mined < 4; z += 1) {
        if (world.get(x, y, z) !== BLOCK.CRYSTAL) continue;
        world.set(x, y, z, BLOCK.AIR);
        game.crystals += 1;
        mined += 1;
      }
    }
  }
  game.rebuildDirtyTiles();

  // Stand on the most endangered column near the viewpoint, so the warning and the ember
  // shells are both real consequences of the rules.
  let threatened = null;
  let heat = 0;
  for (const candidate of game.crumble.candidates.values()) {
    const dx = candidate.x - view.x;
    const dz = candidate.z - view.z;
    if (dx * dx + dz * dz > 110) continue;
    const ratio = candidate.t / candidate.total;
    if (ratio > heat) {
      heat = ratio;
      threatened = candidate;
    }
  }

  if (threatened) {
    game.player.placeAt(threatened.x + 0.5, threatened.y + 1.02, threatened.z + 0.5);
  } else {
    const top = world.topGround(Math.round(view.x), Math.round(view.z));
    game.player.placeAt(view.x, Math.max(top + 1.02, 1), view.z);
  }
  game.player.yaw = Math.atan2(-view.fx, -view.fz);
  game.player.pitch = -0.18;
  game.syncCamera();

  game.danger = game.groundThreat();
  game.time = 104;
  game.combo = 3;
  game.multiplier = 3;
  game.comboTimer = 4.4;
  game.doubleJump = 12;
  game.points = 540;
  game.anchored = game.roots.trees.reduce((total, tree) => total + tree.anchored, 0);
  game.surgeClock = 0;
  game.mothHint = 'moth points north-east · crystal 18 blocks';

  // The photograph: just outside and above the rim, looking back across the tree and the
  // failing edge, so the island's shape and the drop both read at a glance.
  game.view.camera.position.set(mx + view.fx * 25, view.top + 7, mz + view.fz * 25);
  game.view.camera.lookAt(mx + view.fx * 12, view.top - 3, mz + view.fz * 12);

  // Chips still tumbling from the edge, frozen in mid-fall.
  for (let i = 0; i < 6; i += 1) {
    const angle = view.angle + 0.35 + i * 0.05;
    const radius = 17 + (i % 2) * 1.2;
    const ex = mx + Math.cos(angle) * radius;
    const ez = mz + Math.sin(angle) * radius;
    const top = world.topGround(Math.floor(ex), Math.floor(ez));
    game.particles.spawn(ex, Math.max(top, 1) + 0.8, ez, i % 2 ? 0x9a704c : 0x9ba0ab, {
      count: 7, rng: game.rngFn, speed: 1.1, gravity: 6,
      life: 4, rise: 0.1, spread: 0.7,
    });
  }

  game.view.setIntegrity(world.integrity());
  game.hud.update({
    crystals: game.crystals,
    seeds: game.seeds,
    held: game.anchored,
    integrity: world.integrity(),
    seconds: game.time,
    selected: game.selected,
    targetName: '',
    score: game.score(),
    multiplier: game.multiplier,
    comboTimer: game.comboTimer,
    feather: game.doubleJump,
    danger: game.danger,
    mothHint: game.mothHint,
    surge: 0,
  });

  // No toast in the photograph.
  game.hud.el.toast.classList.remove('show');
  game.hud.toastClock = 0;

  const hit = game.raycast();
  if (hit) {
    game.highlight.visible = true;
    game.highlight.position.set(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5);
  }
  game.frozen = true;
}

function stageEnd(game) {
  game.hud.setVisible(false);
  game.screens.fillEnd({
    title: 'The island is gone',
    reason: 'The rim ate the last block.',
    score: 1730,
    crystals: 19,
    anchored: 46,
    time: '3:12',
  });

  // Let the rim take most of the island, so the backdrop matches the verdict and the
  // sunset carries the mood of the last hour — but leave a broken shape to look at, not a
  // single dark pillar.
  game.state = 'end';
  for (let step = 0; step < 900 && game.world.integrity() > 0.46; step += 1) {
    game.crumble.update(1);
  }
  game.rebuildDirtyTiles();
  game.view.setIntegrity(game.world.integrity());
  game.screens.show('end');
  game.time = 192;

  game.view.camera.position.set(WORLD.sx / 2 + 21, 32, WORLD.sz / 2 + 21);
  game.view.camera.lookAt(WORLD.sx / 2, 21, WORLD.sz / 2);
  game.frozen = true;
}
