// Lantern Yard Football — drawing the match: players, the ball and the
// goal flash. The pitch itself lives in field.js; this file draws what
// moves on it.

import { drawField } from './field.js';
import { TEAM_DEFS, PLAYER_R, WORLD_W, WORLD_H, clamp } from './settings.js';

function drawPlayer(ctx, player, time) {
  const def = TEAM_DEFS[player.team];
  // Celebrating players jump; everyone else bobs a little as they run.
  const runSpeed = Math.hypot(player.vx, player.vy);
  const bob = player.celebrate > 0
    ? -Math.abs(Math.sin(time * 9 + player.slot * 1.7)) * 10
    : Math.sin(time * 10 + player.slot * 2.1) * Math.min(2, runSpeed / 120);
  const x = player.x;
  const y = player.y + bob;

  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(player.x, player.y + 9, PLAYER_R + 1, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Selection ring and marker for the player under the user's control.
  if (player.controlled) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.arc(player.x, player.y, PLAYER_R + 6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#ffffff';
    const ty = player.y - PLAYER_R - 16 + Math.sin(time * 5) * 2;
    ctx.beginPath();
    ctx.moveTo(player.x, ty + 7);
    ctx.lineTo(player.x - 6, ty - 2);
    ctx.lineTo(player.x + 6, ty - 2);
    ctx.closePath();
    ctx.fill();
  }

  // Body: shirt circle, trim ring, shorts arc at the bottom.
  ctx.fillStyle = def.shirt;
  ctx.strokeStyle = def.trim;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y, PLAYER_R, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = def.shorts;
  ctx.beginPath();
  ctx.arc(x, y, PLAYER_R, Math.PI * 0.15, Math.PI * 0.85);
  ctx.closePath();
  ctx.fill();

  // Head and facing tick.
  ctx.fillStyle = def.skin;
  ctx.beginPath();
  ctx.arc(x + player.faceX * 3, y - 4 + player.faceY * 3, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x + player.faceX * (PLAYER_R - 2), y + player.faceY * (PLAYER_R - 2));
  ctx.lineTo(x + player.faceX * (PLAYER_R + 4), y + player.faceY * (PLAYER_R + 4));
  ctx.stroke();

  // Shirt number, big enough to read at a glance.
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(player.number), x, y + 4);

  // Stamina arc over a tired player (only the controlled one, to keep
  // the pitch readable).
  if (player.controlled && player.stamina < 99) {
    ctx.strokeStyle = player.stamina < 25 ? '#ff5a5a' : 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(player.x, player.y, PLAYER_R + 10, -Math.PI / 2, -Math.PI / 2 + (player.stamina / 100) * Math.PI * 2);
    ctx.stroke();
  }
}

// A small direction hint: where a pass would go from the controlled
// player toward the mouse pointer.
function drawPassHint(ctx, fixture, mouseWorld) {
  if (fixture.phase !== 'playing' || !mouseWorld) return;
  const carrier = fixture.ball.carrier;
  if (!carrier || carrier.team !== 'foxes' || !carrier.controlled) return;
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 2;
  ctx.setLineDash([4, 6]);
  ctx.beginPath();
  ctx.moveTo(carrier.x, carrier.y);
  ctx.lineTo(mouseWorld.x, mouseWorld.y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.beginPath();
  ctx.arc(mouseWorld.x, mouseWorld.y, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawScene(ctx, fixture, effects, time, mouseWorld) {
  drawField(ctx, fixture.excitement, time);

  // Goal flash: a warm wash over the pitch while the crowd celebrates.
  if (fixture.phase === 'goal') {
    const pulse = 0.12 + 0.06 * Math.sin(time * 8);
    ctx.fillStyle = `rgba(255,210,90,${clamp(pulse, 0, 0.25)})`;
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);
  }

  // Players, goalkeepers first so outfielders draw over them.
  const all = [...fixture.squads.foxes, ...fixture.squads.herons];
  all.sort((a, b) => (a.role === 'gk' ? -1 : 0) - (b.role === 'gk' ? -1 : 0));
  for (const p of all) drawPlayer(ctx, p, time);

  fixture.ball.draw(ctx);
  effects.draw(ctx);
  drawPassHint(ctx, fixture, mouseWorld);
}
