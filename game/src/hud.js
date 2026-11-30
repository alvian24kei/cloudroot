// hud.js — the readout over the game.
//
// Plain DOM, written once and then patched: every value is compared with what is already
// shown, so a steady frame touches nothing. Hotbar icons are cut straight from the block
// atlas, so the HUD and the terrain always agree about what a block looks like.
//
// The twist speaks through four pieces of furniture: the flashing CRUMBLING! warning when
// the player stands on doomed ground, the chain multiplier, the Feather countdown, and the
// little line that follows the moth toward the nearest crystal.

import { BLOCK, BLOCKS, HOTBAR, TILE, RULES, VERDICTS } from './config.js';

const ICON_TILE = new Map([
  [BLOCK.GRASS, TILE.GRASS_SIDE],
  [BLOCK.DIRT, TILE.DIRT],
  [BLOCK.STONE, TILE.STONE],
  [BLOCK.PLANK, TILE.PLANK],
  [BLOCK.CRYSTAL, TILE.CRYSTAL],
]);

const ATLAS_ACROSS = 8;
const ATLAS_CELL = 16;

export class Hud {
  constructor(atlasCanvas) {
    this.atlas = atlasCanvas;
    this.root = document.getElementById('hud');
    this.el = {
      score: document.getElementById('score'),
      crystals: document.getElementById('crystals'),
      seeds: document.getElementById('seeds'),
      roots: document.getElementById('roots'),
      integrity: document.getElementById('integrity'),
      word: document.getElementById('integrity-word'),
      fill: document.getElementById('integrity-fill'),
      timer: document.getElementById('timer'),
      target: document.getElementById('target'),
      hotbar: document.getElementById('hotbar'),
      toast: document.getElementById('toast'),
      combo: document.getElementById('combo'),
      comboValue: document.getElementById('combo-value'),
      comboFill: document.getElementById('combo-fill'),
      warning: document.getElementById('warning'),
      dangerEdge: document.getElementById('danger-edge'),
      feather: document.getElementById('feather-badge'),
      featherTime: document.getElementById('feather-time'),
      hint: document.getElementById('hint'),
      surge: document.getElementById('surge'),
    };

    this.slots = [];
    this.toastClock = 0;
    this.last = {
      score: null, crystals: null, seeds: null, roots: null, percent: null,
      word: null, seconds: null, selected: null, target: null, multiplier: null,
      danger: null, feather: null, hint: null, surge: null,
    };

    this.drawHotbar();
  }

  drawHotbar() {
    const bar = this.el.hotbar;
    bar.innerHTML = '';
    this.slots = HOTBAR.map((block, index) => {
      const slot = document.createElement('div');
      slot.className = 'slot';

      const number = document.createElement('span');
      number.className = 'num';
      number.textContent = String(index + 1);

      const icon = document.createElement('canvas');
      icon.width = 32;
      icon.height = 32;
      const ctx = icon.getContext('2d');
      ctx.imageSmoothingEnabled = false;
      const tile = ICON_TILE.get(block) ?? TILE.STONE;
      ctx.drawImage(
        this.atlas,
        (tile % ATLAS_ACROSS) * ATLAS_CELL,
        Math.floor(tile / ATLAS_ACROSS) * ATLAS_CELL,
        ATLAS_CELL, ATLAS_CELL,
        0, 0, 32, 32,
      );

      const name = document.createElement('span');
      name.className = 'name';
      name.textContent = BLOCKS[block].name;

      slot.append(number, icon, name);
      bar.append(slot);
      return slot;
    });
  }

  setVisible(visible) {
    this.root.classList.toggle('hidden', !visible);
  }

