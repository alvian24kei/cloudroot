// main.ts — hands Cloudroot in.
//
// The game is the game/ folder beside this file: static files, no build step, no network
// request at runtime (three.js is vendored in game/vendor/). This program copies game/ and
// screenshots/ into the output directory and writes dossier.json there with make.fun's
// vendored dossier library, which is what the judge reads.
//
// What Cloudroot is, in one breath: a first-person voxel island in the sky that comes
// apart at the rim. Ground near the edge counts down through cracks, then a warning glow,
// then the column drops away. The answer is the glowseed: plant one in turf, wait twenty
// seconds, and a root tree grows and anchors the ground around it. Twenty-five crystals
// stabilise the island. Falling off, or an integrity of 0%, ends the run.
//
// Serve it locally with `node serve.ts` and open http://localhost:8080.
// Inside the grader's container the output directory is /output; locally:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });

mkdirSync(join(out, 'screenshots'), { recursive: true });
const shots = join(here, 'screenshots');
if (existsSync(shots)) cpSync(shots, join(out, 'screenshots'), { recursive: true });

// Limits mirror the scorer's own gate (reference/gate.json): they do not change what is
// written, they make the dossier refuse an entry the scorer would refuse — more than four
// screenshots or one over 256 KiB, more than 993 files or 48 MiB under game/, or a game
// path longer than 1000 bytes.
writeFileSync(
  join(out, 'dossier.json'),
  buildDossier(out, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  }),
);
