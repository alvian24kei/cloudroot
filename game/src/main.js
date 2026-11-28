// main.js — the page's entry point.
//
// Reads ?seed= and ?shot= from the URL, builds the game, optionally stages one of the
// screenshot scenes, then runs a requestAnimationFrame loop. There is no build step and
// nothing is fetched: every module is local and three.js is vendored beside the game.
//
// window.__shotReady is set after a staged scene has drawn a few frames, so a capture
// tool knows the canvas is past its first frame and has its textures uploaded.

import { Game } from './game.js';
import { stageShot } from './shots.js';
import { WORLD } from './config.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const parsedSeed = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isFinite(parsedSeed) ? parsedSeed : WORLD.seed;

const canvas = document.getElementById('game');
const game = new Game(canvas, { seed, shot });

if (shot) {
  stageShot(game, shot);
  const badge = document.getElementById('shot-badge');
  if (badge) badge.textContent = `shot: ${shot} · seed ${game.seed}`;
}

// Handy for poking at the game from a console and for capture scripts.
window.__game = game;

window.addEventListener('resize', () => game.view.resize());

let lastTime = performance.now();
let frames = 0;

function frame(now) {
  // Clamp dt so a tab that was in the background does not teleport the player.
  const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
  lastTime = now;

  game.update(dt);
  game.render();

  frames += 1;
  if (shot && frames >= 4) window.__shotReady = true;
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
