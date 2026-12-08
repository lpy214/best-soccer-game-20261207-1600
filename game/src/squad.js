// Lantern Yard Football — the squads: players, stamina, tackles and AI.
// A Player is just a body on the pitch; the team logic lives in the
// functions below, which decide where each player runs and when they act.

import {
  PITCH, PITCH_CX, PITCH_CY, TEAM_DEFS, FORMATION,
  PLAYER_R, clamp, dist, angleTo, lerp,
} from './settings.js';

const BASE_SPEED = 205;
const SPRINT_SPEED = 305;
const CARRY_SLOW = 0.88;
const STAMINA_DRAIN = 30; // per second while sprinting
const STAMINA_REST = 15; // per second while jogging
const STAMINA_IDLE = 24; // per second while standing still
const TACKLE_COOLDOWN = 1.2;
const TACKLE_RANGE = 26;

export class Player {
  constructor(team, spec, index) {
    this.team = team;
    this.role = spec.role;
    this.number = spec.number;
    this.slot = index;
    this.homeFx = spec.fx;
    this.homeFy = spec.fy;
    this.x = 0;
    this.y = 0;
    this.vx = 0;
    this.vy = 0;
    this.faceX = team === 'foxes' ? 1 : -1;
    this.faceY = 0;
    this.stamina = 100;
    this.tackleTimer = 0;
    this.lungeTimer = 0;
    this.stumbleTimer = 0;
    this.controlled = false;
    this.hasBall = false;
    this.aiAct = 0; // countdown the AI uses before it shoots
    this.windingUp = false;
    this.celebrate = 0;
  }

  get topSpeed() {
    let speed = this.role === 'gk' ? BASE_SPEED * 0.92 : BASE_SPEED;
    if (this.stumbleTimer > 0) speed *= 0.45;
    return speed;
  }

  // Where this player stands at kick-off, in world coordinates.
  homeSpot(attackRight) {
    const half = PITCH.w / 2;
    const x = attackRight
      ? PITCH.x + this.homeFx * half
      : PITCH.x + PITCH.w - this.homeFx * half;
    return { x, y: PITCH.y + this.homeFy * PITCH.h };
  }

  placeAtKickoff(attackRight) {
    const spot = this.homeSpot(attackRight);
    this.x = spot.x;
    this.y = spot.y;
    this.vx = 0;
    this.vy = 0;
    this.faceX = attackRight ? 1 : -1;
    this.faceY = 0;
    this.stumbleTimer = 0;
    this.lungeTimer = 0;
    this.celebrate = 0;
  }

  // Move toward a target point at up to `speed`, with simple acceleration.
  steer(tx, ty, speed, dt) {
    const dx = tx - this.x;
    const dy = ty - this.y;
    const d = Math.hypot(dx, dy);
    if (d < 4) {
      this.vx *= Math.exp(-8 * dt);
      this.vy *= Math.exp(-8 * dt);
    } else {
      const want = Math.min(speed, d * 6);
      this.vx = lerp(this.vx, (dx / d) * want, 1 - Math.exp(-10 * dt));
      this.vy = lerp(this.vy, (dy / d) * want, 1 - Math.exp(-10 * dt));
    }
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.x = clamp(this.x, PITCH.x + PLAYER_R, PITCH.x + PITCH.w - PLAYER_R);
    this.y = clamp(this.y, PITCH.y + PLAYER_R, PITCH.y + PITCH.h - PLAYER_R);
    if (Math.hypot(this.vx, this.vy) > 30) {
      const len = Math.hypot(this.vx, this.vy);
      this.faceX = this.vx / len;
      this.faceY = this.vy / len;
    }
  }

  // A short burst at the ball. Returns true while the lunge is active.
  lunge(dt) {
    this.lungeTimer = 0.18;
  }

  updateTimers(dt) {
    this.tackleTimer = Math.max(0, this.tackleTimer - dt);
    this.stumbleTimer = Math.max(0, this.stumbleTimer - dt);
    this.aiAct = Math.max(0, this.aiAct - dt);
    this.celebrate = Math.max(0, this.celebrate - dt);
    if (this.lungeTimer > 0) {
      this.lungeTimer -= dt;
      this.x += this.faceX * 430 * dt;
      this.y += this.faceY * 430 * dt;
      this.x = clamp(this.x, PITCH.x + PLAYER_R, PITCH.x + PITCH.w - PLAYER_R);
      this.y = clamp(this.y, PITCH.y + PLAYER_R, PITCH.y + PITCH.h - PLAYER_R);
    }
  }
}

export function buildSquads() {
  const squads = {};
  for (const team of ['foxes', 'herons']) {
    const def = TEAM_DEFS[team];
    squads[team] = FORMATION.map(
      (spec, i) => new Player(team, spec, i),
    );
    for (const p of squads[team]) p.placeAtKickoff(def.attackRight);
  }
  return squads;
}

// The spot a player drifts to when nobody tells them otherwise: their
// formation home, pulled toward the ball so the team shifts as a unit.
function holdingSpot(player, attackRight, ball) {
  const spot = player.homeSpot(attackRight);
  const pullX = (ball.x - PITCH_CX) * 0.16;
  const pullY = (ball.y - PITCH_CY) * 0.3;
  let x = spot.x + pullX;
  let y = spot.y + pullY;
  if (player.role === 'fw') {
    // Forwards push up when their team has the ball.
    const dir = attackRight ? 1 : -1;
    x += dir * 40;
  }
  return { x, y };
}

function goalkeeperSpot(player, attackRight, ball) {
  const ownGoalX = attackRight ? PITCH.x : PITCH.x + PITCH.w;
  const dir = attackRight ? 1 : -1;
  const x = ownGoalX + dir * 30;
  const y = clamp(ball.y, PITCH_CY - 95, PITCH_CY + 95);
  return { x, y };
}

