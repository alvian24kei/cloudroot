// input.js — raw keyboard and mouse state, and nothing else.
//
// The game asks two kinds of question: state ("is W down?", "is the mine button held?")
// and events ("was E pressed this frame?"). Presses wait in a set that the game drains at
// the end of every update, so no single keystroke is ever handled twice. Mouse motion is
// collected only while the canvas owns the pointer.

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.held = new Set();
    this.pressed = new Set();
    this.lookX = 0;
    this.lookY = 0;
    this.wheel = 0;
    this.mineHeld = false;
    this.onMine = null;
    this.onPlace = null;

    window.addEventListener('keydown', (event) => {
      if (event.repeat) return;
      this.held.add(event.code);
      this.pressed.add(event.code);
      if (event.code === 'Space' || event.code.startsWith('Arrow') || event.code === 'Tab') {
        event.preventDefault();
      }
    });

    window.addEventListener('keyup', (event) => {
      this.held.delete(event.code);
    });

    // A window that loses focus must never leave a key stuck down.
    window.addEventListener('blur', () => {
      this.held.clear();
      this.mineHeld = false;
    });

    document.addEventListener('mousemove', (event) => {
      if (document.pointerLockElement !== this.canvas) return;
      this.lookX += event.movementX || 0;
      this.lookY += event.movementY || 0;
    });

    canvas.addEventListener('mousedown', (event) => {
      if (event.button === 0) {
        this.mineHeld = true;
        this.onMine?.();
      } else if (event.button === 2) {
        this.onPlace?.();
      }
    });

    window.addEventListener('mouseup', (event) => {
      if (event.button === 0) this.mineHeld = false;
    });

    canvas.addEventListener('contextmenu', (event) => event.preventDefault());
    canvas.addEventListener('wheel', (event) => {
      this.wheel += Math.sign(event.deltaY);
      event.preventDefault();
    }, { passive: false });
  }

  down(code) {
    return this.held.has(code);
  }

  // True at most once per physical press.
  consume(code) {
    if (!this.pressed.has(code)) return false;
    this.pressed.delete(code);
    return true;
  }

  takeLook() {
    const dx = this.lookX;
    const dy = this.lookY;
    this.lookX = 0;
    this.lookY = 0;
    return { dx, dy };
  }

  takeWheel() {
    const steps = this.wheel;
    this.wheel = 0;
    return steps;
  }

  endFrame() {
    this.pressed.clear();
  }
}
