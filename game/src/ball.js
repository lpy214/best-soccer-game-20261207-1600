// Lantern Yard Football — the ball: flight, bounce, posts and goals.
// The ball knows the pitch and the goal mouths, so it can report a goal
// itself; the match only has to listen for that report.

import {
  PITCH, PITCH_CX, PITCH_CY, GOAL_HALF, GOAL_DEPTH,
  CROSSBAR_Z, BALL_R, clamp,
} from './settings.js';

const GRAVITY = 900; // world units per second squared, pulls z back down
const GROUND_DRAG = 1.15; // exponential drag while rolling
const AIR_DRAG = 0.22; // drag while the ball is in the air

export class Ball {
  constructor() {
    this.reset(PITCH_CX, PITCH_CY);
  }

  reset(x, y) {
    this.x = x;
    this.y = y;
    this.z = 0;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.spin = 0;
    this.grace = 0; // seconds during which `noTrap` may not touch the ball
    this.noTrap = null; // the player who just kicked it
    this.carrier = null; // the Player dribbling it, or null when loose
    this.lastTouch = null; // 'foxes' | 'herons' | null
  }

  get speed() {
    return Math.hypot(this.vx, this.vy);
  }

  // Launch the ball in a direction: power is ground speed, lift is the
  // upward speed that makes a shot rise off the grass. `kicker` may not
  // trap or block the ball for a moment afterwards, so a pass can never
  // be blocked by the foot that kicked it.
  kick(dx, dy, power, lift, kicker = null) {
    const len = Math.hypot(dx, dy) || 1;
    this.vx = (dx / len) * power;
    this.vy = (dy / len) * power;
    this.vz = lift;
    this.grace = 0.3;
    this.noTrap = kicker;
    this.carrier = null;
  }

  stickToCarrier() {
    if (!this.carrier) return;
    const c = this.carrier;
    this.x = c.x + c.faceX * 17;
    this.y = c.y + c.faceY * 17;
    this.z = 0;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
  }

  // Advance one step. Returns 'goal-foxes', 'goal-herons' or null.
  update(dt) {
    if (this.carrier) {
      this.stickToCarrier();
      return null;
    }
    if (this.grace > 0) {
      this.grace -= dt;
      if (this.grace <= 0) this.noTrap = null;
    }
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.z += this.vz * dt;
    this.vz -= GRAVITY * dt;
    const drag = Math.exp(-(this.z > 1 ? AIR_DRAG : GROUND_DRAG) * dt);
    this.vx *= drag;
    this.vy *= drag;
    if (this.z < 0) {
      this.z = 0;
      if (Math.abs(this.vz) > 60) {
        this.vz = -this.vz * 0.45; // bounce
      } else {
        this.vz = 0;
      }
    }
    if (this.speed < 4 && this.z === 0) {
      this.vx = 0;
      this.vy = 0;
    }
    this.spin += this.speed * dt * 0.02;

    const inMouth = Math.abs(this.y - PITCH_CY) < GOAL_HALF;
    const underBar = this.z < CROSSBAR_Z;

    // Left goal line: the Herons attack this end.
    if (this.x < PITCH.x - 6) {
      if (inMouth && underBar) return 'goal-herons';
      if (inMouth) {
        // Over the bar: the net behind the goal stops it.
        this.x = PITCH.x - GOAL_DEPTH + BALL_R;
        this.vx = Math.abs(this.vx) * 0.4;
      } else {
        this.x = PITCH.x + BALL_R;
        this.vx = Math.abs(this.vx) * 0.55;
      }
    }
    // Right goal line: the Foxes attack this end.
    if (this.x > PITCH.x + PITCH.w + 6) {
      if (inMouth && underBar) return 'goal-foxes';
      if (inMouth) {
        this.x = PITCH.x + PITCH.w + GOAL_DEPTH - BALL_R;
        this.vx = -Math.abs(this.vx) * 0.4;
      } else {
        this.x = PITCH.x + PITCH.w - BALL_R;
        this.vx = -Math.abs(this.vx) * 0.55;
      }
    }
    // Touchlines.
    if (this.y < PITCH.y + BALL_R) {
      this.y = PITCH.y + BALL_R;
      this.vy = Math.abs(this.vy) * 0.55;
    }
    if (this.y > PITCH.y + PITCH.h - BALL_R) {
      this.y = PITCH.y + PITCH.h - BALL_R;
      this.vy = -Math.abs(this.vy) * 0.55;
    }
    // Keep a ball that flew past a goal mouth inside the net box.
    this.x = clamp(this.x, PITCH.x - GOAL_DEPTH, PITCH.x + PITCH.w + GOAL_DEPTH);
    return null;
  }

  draw(ctx) {
    // Shadow on the grass: it shrinks and fades as the ball climbs.
    const h = clamp(this.z / 120, 0, 1);
    ctx.save();
    ctx.fillStyle = `rgba(0,0,0,${0.35 - h * 0.22})`;
    ctx.beginPath();
    ctx.ellipse(this.x, this.y + 5, BALL_R * (1 - h * 0.35) + 2, (BALL_R * (1 - h * 0.35) + 2) * 0.45, 0, 0, Math.PI * 2);
    ctx.fill();
    // The ball itself, lifted by its height above the ground.
    const by = this.y - this.z;
    ctx.fillStyle = '#f8f8f2';
    ctx.strokeStyle = '#1c2733';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(this.x, by, BALL_R, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Patches that turn with the spin, so the ball reads at speed.
    ctx.fillStyle = '#1c2733';
    for (let i = 0; i < 3; i++) {
      const a = this.spin + (i * Math.PI * 2) / 3;
      ctx.beginPath();
      ctx.arc(this.x + Math.cos(a) * 3.4, by + Math.sin(a) * 3.4, 1.9, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}