  update(state) {
    const {
      crystals, seeds, held = 0, integrity, seconds, selected, targetName = '',
      score = 0, multiplier = 1, comboTimer = 0, feather = 0, danger = 0,
      mothHint = '', surge = 0,
    } = state;
    const seen = this.last;

    if (seen.score !== score) {
      this.el.score.textContent = String(score);
      seen.score = score;
    }

    if (seen.crystals !== crystals) {
      this.el.crystals.textContent = crystals >= RULES.crystalsToWin
        ? String(crystals)
        : `${crystals}/${RULES.crystalsToWin}`;
      seen.crystals = crystals;
    }

    if (seen.seeds !== seeds) {
      this.el.seeds.textContent = String(seeds);
      seen.seeds = seeds;
    }

    if (seen.roots !== held) {
      this.el.roots.textContent = String(held);
      seen.roots = held;
    }

    const percent = Math.max(0, Math.min(100, Math.round(integrity * 100)));
    if (seen.percent !== percent) {
      this.el.integrity.textContent = `${percent}%`;
      this.el.fill.style.width = `${percent}%`;
      this.el.fill.classList.toggle('warn', percent <= 55 && percent > 25);
      this.el.fill.classList.toggle('critical', percent <= 25);
      seen.percent = percent;
    }

    const verdict = VERDICTS.find((entry) => integrity > entry.above) ?? VERDICTS[VERDICTS.length - 1];
    if (seen.word !== verdict.word) {
      this.el.word.textContent = verdict.word;
      this.el.word.dataset.tone = verdict.tone;
      seen.word = verdict.word;
    }

    const whole = Math.floor(seconds);
    if (seen.seconds !== whole) {
      const minutes = Math.floor(whole / 60);
      const rest = String(whole % 60).padStart(2, '0');
      this.el.timer.innerHTML = `${minutes}:${rest}<small>elapsed</small>`;
      seen.seconds = whole;
    }

    if (seen.selected !== selected) {
      this.slots.forEach((slot, index) => slot.classList.toggle('active', index === selected));
      seen.selected = selected;
    }

    if (seen.target !== targetName) {
      this.el.target.textContent = targetName;
      seen.target = targetName;
    }

    if (seen.multiplier !== multiplier) {
      const on = multiplier > 1;
      this.el.combo.classList.toggle('on', on);
      this.el.comboValue.textContent = `×${multiplier}`;
      if (on) {
        this.el.combo.classList.remove('pop');
        void this.el.combo.offsetWidth; // restart the pop animation
        this.el.combo.classList.add('pop');
      }
      seen.multiplier = multiplier;
    }
    if (multiplier > 1) {
      const left = Math.max(0, Math.min(1, comboTimer / RULES.comboWindow));
      this.el.comboFill.style.transform = `scaleX(${left})`;
    }

    // ---- crumbling warning
    // The fuse now reaches its first cracks at 40%, so the warning starts a little before
    // that: standing on any column past a third of its fuse is worth shouting about.
    const dangerOn = danger > 0.3;
    if (seen.danger !== dangerOn) {
      this.el.warning.classList.toggle('on', dangerOn);
      this.el.dangerEdge.classList.toggle('on', dangerOn);
      seen.danger = dangerOn;
    }
    if (dangerOn) {
      // Flash faster as the column's fuse runs out.
      this.el.warning.style.animationDuration = `${0.62 - danger * 0.34}s`;
    }

    // ---- Feather
    const featherSeconds = feather > 0 ? Math.ceil(feather) : 0;
    if (seen.feather !== featherSeconds) {
      this.el.feather.classList.toggle('on', featherSeconds > 0);
      this.el.featherTime.textContent = `${featherSeconds}s`;
      seen.feather = featherSeconds;
    }

    // ---- moth hint and resonance banner
    if (seen.hint !== mothHint) {
      this.el.hint.textContent = mothHint;
      this.el.hint.classList.toggle('on', Boolean(mothHint));
      seen.hint = mothHint;
    }
    if (seen.surge !== surge) {
      this.el.surge.classList.toggle('on', surge > 0);
      seen.surge = surge;
    }
  }

  toast(text) {
    this.el.toast.textContent = text;
    this.el.toast.classList.add('show');
    this.toastClock = 2.4;
  }

  tick(dt) {
    if (this.toastClock <= 0) return;
    this.toastClock -= dt;
    if (this.toastClock <= 0) this.el.toast.classList.remove('show');
  }
}
