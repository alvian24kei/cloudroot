// Keyboard and mouse: WASD, space, shift, 1-5, E, R, Esc/P, wheel, left/right click.
// The game decides what each means; this module only reports state and events.
// Mouse look is read only while the canvas holds the pointer lock.

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.pressed = new Set();
    this.mouseDX = 0;
    this.mouseDY = 0;
    this.wheel = 0;
    this.mineHeld = false;
    this.placeHeld = false;
    this.onMine = null;
    this.onPlace = null;

    window.addEventListener('keydown', (event) => {
      if (event.repeat) return;
      this.keys.add(event.code);
      this.pressed.add(event.code);
      if (['Space', 'ArrowUp', 'ArrowDown', 'Tab'].includes(event.code)) event.preventDefault();
    });
    window.addEventListener('keyup', (event) => {
      this.keys.delete(event.code);
    });
    window.addEventListener('blur', () => this.keys.clear());

    document.addEventListener('mousemove', (event) => {
      if (document.pointerLockElement !== this.canvas) return;
      this.mouseDX += event.movementX || 0;
      this.mouseDY += event.movementY || 0;
    });

    canvas.addEventListener('mousedown', (event) => {
      if (event.button === 0) {
        this.mineHeld = true;
        if (this.onMine) this.onMine();
      } else if (event.button === 2) {
        this.placeHeld = true;
        if (this.onPlace) this.onPlace();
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
        this.wheel += Math.sign(event.deltaY);
        event.preventDefault();
      },
      { passive: false },
    );
  }

  down(code) {
    return this.keys.has(code);
  }

  consume(code) {
    if (!this.pressed.has(code)) return false;
    this.pressed.delete(code);
    return true;
  }

  consumeMouse() {
    const dx = this.mouseDX;
    const dy = this.mouseDY;
    this.mouseDX = 0;
    this.mouseDY = 0;
    return { dx, dy };
  }

  consumeWheel() {
    const value = this.wheel;
    this.wheel = 0;
    return value;
  }

  endFrame() {
    this.pressed.clear();
  }
}