// Try to win the ball from `carrier`. A clean tackle pops the ball loose;
// a mistimed one leaves the tackler stumbling.
export function tryTackle(tackler, carrier, ball) {
  if (tackler.tackleTimer > 0 || tackler.lungeTimer > 0) return false;
  tackler.tackleTimer = TACKLE_COOLDOWN;
  const a = angleTo(tackler.x, tackler.y, ball.x, ball.y);
  tackler.faceX = Math.cos(a);
  tackler.faceY = Math.sin(a);
  tackler.lunge(0);
  if (carrier && dist(tackler.x, tackler.y, carrier.x, carrier.y) < TACKLE_RANGE + 8) {
    // Loose ball, squirting away from the tackle.
    const kickAngle = a + (Math.random() - 0.5) * 0.9;
    ball.kick(Math.cos(kickAngle), Math.sin(kickAngle), 190, 60, carrier);
    ball.lastTouch = tackler.team;
    carrier.hasBall = false;
    carrier.stumbleTimer = 0.55;
    return true;
  }
  return false;
}

// One AI step for a single player who is not under the user's control.
// `pressGrace` is the seconds left of the no-tackle window after a
// kick-off: the presser shadows the carrier from a step away instead.
function updateAiPlayer(player, ball, dt, pressGrace) {
  const def = TEAM_DEFS[player.team];
  const myBall = ball.carrier && ball.carrier.team === player.team;
  const carrier = ball.carrier;
  if (player.role === 'gk') {
    const spot = goalkeeperSpot(player, def.attackRight, ball);
    // Rush out a little when the ball is close and coming in.
    const ownGoalX = def.attackRight ? PITCH.x : PITCH.x + PITCH.w;
    const closing = Math.abs(ball.x - ownGoalX) < 170 && ball.z < 30;
    const tx = closing ? lerp(spot.x, ball.x, 0.45) : spot.x;
    const ty = closing ? lerp(spot.y, ball.y, 0.45) : spot.y;
    player.steer(tx, ty, player.topSpeed * 0.95, dt);
    return;
  }

  if (myBall) {
    // Attacking: make a run into space ahead of the ball.
    const spot = holdingSpot(player, def.attackRight, ball);
    const dir = def.attackRight ? 1 : -1;
    player.steer(spot.x + dir * 55, spot.y, player.topSpeed * 0.85, dt);
    return;
  }

  // Defending: the closest outfield player presses the ball.
  const d = dist(player.x, player.y, ball.x, ball.y);
  const isClosest = player.closestToBall === true;
  if (isClosest && carrier) {
    if (pressGrace > 0) {
      // Shadow the carrier from a step away; no tackle yet.
      const a = angleTo(ball.x, ball.y, player.x, player.y);
      player.steer(ball.x + Math.cos(a) * 60, ball.y + Math.sin(a) * 60, player.topSpeed * 0.8, dt);
    } else {
      player.steer(ball.x + ball.vx * 0.22, ball.y + ball.vy * 0.22, player.topSpeed, dt);
      if (d < TACKLE_RANGE + 6) tryTackle(player, carrier, ball);
    }
  } else if (isClosest) {
    player.steer(ball.x, ball.y, player.topSpeed, dt);
  } else {
    const spot = holdingSpot(player, def.attackRight, ball);
    player.steer(spot.x, spot.y, player.topSpeed * 0.8, dt);
  }
}

// Mark, on each team, which outfield player is nearest the ball.
function markClosest(squads, ball) {
  for (const team of ['foxes', 'herons']) {
    let best = null;
    let bestD = Infinity;
    for (const p of squads[team]) {
      if (p.role === 'gk') continue;
      const d = dist(p.x, p.y, ball.x, ball.y);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    for (const p of squads[team]) p.closestToBall = p === best;
  }
}

export function updateSquads(squads, ball, dt, pressGrace = 0) {
  markClosest(squads, ball);
  for (const team of ['foxes', 'herons']) {
    for (const p of squads[team]) {
      p.updateTimers(dt);
      if (p.controlled || p.hasBall) continue; // driven by input or by the fixture
      updateAiPlayer(p, ball, dt, pressGrace);
    }
  }
}

// Drive the controlled player from the input vector, spending stamina on
// a sprint. Returns nothing; the player's velocity is set in place.
export function driveControlled(player, mx, my, sprint, dt) {
  const moving = Math.hypot(mx, my) > 0.1;
  const wantSprint = sprint && player.stamina > 1 && moving;
  const speed = player.topSpeed * (wantSprint ? SPRINT_SPEED / BASE_SPEED : 1)
    * (player.hasBall ? CARRY_SLOW : 1);
  if (moving) {
    const len = Math.hypot(mx, my);
    player.steer(
      player.x + (mx / len) * 60,
      player.y + (my / len) * 60,
      speed,
      dt,
    );
    if (wantSprint) player.stamina = Math.max(0, player.stamina - STAMINA_DRAIN * dt);
    else player.stamina = Math.min(100, player.stamina + STAMINA_REST * dt);
  } else {
    player.vx *= Math.exp(-8 * dt);
    player.vy *= Math.exp(-8 * dt);
    player.stamina = Math.min(100, player.stamina + STAMINA_IDLE * dt);
  }
}

// The outfield Fox nearest the ball takes control when play changes hands.
export function pickControlled(squads, ball) {
  let best = null;
  let bestD = Infinity;
  for (const p of squads.foxes) {
    if (p.role === 'gk') continue;
    const d = dist(p.x, p.y, ball.x, ball.y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}
