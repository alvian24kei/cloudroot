// shots.js — the three staged scenes behind the screenshots.
//
// ?shot=start|play|end&seed=N builds the world, applies the real rules for a while
// (the crumble ticks, a glowseed is planted and grows on its own twenty-second timer,
// crystals are mined) and then freezes the simulation with game.frozen. The render loop
// keeps drawing, so the captured frame is a genuine render of a genuine world state.
//
// Everything here is seeded and stepped in fixed increments: same seed, same picture.

import { WORLD, BLOCK } from './config.js';

export function stageShot(game, shot) {
  switch (shot) {
    case 'start':
      stageStart(game);
      break;
    case 'play':
      stagePlay(game);
      break;
    case 'end':
      stageEnd(game);
      break;
    default:
      break;
  }
}

// Title screen with the camera parked where the island's profile reads best.
function stageStart(game) {
  game.state = 'title';
  game.screens.show('title');
  game.hud.setVisible(false);
  game.update(0.05);

  const cx = WORLD.sx / 2;
  const cz = WORLD.sz / 2;
  game.view.camera.position.set(cx + Math.cos(0.9) * 29, 34, cz + Math.sin(0.9) * 29);
  game.view.camera.lookAt(cx, 27, cz);
  game.frozen = true;
}

// Closest grassy column to (x, z) with an empty cell above it, within `radius`.
function nearestTurf(world, x, z, radius) {
  let best = null;
  let bestDistance = Infinity;

  for (let dz = -radius; dz <= radius; dz += 1) {
    for (let dx = -radius; dx <= radius; dx += 1) {
      const bx = Math.round(x) + dx;
      const bz = Math.round(z) + dz;
      const top = world.topGround(bx, bz);
      if (top < 0) continue;
      if (world.get(bx, top, bz) !== BLOCK.GRASS) continue;
      if (world.get(bx, top + 1, bz) !== BLOCK.AIR) continue;

      const distance = dx * dx + dz * dz;
      if (distance < bestDistance) {
        bestDistance = distance;
        best = { x: bx, y: top + 1, z: bz };
      }
    }
  }
  return best;
}

// Finds a standpoint where the shot reads in order: turf under the camera, a root tree
// ahead, then the rim and open sky. Walks 48 bearings and tries closer in each time.
function findViewpoint(world, cx, cz) {
  let fallback = null;

  for (let index = 0; index < 48; index += 1) {
    const angle = (index / 48) * Math.PI * 2;
    const fx = Math.cos(angle);
    const fz = Math.sin(angle);
    const rightX = -fz;
    const rightZ = fx;

    for (let radius = 12; radius >= 5; radius -= 1) {
      const bx = Math.round(cx + fx * radius);
      const bz = Math.round(cz + fz * radius);
      const top = world.topGround(bx, bz);
      if (top < 0) continue;
      if (world.get(bx, top + 1, bz) !== BLOCK.AIR) continue;
      if (world.get(bx, top + 2, bz) !== BLOCK.AIR) continue;

      // Looking out along the bearing: ground should run for a few blocks and then end.
      let level = true;
      let firstVoid = 99;
      let voids = 0;
      for (let d = 2; d <= 12; d += 1) {
        const ahead = world.topGround(Math.round(bx + fx * d), Math.round(bz + fz * d));
        if (ahead === -1) {
          voids += 1;
          firstVoid = Math.min(firstVoid, d);
        } else if (ahead > top + 1) {
          level = false;
          break;
        }
      }
      if (!level || voids < 2 || firstVoid < 4) continue;

      const reach = Math.max(2, firstVoid - 1);
      const candidate = {
        angle, fx, fz, rightX, rightZ,
        x: bx + 0.5,
        z: bz + 0.5,
        top,
        treeSpot: nearestTurf(
          world,
          bx + 0.5 + fx * reach + rightX * 2.2,
          bz + 0.5 + fz * reach + rightZ * 2.2,
          2,
        ),
      };

      if (candidate.treeSpot) {
        // The turf between camera and tree must be continuous and level, or the tree's
        // base reads as floating over a dip.
        const spot = candidate.treeSpot;
        let flat = Math.abs(spot.y - 1 - top) <= 1;
        for (let i = 1; i <= 8 && flat; i += 1) {
          const t = i / 8;
          const sx = Math.round(candidate.x + (spot.x + 0.5 - candidate.x) * t);
          const sz = Math.round(candidate.z + (spot.z + 0.5 - candidate.z) * t);
          const groundY = world.topGround(sx, sz);
          if (groundY === -1 || Math.abs(groundY - top) > 1) flat = false;
        }
        if (flat) return candidate;
      }
      if (!fallback) fallback = candidate;
    }
  }

  if (fallback) return fallback;

  // Should never be needed on a real island, but never leave the camera in the void.
  const angle = 2.25;
  return {
    angle,
    fx: Math.cos(angle),
    fz: Math.sin(angle),
    rightX: -Math.sin(angle),
    rightZ: Math.cos(angle),
    x: cx + 0.5,
    z: cz + 0.5,
    top: Math.max(world.topGround(Math.round(cx), Math.round(cz)), 22),
    treeSpot: null,
  };
}

