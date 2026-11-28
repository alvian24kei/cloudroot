// hud.js — the readout over the game.
//
// Plain DOM, drawn once and then patched: every value is compared with the last one it
// showed, so a steady frame touches nothing. The hotbar icons are cut straight out of the
// block atlas, which keeps the HUD and the world using the same art.

import { BLOCK, BLOCKS, PLACEABLE, TILE } from './config.js';

// Which atlas tile represents each hotbar slot. Explicit, so reordering PLACEABLE or the
// block ids can never silently put the wrong icon in a slot.
const SLOT_TILE = new Map([
  [BLOCK.GRASS, TILE.GRASS_SIDE],
  [BLOCK.DIRT, TILE.DIRT],
  [BLOCK.STONE, TILE.STONE],
  [BLOCK.PLANKS, TILE.PLANKS],
  [BLOCK.CRYSTAL, TILE.CRYSTAL],
]);

const ATLAS_COLS = 8;
const ATLAS_TILE = 16;

export class Hud {
  constructor(atlasCanvas) {
    this.atlas = atlasCanvas;
    this.root = document.getElementById('hud');
    this.crystals = document.getElementById('crystals');
    this.seeds = document.getElementById('seeds');
    this.integrity = document.getElementById('integrity');
    this.integrityFill = document.getElementById('integrity-fill');
    this.timer = document.getElementById('timer');
    this.target = document.getElementById('target');
    this.hotbar = document.getElementById('hotbar');
    this.toastEl = document.getElementById('toast');

    this.slots = [];
    this.toastTimer = 0;
    this.shown = { crystals: -1, seeds: -1, percent: -1, seconds: -1, selected: -1, target: null };

    this.buildHotbar();
  }

  buildHotbar() {
    this.hotbar.innerHTML = '';
    this.slots = [];

    PLACEABLE.forEach((block, index) => {
      const slot = document.createElement('div');
      slot.className = 'slot';

      const number = document.createElement('span');
      number.className = 'num';
      number.textContent = String(index + 1);

      const icon = document.createElement('canvas');
      icon.width = 32;
      icon.height = 32;
      const g = icon.getContext('2d');
      g.imageSmoothingEnabled = false;
      const tile = SLOT_TILE.get(block) ?? TILE.STONE;
      g.drawImage(
        this.atlas,
        (tile % ATLAS_COLS) * ATLAS_TILE,
        Math.floor(tile / ATLAS_COLS) * ATLAS_TILE,
        ATLAS_TILE,
        ATLAS_TILE,
        0,
        0,
        32,
        32,
      );

      const label = document.createElement('span');
      label.className = 'name';
      label.textContent = BLOCKS[block].name;

      slot.append(number, icon, label);
      this.hotbar.append(slot);
      this.slots.push(slot);
    });
  }

  setVisible(visible) {
    this.root.classList.toggle('hidden', !visible);
  }

  update({ crystals, seeds, integrity, seconds, selected, targetName }) {
    if (this.shown.crystals !== crystals) {
      this.crystals.textContent = String(crystals);
      this.shown.crystals = crystals;
    }
    if (this.shown.seeds !== seeds) {
      this.seeds.textContent = String(seeds);
      this.shown.seeds = seeds;
    }

    const percent = Math.max(0, Math.min(100, Math.round(integrity * 100)));
    if (this.shown.percent !== percent) {
      this.integrity.textContent = `${percent}%`;
      this.integrityFill.style.width = `${percent}%`;
      this.integrityFill.classList.toggle('warn', percent <= 55 && percent > 25);
      this.integrityFill.classList.toggle('critical', percent <= 25);
      this.shown.percent = percent;
    }

    const wholeSeconds = Math.floor(seconds);
    if (this.shown.seconds !== wholeSeconds) {
      const minutes = Math.floor(wholeSeconds / 60);
      const rest = String(wholeSeconds % 60).padStart(2, '0');
      this.timer.innerHTML = `${minutes}:${rest}<small>elapsed</small>`;
      this.shown.seconds = wholeSeconds;
    }

    if (this.shown.selected !== selected) {
      this.slots.forEach((slot, index) => slot.classList.toggle('active', index === selected));
      this.shown.selected = selected;
    }

    const target = targetName || '';
    if (this.shown.target !== target) {
      this.target.textContent = target;
      this.shown.target = target;
    }
  }

  toast(text) {
    this.toastEl.textContent = text;
    this.toastEl.classList.add('show');
    this.toastTimer = 2.4;
  }

  // Called every frame; only does work while a toast is on screen.
  tick(dt) {
    if (this.toastTimer <= 0) return;
    this.toastTimer -= dt;
    if (this.toastTimer <= 0) this.toastEl.classList.remove('show');
  }
}
