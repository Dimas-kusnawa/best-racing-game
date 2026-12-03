// input.js — keyboard state. Arrow keys / WASD to drive, P pause, R restart,
// M mute, Enter to start. One job: turn key events into a clean input object.

export class Input {
  constructor() {
    this.keys = new Set();
    this.pressed = new Set(); // edge-triggered, consumed each frame
    this.onFirstGesture = null;
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.key)) e.preventDefault();
      if (!e.repeat) this.pressed.add(e.key.toLowerCase());
      this.keys.add(e.key.toLowerCase());
      if (this.onFirstGesture) { this.onFirstGesture(); this.onFirstGesture = null; }
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => { this.keys.clear(); });
    window.addEventListener('mousedown', () => {
      if (this.onFirstGesture) { this.onFirstGesture(); this.onFirstGesture = null; }
    });
  }

  get down() { return this.keys.has('arrowup') || this.keys.has('w'); }
  get brakeKey() { return this.keys.has('arrowdown') || this.keys.has('s'); }
  get left() { return this.keys.has('arrowleft') || this.keys.has('a'); }
  get right() { return this.keys.has('arrowright') || this.keys.has('d'); }

  wasPressed(key) { return this.pressed.has(key); }

  // Driving input for one frame: throttle 0..1, brake 0..1, steer -1..1.
  drive() {
    return {
      throttle: this.down ? 1 : 0,
      brake: this.brakeKey ? 1 : 0,
      steer: (this.left ? -1 : 0) + (this.right ? 1 : 0),
    };
  }

  endFrame() {
    this.pressed.clear();
  }
}
