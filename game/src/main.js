// main.js — the page's entry point.
//
// Reads ?seed= and ?shot= from the URL, builds the game, optionally stages one screenshot
// scene, then runs a requestAnimationFrame loop. There is no build step and nothing is
// fetched: every module is local and three.js sits vendored beside the game.
//
// window.__shotReady flips true once a staged scene has drawn a few frames, so the capture
// tool knows the canvas is past its first frame and its textures have been uploaded.

import { Game } from './game.js';
import { stageShot } from './shots.js';
import { WORLD } from './config.js';

const query = new URLSearchParams(window.location.search);
const shot = query.get('shot');
const asked = Number.parseInt(query.get('seed') ?? '', 10);
const seed = Number.isFinite(asked) ? asked : WORLD.seed;

const canvas = document.getElementById('game');
const game = new Game(canvas, { seed, shot });

if (shot) {
  stageShot(game, shot);
  const badge = document.getElementById('shot-badge');
  if (badge) badge.textContent = `shot: ${shot} · seed ${game.seed}`;
}

// Handy from a console, and needed by the capture scripts.
window.__game = game;

window.addEventListener('resize', () => game.view.resize());

let last = performance.now();
let drawn = 0;

function frame(now) {
  // Clamp dt so a backgrounded tab cannot teleport the player across the island.
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;

  game.update(dt);
  game.render();

  drawn += 1;
  if (shot && drawn >= 4) window.__shotReady = true;
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
