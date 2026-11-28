// input.js — keyboard and mouse state, nothing more.
//
// The game asks two kinds of question: state ("is W held?", "is the button still down?")
// and events ("was E pressed this frame?"). Events live in a set that the game drains at
// the end of each update, so a key is never handled twice or lost between frames.
// Mouse movement is only collected while the canvas owns the pointer lock.

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.held = new Set();
    this.pressed = new Set();
    this.mouseDX = 0;
    this.mouseDY = 0;
    this.wheelSteps = 0;
    this.mineHeld = false;
    this.placeHeld = false;
    this.onMine = null;
    this.onPlace = null;

    window.addEventListener('keydown', (event) => {
      if (event.repeat) return;
      this.held.add(event.code);
      this.pressed.add(event.code);
      // Stop the page scrolling under the game.
      if (event.code === 'Space' || event.code === 'ArrowUp' || event.code === 'ArrowDown' || event.code === 'Tab') {
        event.preventDefault();
      }
    });

    window.addEventListener('keyup', (event) => {
      this.held.delete(event.code);
    });

    // Losing focus must not leave a key stuck down.
    window.addEventListener('blur', () => this.held.clear());

    document.addEventListener('mousemove', (event) => {
      if (document.pointerLockElement !== this.canvas) return;
      this.mouseDX += event.movementX || 0;
      this.mouseDY += event.movementY || 0;
    });

    canvas.addEventListener('mousedown', (event) => {
      if (event.button === 0) {
        this.mineHeld = true;
        this.onMine?.();
      } else if (event.button === 2) {
        this.placeHeld = true;
        this.onPlace?.();
      }
    });

    window.addEventListener('mouseup', (event) => {
      if (event.button === 0) this.mineHeld = false;
      if (event.button === 2) this.placeHeld = false;
    });

    canvas.addEventListener('contextmenu', (event) => event.preventDefault());
    canvas.addEventListener(
      'wheel',
      (event) => {
        this.wheelSteps += Math.sign(event.deltaY);
        event.preventDefault();
      },
      { passive: false },
    );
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

  // Accumulated pointer motion since the last call.
  consumeLook() {
    const dx = this.mouseDX;
    const dy = this.mouseDY;
    this.mouseDX = 0;
    this.mouseDY = 0;
    return { dx, dy };
  }

  consumeWheel() {
    const steps = this.wheelSteps;
    this.wheelSteps = 0;
    return steps;
  }

  endFrame() {
    this.pressed.clear();
  }
}
