// screens.js — title, pause, win and game-over overlays.
//
// Each screen is a <section> in index.html; this module decides which one is visible and
// fills in the numbers on the two scoring screens. Exactly one overlay at a time, and the
// buttons are wired by id from game.js.

const SCREEN_IDS = {
  title: 'screen-title',
  pause: 'screen-pause',
  win: 'screen-win',
  end: 'screen-end',
};

function fill(id, value) {
  const element = document.getElementById(id);
  if (element) element.textContent = String(value);
}

export class Screens {
  constructor() {
    this.screens = {};
    for (const [name, id] of Object.entries(SCREEN_IDS)) {
      this.screens[name] = document.getElementById(id);
    }
    this.current = null;
  }

  // Show one screen (or none, with null).
  show(name) {
    this.current = name;
    for (const [key, element] of Object.entries(this.screens)) {
      element.classList.toggle('hidden', key !== name);
    }
  }

  hideAll() {
    this.show(null);
  }

  on(id, handler) {
    document.getElementById(id)?.addEventListener('click', handler);
  }

  fillWin({ score, anchored, time }) {
    fill('win-score', score);
    fill('win-anchored', anchored);
    fill('win-time', time);
  }

  fillEnd({ title, reason, score, crystals, anchored, time }) {
    fill('end-title', title);
    fill('end-reason', reason);
    fill('end-score', score);
    fill('end-crystals', crystals);
    fill('end-anchored', anchored);
    fill('end-time', time);
  }
}
