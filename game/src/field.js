// Lantern Yard Football — the pitch, the goals and the crowd.
// Everything here is drawn from the world coordinates in settings.js, so
// the game looks the same at any window size.

import {
  WORLD_W, WORLD_H, PITCH, PITCH_CX, PITCH_CY,
  GOAL_HALF, GOAL_DEPTH, mulberry32,
} from './settings.js';

const STRIPES = 12;
const LINE = 'rgba(255,255,255,0.85)';
const FAINT_LINE = 'rgba(255,255,255,0.35)';

// Crowd dots, generated once from a fixed seed so the stands never change.
const CROWD = [];
{
  const rnd = mulberry32(20261207);
  const palette = ['#f5d76e', '#e8e8e8', '#f28c8c', '#8cd0f2', '#b8f28c', '#f2a0d8', '#ffd27a'];
  const addBand = (x0, y0, x1, y1, n) => {
    for (let i = 0; i < n; i++) {
      CROWD.push({
        x: x0 + rnd() * (x1 - x0),
        y: y0 + rnd() * (y1 - y0),
        r: 2.2 + rnd() * 2.2,
        color: palette[Math.floor(rnd() * palette.length)],
        phase: rnd() * Math.PI * 2,
        speed: 6 + rnd() * 5,
      });
    }
  };
  addBand(8, 6, WORLD_W - 8, 62, 240); // north stand
  addBand(8, WORLD_H - 62, WORLD_W - 8, WORLD_H - 6, 240); // south stand
  addBand(8, 70, 58, WORLD_H - 70, 90); // west stand
  addBand(WORLD_W - 58, 70, WORLD_W - 8, WORLD_H - 70, 90); // east stand
}

function drawCrowd(ctx, excitement, time) {
  ctx.save();
  ctx.fillStyle = '#101826';
  ctx.fillRect(0, 0, WORLD_W, 66);
  ctx.fillRect(0, WORLD_H - 66, WORLD_W, 66);
  ctx.fillRect(0, 66, 62, WORLD_H - 132);
  ctx.fillRect(WORLD_W - 62, 66, 62, WORLD_H - 132);
  for (const fan of CROWD) {
    const jump = excitement > 0.04
      ? -Math.abs(Math.sin(time * fan.speed + fan.phase)) * excitement * 7
      : Math.sin(time * 1.5 + fan.phase) * 0.8;
    ctx.fillStyle = fan.color;
    ctx.globalAlpha = 0.55 + excitement * 0.45;
    ctx.beginPath();
    ctx.arc(fan.x, fan.y + jump, fan.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawGoals(ctx) {
  // Nets: a shallow box behind each goal line, drawn as a mesh.
  const net = (gx, facing) => {
    // gx is the goal line x; facing is +1 when the net extends right.
    const x0 = gx;
    const x1 = gx + facing * GOAL_DEPTH;
    const y0 = PITCH_CY - GOAL_HALF;
    const y1 = PITCH_CY + GOAL_HALF;
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 6; i++) {
      const y = y0 + ((y1 - y0) * i) / 6;
      ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.stroke();
    }
    for (let i = 0; i <= 3; i++) {
      const x = x0 + ((x1 - x0) * i) / 3;
      ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x, y1); ctx.stroke();
    }
    // Posts and crossbar, bright white so the mouth reads at a glance.
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0, y1); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y0); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x0, y1); ctx.lineTo(x1, y1); ctx.stroke();
    ctx.restore();
  };
  net(PITCH.x, -1);
  net(PITCH.x + PITCH.w, 1);
}

function drawMarkings(ctx) {
  ctx.save();
  ctx.strokeStyle = LINE;
  ctx.fillStyle = LINE;
  ctx.lineWidth = 3;
  // Outer boundary.
  ctx.strokeRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);
  // Halfway line and centre circle.
  ctx.beginPath();
  ctx.moveTo(PITCH_CX, PITCH.y);
  ctx.lineTo(PITCH_CX, PITCH.y + PITCH.h);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH_CX, PITCH_CY, 78, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH_CX, PITCH_CY, 4, 0, Math.PI * 2);
  ctx.fill();
  // Penalty boxes and six-yard boxes, both ends.
  for (const side of [0, 1]) {
    const left = side === 0;
    const bx = left ? PITCH.x : PITCH.x + PITCH.w;
    const dir = left ? 1 : -1;
    ctx.strokeRect(
      left ? bx : bx - 150, PITCH_CY - 130, 150, 260,
    );
    ctx.strokeRect(
      left ? bx : bx - 62, PITCH_CY - 78, 62, 156,
    );
    // Penalty spot and arc.
    const px = bx + dir * 108;
    ctx.beginPath(); ctx.arc(px, PITCH_CY, 4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath();
    ctx.arc(px, PITCH_CY, 62, left ? -0.9 : Math.PI - 0.9, left ? 0.9 : Math.PI + 0.9);
    ctx.stroke();
  }
  // Corner arcs.
  ctx.strokeStyle = FAINT_LINE;
  ctx.lineWidth = 2;
  for (const [cx, cy, a0, a1] of [
    [PITCH.x, PITCH.y, 0, Math.PI / 2],
    [PITCH.x + PITCH.w, PITCH.y, Math.PI / 2, Math.PI],
    [PITCH.x + PITCH.w, PITCH.y + PITCH.h, Math.PI, Math.PI * 1.5],
    [PITCH.x, PITCH.y + PITCH.h, Math.PI * 1.5, Math.PI * 2],
  ]) {
    ctx.beginPath(); ctx.arc(cx, cy, 14, a0, a1); ctx.stroke();
  }
  ctx.restore();
}

export function drawField(ctx, excitement, time) {
  // Night sky around the ground, then the stands.
  const sky = ctx.createLinearGradient(0, 0, 0, WORLD_H);
  sky.addColorStop(0, '#0a1226');
  sky.addColorStop(1, '#131c33');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, WORLD_W, WORLD_H);

  // Floodlight glow in the four corners.
  for (const [gx, gy] of [[70, 70], [WORLD_W - 70, 70], [70, WORLD_H - 70], [WORLD_W - 70, WORLD_H - 70]]) {
    const glow = ctx.createRadialGradient(gx, gy, 4, gx, gy, 260);
    glow.addColorStop(0, 'rgba(255,244,200,0.20)');
    glow.addColorStop(1, 'rgba(255,244,200,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(gx - 260, gy - 260, 520, 520);
  }

  drawCrowd(ctx, excitement, time);

  // Grass, mown in alternating stripes.
  ctx.save();
  ctx.beginPath();
  ctx.rect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);
  ctx.clip();
  for (let i = 0; i < STRIPES; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#2f9e4f' : '#2a8f47';
    ctx.fillRect(PITCH.x + (PITCH.w * i) / STRIPES, PITCH.y, PITCH.w / STRIPES + 1, PITCH.h);
  }
  // Soft light pool in the middle of the pitch.
  const pool = ctx.createRadialGradient(PITCH_CX, PITCH_CY, 60, PITCH_CX, PITCH_CY, 560);
  pool.addColorStop(0, 'rgba(255,255,220,0.10)');
  pool.addColorStop(1, 'rgba(255,255,220,0)');
  ctx.fillStyle = pool;
  ctx.fillRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);
  ctx.restore();

  drawMarkings(ctx);
  drawGoals(ctx);
}