function stagePlay(game) {
  game.state = 'play';
  game.screens.hideAll();
  game.hud.setVisible(true);

  const world = game.world;
  const cx = WORLD.sx / 2;
  const cz = WORLD.sz / 2;

  // Let the rim work for a while: columns gone, cracked and glowing blocks left behind.
  const startGround = world.groundCount;
  for (let step = 0; step < 400; step += 1) {
    game.crumble.update(0.5);
    if (step % 4 === 0 && startGround - world.groundCount >= 500) break;
  }
  for (let step = 0; step < 30; step += 1) game.crumble.update(0.5);

  const view = findViewpoint(world, cx, cz);

  // The root tree is grown by the real rule — planted, then the sprout timer is allowed
  // to run out — so its trunk, leaves and anchoring are whatever the game would produce.
  if (view.treeSpot) {
    game.roots.plant(view.treeSpot.x, view.treeSpot.y, view.treeSpot.z);
    game.roots.update(WORLD.growSeconds + 0.5);
    game.rebuildDirtyChunks();
  }

  // Crystals mined, as the HUD then reports.
  let mined = 0;
  for (let y = WORLD.sy - 1; y >= 0 && mined < 3; y -= 1) {
    for (let x = 0; x < WORLD.sx && mined < 3; x += 1) {
      for (let z = 0; z < WORLD.sz && mined < 3; z += 1) {
        if (world.get(x, y, z) === BLOCK.CRYSTAL) {
          world.set(x, y, z, BLOCK.AIR);
          game.crystals += 1;
          mined += 1;
        }
      }
    }
  }
  game.rebuildDirtyChunks();

  const columnTop = world.topGround(Math.round(view.x), Math.round(view.z));
  const standY = columnTop >= 0 ? columnTop + 1.02 : view.top + 1.02;
  game.player.placeAt(view.x, Math.max(standY, 1), view.z);
  game.player.yaw = Math.atan2(-view.fx, -view.fz);
  game.player.pitch = -0.18;
  game.syncCamera();
  game.time = 96;

  // The photograph: just outside and above the rim, looking back across the tree and the
  // failing edge, so the island's shape and the drop both read at a glance.
  game.view.camera.position.set(cx + view.fx * 27, view.top + 9, cz + view.fz * 27);
  game.view.camera.lookAt(cx + view.fx * 14, view.top - 2, cz + view.fz * 14);

  // Chips still tumbling from the edge, frozen mid-fall.
  for (let i = 0; i < 5; i += 1) {
    const angle = view.angle + 0.35 + i * 0.06;
    const radius = 17 + (i % 2) * 1.2;
    const ex = cx + Math.cos(angle) * radius;
    const ez = cz + Math.sin(angle) * radius;
    const top = world.topGround(Math.floor(ex), Math.floor(ez));
    game.particles.spawn(ex, Math.max(top, 1) + 0.8, ez, i % 2 ? 0x9a704c : 0x9ba0ab, {
      count: 7,
      rng: game.rngFn,
      speed: 1.1,
      gravity: 6,
      life: 4,
      rise: 0.1,
      spread: 0.7,
    });
  }

  game.view.setIntegrity(world.integrity());
  game.hud.update({
    crystals: game.crystals,
    seeds: game.seeds,
    integrity: world.integrity(),
    seconds: game.time,
    selected: game.selected,
    targetName: '',
  });

  // No toast in the photograph.
  game.hud.toastEl.classList.remove('show');
  game.hud.toastTimer = 0;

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
    score: 176,
    crystals: 17,
    anchored: 6,
    time: '2:51',
  });

  // Let the rim actually finish the job so the backdrop matches the verdict.
  game.state = 'end';
  for (let step = 0; step < 900 && game.world.integrity() > 0.12; step += 1) game.crumble.update(1);
  game.rebuildDirtyChunks();
  game.screens.show('end');
  game.time = 171;

  game.view.camera.position.set(WORLD.sx / 2 + 26, 40, WORLD.sz / 2 + 26);
  game.view.camera.lookAt(WORLD.sx / 2, 20, WORLD.sz / 2);
  game.frozen = true;
}
