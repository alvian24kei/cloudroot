// Title, pause, win and game-over screens: one overlay visible at a time,
// buttons wired to the game by name. Each screen is a section in index.html.

const IDS = {
  title: 'screen-title',
  pause: 'screen-pause',
  win: 'screen-win',
  end: 'screen-end',
};

export class Screens {
  constructor() {
    this.elements = {};
    for (const [name, id] of Object.entries(IDS)) this.elements[name] = document.getElementById(id);
    this.current = null;
  }

  show(name) {
    this.current = name;
    for (const [key, element] of Object.entries(this.elements)) {
      element.classList.toggle('hidden', key !== name);
    }
  }

  hideAll() {
    this.show(null);
  }

  on(id, handler) {
    const element = document.getElementById(id);
    if (element) element.addEventListener('click', handler);
  }

  fillWin({ score, anchored, time }) {
    document.getElementById('win-score').textContent = score;
    document.getElementById('win-anchored').textContent = anchored;
    document.getElementById('win-time').textContent = time;
  }

  fillEnd({ title, reason, score, crystals, anchored, time }) {
    document.getElementById('end-title').textContent = title;
    document.getElementById('end-reason').textContent = reason;
    document.getElementById('end-score').textContent = score;
    document.getElementById('end-crystals').textContent = crystals;
    document.getElementById('end-anchored').textContent = anchored;
    document.getElementById('end-time').textContent = time;
  }
}
