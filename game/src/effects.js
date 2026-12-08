// Lantern Yard Football — particles: goal confetti and the ball's trail.
// Cosmetic only; nothing here changes the score.

import { clamp } from './settings.js';

const CONFETTI_COLORS = ['#f2a007', '#0fb5a3', '#ffffff', '#ffd76e', '#ff6b6b'];

export class Effects {
  constructor() {
    this.particles = [];
    this.trailTimer = 0;
  }

  goalBurst(x, y) {
    for (let i = 0; i < 110; i++) {
      const a = Math.random() * Math.PI * 2;
      const speed = 120 + Math.random() * 380;
      this.particles.push({
        x, y,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed - 160,
        z: 20 + Math.random() * 60,
        vz: 60 + Math.random() * 160,
        life: 1.4 + Math.random() * 0.9,
        maxLife: 2.3,
        size: 3 + Math.random() * 4,
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        spin: Math.random() * Math.PI * 2,
        spinSpeed: (Math.random() - 0.5) * 12,
        confetti: true,
      });
    }
  }

  // A faint puff where the ball was, only while it flies fast.
  ballTrail(ball, dt) {
    this.trailTimer -= dt;
    if (ball.speed > 420 && ball.z < 40 && this.trailTimer <= 0) {
      this.trailTimer = 0.03;
      this.particles.push({
        x: ball.x, y: ball.y, vx: 0, vy: 0, z: 0, vz: 0,
        life: 0.28, maxLife: 0.28, size: 5,
        color: 'rgba(255,255,255,0.5)', spin: 0, spinSpeed: 0, confetti: false,
      });
    }
  }

  update(dt) {
    for (const p of this.particles) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= Math.exp(-1.4 * dt);
      p.vy *= Math.exp(-1.4 * dt);
      if (p.confetti) {
        p.z += p.vz * dt;
        p.vz -= 500 * dt;
        if (p.z < 0) {
          p.z = 0;
          p.vz = -p.vz * 0.35;
        }
        p.spin += p.spinSpeed * dt;
      }
    }
    this.particles = this.particles.filter((p) => p.life > 0);
  }

  draw(ctx) {
    for (const p of this.particles) {
      const alpha = clamp(p.life / p.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(p.x, p.y - (p.z || 0));
      if (p.confetti) {
        ctx.rotate(p.spin);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(0, 0, p.size * alpha, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }
}
