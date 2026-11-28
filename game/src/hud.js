// The heads-up display: crystals, glowseeds, the island integrity bar, the clock,
// the crosshair target and the block hotbar. DOM only, so the render loop stays cheap:
// every field is compared against the last value and touched only when it changes.

import { BLOCKS, PLACEABLE, TILE } from './config.js';

const SLOT_TILE = {
  1: TILE.GRASS_SIDE,
  2: TILE.DIRT,
  3: TILE.STONE,
  4: TILE.PLANKS,
  5: TILE.CRYSTAL,
};

export class Hud {
  constructor(atlasCanvas) {
    this.atlas = atlasCanvas;
    this.crystals = document.getElementById('crystals');
    this.seeds = document.getElementById('seeds');
    this.integrity = document.getElementById('integrity');
    this.fill = document.getElementById('integrity-fill');
    this.timer = document.getElementById('timer');
    this.target = document.getElementById('target');
    this.hotbar = document.getElementById('hotbar');
    this.toastEl = document.getElementById('toast');
    this.root = document.getElementById('hud');
    this.slots = [];
    this.toastTimer = 0;
    this.last = {};
    this.buildHotbar();
  }

  buildHotbar() {
    this.hotbar.innerHTML = '';
    PLACEABLE.forEach((block, index) => {
      const slot = document.createElement('div');
      slot.className = 'slot';
      const num = document.createElement('span');
      num.className = 'num';
      num.textContent = String(index + 1);
      const canvas = document.createElement('canvas');
      canvas.width = 32;
      canvas.height = 32;
      const g = canvas.getContext('2d');
      g.imageSmoothingEnabled = false;
      const tile = SLOT_TILE[block] ?? TILE.STONE;
      g.drawImage(this.atlas, (tile % 8) * 16, Math.floor(tile / 8) * 16, 16, 16, 0, 0, 32, 32);
      const name = document.createElement('span');
      name.className = 'name';
      name.textContent = BLOCKS[block].name;
      slot.append(num, canvas, name);
      this.hotbar.append(slot);
      this.slots.push(slot);
    });
  }

  setVisible(visible) {
    this.root.classList.toggle('hidden', !visible);
  }

  update({ crystals, seeds, integrity, seconds, selected, targetName }) {
    if (this.last.crystals !== crystals) {
      this.crystals.textContent = String(crystals);
      this.last.crystals = crystals;
    }
    if (this.last.seeds !== seeds) {
      this.seeds.textContent = String(seeds);
      this.last.seeds = seeds;
    }
    const percent = Math.max(0, Math.min(100, Math.round(integrity * 100)));
    if (this.last.percent !== percent) {
      this.integrity.textContent = `${percent}%`;
      this.fill.style.width = `${percent}%`;
      this.fill.classList.toggle('warn', percent <= 55 && percent > 25);
      this.fill.classList.toggle('critical', percent <= 25);
      this.last.percent = percent;
    }
    const clock = this.last.seconds !== Math.floor(seconds);
    if (clock) {
      const minutes = Math.floor(seconds / 60);
      const rest = Math.floor(seconds % 60);
      this.timer.innerHTML = `${minutes}:${String(rest).padStart(2, '0')}<small>elapsed</small>`;
      this.last.seconds = Math.floor(seconds);
    }
    if (this.last.selected !== selected) {
      this.slots.forEach((slot, index) => slot.classList.toggle('active', index === selected));
      this.last.selected = selected;
    }
    const target = targetName || '';
    if (this.last.target !== target) {
      this.target.textContent = target;
      this.last.target = target;
    }
  }

  toast(text) {
    this.toastEl.textContent = text;
    this.toastEl.classList.add('show');
    this.toastTimer = 2.4;
  }

  tick(dt) {
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toastEl.classList.remove('show');
    }
  }
}
