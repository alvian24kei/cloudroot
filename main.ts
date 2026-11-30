// main.ts — hands Cloudroot in.
//
// The game is the game/ folder beside this file: static files, no build step, no network
// request at runtime (three.js is vendored under game/vendor/). This program copies game/
// and screenshots/ into the output directory and writes dossier.json there with make.fun's
// vendored dossier library — the file the judge reads.
//
// Cloudroot in one breath: a first-person voxel island in the sky that comes apart at the
// rim. Exposed ground runs a three-stage fuse, and while you stand on doomed blocks the HUD
// flashes CRUMBLING!. The answer is the glowseed: plant one in turf and five seconds later
// a Root Tree grows, its golden ring showing exactly how much ground it now holds forever.
// Chained crystals build a ×2/×3 multiplier, every fifth shard of a chain detonates for
// bonus shards, one buried Sun Crystal is worth five, a floating Feather grants a double
// jump, and a compass moth points toward the nearest crystal. Twenty-five crystals make
// the island stable; the sky slides into sunset and then night as integrity falls.
//
// Serve it locally with `node serve.ts` and open http://localhost:8080.
// Inside the grader the output directory is /output; locally:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const root = fileURLToPath(new URL('.', import.meta.url));
const target = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(target, { recursive: true });

// Start clean: a stale file from an earlier build must never be handed in.
const gameOut = join(target, 'game');
rmSync(gameOut, { recursive: true, force: true });
cpSync(join(root, 'game'), gameOut, { recursive: true });

const shotOut = join(target, 'screenshots');
mkdirSync(shotOut, { recursive: true });
const shots = join(root, 'screenshots');
if (existsSync(shots)) {
  for (const file of ['1-start.jpg', '2-play.jpg', '3-end.jpg']) {
    const from = join(shots, file);
    if (existsSync(from)) cpSync(from, join(shotOut, file));
  }
}

// These limits mirror the scorer's own gate (reference/gate.json). They do not change what
// is written; they make the dossier refuse an entry the scorer would refuse — more than
// four screenshots or one over 256 KiB, more than 993 files or 48 MiB under game/, or a
// game path longer than 1000 bytes.
writeFileSync(
  join(target, 'dossier.json'),
  buildDossier(target, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  }),
);
