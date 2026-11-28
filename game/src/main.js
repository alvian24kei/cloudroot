// Entry point: builds the game, stages a screenshot scene when the URL asks for one,
// and drives the render loop. No network, no build step.
// window.__shotReady turns true once a staged shot has drawn a few frames, so the
// headless capture knows the canvas is past its first (untextured) frame.

import { Game } from './game.js';
import { stageShot } from './shots.js';
import { WORLD } from './config.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seed = Number.parseInt(params.get('seed') ?? '', 10);

const canvas = document.getElementById('game');
const game = new Game(canvas, { seed: Number.isFinite(seed) ? seed : WORLD.seed, shot });

if (shot) {
  stageShot(game, shot);
  document.getElementById('shot-badge').textContent = `shot: ${shot} · seed ${game.seed}`;
}

window.__game = game;

let last = performance.now();
let frames = 0;

function frame(now) {
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  game.update(dt);
  game.render();
  frames += 1;
  if (shot && frames >= 4) window.__shotReady = true;
  requestAnimationFrame(frame);
}

window.addEventListener('resize', () => game.view.resize());
requestAnimationFrame(frame);
