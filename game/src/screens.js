// screens.js — title, pause, win and game-over overlays.
//
// Each screen is a <section> in index.html. This module only decides which one is up,
// fills the numbers on the two scoring screens, and forwards button clicks by id. At most
// one overlay is ever visible.

const BY_NAME = {
  title: 'screen-title',
  pause: 'screen-pause',
  win: 'screen-win',
  end: 'screen-end',
};

function write(id, value) {
  const node = document.getElementById(id);
  if (node) node.textContent = String(value);
}

export class Screens {
  constructor() {
    this.nodes = {};
    for (const [name, id] of Object.entries(BY_NAME)) {
      this.nodes[name] = document.getElementById(id);
    }
    this.visible = null;
  }

  show(name) {
    this.visible = name;
    for (const [key, node] of Object.entries(this.nodes)) {
      node.classList.toggle('hidden', key !== name);
    }
  }

  hideAll() {
    this.show(null);
  }

  on(id, handler) {
    document.getElementById(id)?.addEventListener('click', handler);
  }

  fillWin({ score, anchored, time }) {
    write('win-score', score);
    write('win-anchored', anchored);
    write('win-time', time);
  }

  fillEnd({ title, reason, score, crystals, anchored, time }) {
    write('end-title', title);
    write('end-reason', reason);
    write('end-score', score);
    write('end-crystals', crystals);
    write('end-anchored', anchored);
    write('end-time', time);
  }
}
