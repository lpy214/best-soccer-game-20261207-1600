// Lantern Yard Football — keyboard and mouse input.
// Controls only record what the player did; the match decides what it
// means. One-shot actions (pass, shoot, tackle) are queued and consumed
// by the match, so a press is never lost between frames.

const MOVE_KEYS = {
  KeyW: [0, -1], ArrowUp: [0, -1],
  KeyS: [0, 1], ArrowDown: [0, 1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0],
  KeyD: [1, 0], ArrowRight: [1, 0],
};

export class Controls {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.justPressed = new Set();
    this.mouseClient = { x: 0, y: 0 };
    this.mouseIn = false;
    // Injected by the entry point: turns a client pixel into world units.
    this.toWorld = (cx, cy) => ({ x: cx, y: cy });
    this.passAim = null; // world point to pass toward, or null
    this.shootCharge = 0; // seconds Space has been held, or 0
    this.shootPower = null; // 0..1 once Space is released, consumed by match
    this.tackleQueued = false;
    this.switchQueued = false;
    this.gesture = false; // true once the player has pressed or clicked

    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      if (e.repeat) return;
      this.keys.add(e.code);
      this.justPressed.add(e.code);
      this.gesture = true;
      if (e.code === 'KeyZ') this.tackleQueued = true;
      if (e.code === 'KeyQ') this.switchQueued = true;
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      if (e.code === 'Space' && this.shootCharge > 0.05) {
        this.shootPower = Math.min(1, this.shootCharge / 0.6);
      }
      if (e.code === 'Space') this.shootCharge = 0;
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.shootCharge = 0;
    });
    canvas.addEventListener('mousemove', (e) => {
      this.mouseClient.x = e.clientX;
      this.mouseClient.y = e.clientY;
      this.mouseIn = true;
    });
    canvas.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      this.gesture = true;
      this.passAim = this.toWorld(e.clientX, e.clientY);
    });
    canvas.addEventListener('mouseleave', () => {
      this.mouseIn = false;
    });
  }

  // True once for the frame after the key went down.
  wasPressed(code) {
    if (this.justPressed.has(code)) {
      this.justPressed.delete(code);
      return true;
    }
    return false;
  }

  endFrame() {
    this.justPressed.clear();
  }

  // Normalized WASD / arrow movement vector.
  moveVector() {
    let x = 0;
    let y = 0;
    for (const code of this.keys) {
      const v = MOVE_KEYS[code];
      if (v) {
        x += v[0];
        y += v[1];
      }
    }
    const len = Math.hypot(x, y);
    if (len === 0) return { x: 0, y: 0 };
    return { x: x / len, y: y / len };
  }

  get sprinting() {
    return this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
  }

  // Called every frame while Space is held, to grow the shot charge.
  chargeShot(dt) {
    if (this.keys.has('Space')) this.shootCharge += dt;
  }

  consumePassAim() {
    const aim = this.passAim;
    this.passAim = null;
    return aim;
  }

  consumeShoot() {
    const power = this.shootPower;
    this.shootPower = null;
    return power;
  }

  consumeTackle() {
    const t = this.tackleQueued;
    this.tackleQueued = false;
    return t;
  }

  consumeSwitch() {
    const s = this.switchQueued;
    this.switchQueued = false;
    return s;
  }
}
