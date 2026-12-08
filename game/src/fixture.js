// Lantern Yard Football — the match: phases, score, clock and possession.
// The Fixture owns the ball and both squads and turns input into football:
// kick-off, passes, shots, tackles, goals and full time. It reports what
// happened through `events`, which the entry point turns into sound and
// on-screen banners.

import { Ball } from './ball.js';
import {
  buildSquads, updateSquads, driveControlled, tryTackle, pickControlled,
} from './squad.js';
import {
  PITCH, PITCH_CX, PITCH_CY, TEAM_DEFS, MATCH_SECONDS,
  GOAL_PAUSE_SECONDS, clamp, dist, angleTo, formatClock,
} from './settings.js';

const TRAP_RADIUS = 22;
const TRAP_SPEED = 460;
const BLOCK_RADIUS = 18;
const PASS_SPEED = 500;

export class Fixture {
  constructor() {
    this.ball = new Ball();
    this.squads = buildSquads();
    this.score = { foxes: 0, herons: 0 };
    this.clock = MATCH_SECONDS;
    this.phase = 'title'; // title | playing | goal | fulltime
    this.paused = false;
    this.goalTimer = 0;
    this.lastGoal = null;
    this.excitement = 0;
    this.events = [];
    this.controlled = null;
    this.possessionTime = 0;
    this.pressGrace = 0; // seconds after a kick-off during which nobody tackles
    this.deflectCooldown = 0;
    this.switchTimer = 0;
    this.kickoff('foxes');
    this.setControlled(pickControlled(this.squads, this.ball));
  }

  setControlled(player) {
    if (!player) return;
    for (const p of this.squads.foxes) p.controlled = false;
    player.controlled = true;
    this.controlled = player;
  }

  // Everyone back to formation; the named team kicks off from the centre.
  kickoff(team) {
    for (const side of ['foxes', 'herons']) {
      for (const p of this.squads[side]) {
        p.placeAtKickoff(TEAM_DEFS[side].attackRight);
        p.hasBall = false;
      }
    }
    this.ball.reset(PITCH_CX, PITCH_CY);
    const kicker = this.squads[team][3]; // the number 9, on the ball
    // The kicker stands on the centre spot, not at his formation home;
    // the other side's forwards wait outside the centre circle.
    kicker.x = PITCH_CX;
    kicker.y = PITCH_CY;
    kicker.faceX = TEAM_DEFS[team].attackRight ? 1 : -1;
    kicker.faceY = 0;
    const other = team === 'foxes' ? 'herons' : 'foxes';
    const dir = TEAM_DEFS[other].attackRight ? 1 : -1;
    this.squads[other][3].x = PITCH_CX + dir * 95;
    this.squads[other][3].y = PITCH_CY - 45;
    this.squads[other][4].x = PITCH_CX + dir * 95;
    this.squads[other][4].y = PITCH_CY + 45;
    this.givePossession(kicker);
    this.possessionTime = 0;
    this.pressGrace = 2.0; // a moment to settle before the press arrives
  }

  startMatch() {
    this.score = { foxes: 0, herons: 0 };
    this.clock = MATCH_SECONDS;
    this.phase = 'playing';
    this.paused = false;
    this.lastGoal = null;
    this.excitement = 0.25;
    this.kickoff('foxes');
    this.setControlled(pickControlled(this.squads, this.ball));
    this.events.push('whistle-start');
  }

  givePossession(player) {
    for (const side of ['foxes', 'herons']) {
      for (const p of this.squads[side]) p.hasBall = false;
    }
    this.ball.carrier = player;
    this.ball.lastTouch = player.team;
    player.hasBall = true;
    player.windingUp = false;
    this.possessionTime = 0;
    if (player.team === 'foxes' && player.role !== 'gk') {
      this.setControlled(player);
    }
  }

  releaseBall() {
    if (this.ball.carrier) this.ball.carrier.hasBall = false;
    this.ball.carrier = null;
  }

  // ---- actions the player triggers ----

  passTo(from, to) {
    const leadX = to.x + to.vx * 0.25;
    const leadY = to.y + to.vy * 0.25;
    const dx = leadX - from.x;
    const dy = leadY - from.y;
    this.releaseBall();
    this.ball.kick(dx, dy, PASS_SPEED, 110, from);
    this.ball.lastTouch = from.team;
    this.events.push('pass');
  }

  // Pass toward a world point: the teammate best lined up with that
  // direction receives it. Clicking near a teammate passes to them.
  doPass(aim) {
    const carrier = this.ball.carrier;
    if (!carrier || carrier.team !== 'foxes' || carrier.role === 'gk') return;
    const ax = aim.x - carrier.x;
    const ay = aim.y - carrier.y;
    const aimLen = Math.hypot(ax, ay) || 1;
    let best = null;
    let bestScore = -Infinity;
    for (const mate of this.squads.foxes) {
      if (mate === carrier || mate.role === 'gk') continue;
      const dx = mate.x - carrier.x;
      const dy = mate.y - carrier.y;
      const d = Math.hypot(dx, dy) || 1;
      const align = (dx * ax + dy * ay) / (d * aimLen);
      const score = align - d * 0.0004;
      if (score > bestScore) {
        bestScore = score;
        best = mate;
      }
    }
    if (best) this.passTo(carrier, best);
  }

  // Shoot at the Herons' goal. `power` is 0..1 from how long Space was
  // held; `aimY` is -1..1 from the movement keys, steering the shot.
  doShoot(power, aimY) {
    const carrier = this.ball.carrier;
    if (!carrier || carrier.team !== 'foxes') return;
    const goalX = PITCH.x + PITCH.w;
    const goalY = PITCH_CY + clamp(aimY, -1, 1) * 52;
    const dx = goalX - carrier.x;
    const dy = goalY - carrier.y;
    this.releaseBall();
    this.ball.kick(dx, dy, 430 + power * 390, 150 + power * 170, carrier);
    this.ball.lastTouch = 'foxes';
    this.events.push('kick');
  }

  // The AI's shot: same shape as the player's, aimed at a corner — and
  // sometimes wide, so not every break ends in a goal.
  aiShoot(carrier) {
    const def = TEAM_DEFS[carrier.team];
    const goalX = def.attackRight ? PITCH.x + PITCH.w : PITCH.x;
    const corner = Math.random() < 0.5 ? -1 : 1;
    const wide = Math.random() < 0.2;
    const goalY = PITCH_CY + corner * (wide ? GOAL_HALF + 26 : 26 + Math.random() * 42);
    this.releaseBall();
    this.ball.kick(goalX - carrier.x, goalY - carrier.y, 580, 200, carrier);
    this.ball.lastTouch = carrier.team;
    this.events.push('kick');
  }

  // ---- the frame ----

  update(dt, input) {
    this.excitement = Math.max(0, this.excitement - dt * 0.1);
    this.deflectCooldown = Math.max(0, this.deflectCooldown - dt);
    this.pressGrace = Math.max(0, this.pressGrace - dt);
    this.switchTimer = Math.max(0, this.switchTimer - dt);
    if (this.paused) return;

    if (this.phase === 'goal') {
      this.goalTimer -= dt;
      this.ball.update(dt);
      if (this.goalTimer <= 0) {
        this.phase = 'playing';
        this.kickoff(this.lastGoal === 'foxes' ? 'herons' : 'foxes');
        this.setControlled(pickControlled(this.squads, this.ball));
      }
      return;
    }
    if (this.phase !== 'playing') return;

    this.clock -= dt;
    if (this.clock <= 0) {
      this.clock = 0;
      this.phase = 'fulltime';
      this.excitement = 0.6;
      this.events.push('whistle-end');
      return;
    }

    const carrier = this.ball.carrier;
    if (carrier) this.possessionTime += dt;

    // The user's player.
    if (this.controlled) {
      driveControlled(this.controlled, input.move.x, input.move.y, input.sprint, dt);
      if (input.tackle && this.ball.carrier && this.ball.carrier.team !== 'foxes') {
        if (tryTackle(this.controlled, this.ball.carrier, this.ball)) {
          this.releaseBall();
          this.events.push('kick');
        }
      }
      if (input.switch && this.switchTimer <= 0) {
        this.switchTimer = 0.25;
        this.cycleControlled();
      }
      if (input.passAim) this.doPass(input.passAim);
      if (input.shootPower !== null && input.shootPower !== undefined) {
        this.doShoot(input.shootPower, input.move.y);
      }
    }

    // An AI carrier dribbles up the pitch and shoots when in range.
    if (carrier && !carrier.controlled) this.driveAiCarrier(carrier, dt);

    updateSquads(this.squads, this.ball, dt, this.pressGrace);

    // Loose ball: trap it, or block a hard shot.
    if (!this.ball.carrier) {
      this.tryTrapOrBlock();
    }

    const goal = this.ball.update(dt);
    if (goal === 'goal-foxes') this.onGoal('foxes');
    else if (goal === 'goal-herons') this.onGoal('herons');

    // Control follows the ball when play changes hands.
    if (this.ball.carrier && this.ball.carrier.team === 'foxes' && this.ball.carrier.role !== 'gk') {
      this.setControlled(this.ball.carrier);
    } else if (this.controlled) {
      const d = dist(this.controlled.x, this.controlled.y, this.ball.x, this.ball.y);
      if (d > 320) this.setControlled(pickControlled(this.squads, this.ball));
    }
  }

  cycleControlled() {
    const outfield = this.squads.foxes
      .filter((p) => p.role !== 'gk')
      .sort((a, b) => dist(a.x, a.y, this.ball.x, this.ball.y) - dist(b.x, b.y, this.ball.x, this.ball.y));
    const i = outfield.indexOf(this.controlled);
    this.setControlled(outfield[(i + 1) % outfield.length]);
  }

  driveAiCarrier(carrier, dt) {
    const def = TEAM_DEFS[carrier.team];
    if (carrier.role === 'gk') {
      // A keeper never holds the ball: distribute to a defender.
      if (this.possessionTime > 1.0) {
        const mates = this.squads[carrier.team].filter((p) => p.role === 'df');
        if (mates.length > 0) this.passTo(carrier, mates[0]);
      }
      return;
    }
    const goalX = def.attackRight ? PITCH.x + PITCH.w : PITCH.x;
    const goalY = PITCH_CY + Math.sin(this.clock * 1.3 + carrier.slot) * 44;
    const dGoal = dist(carrier.x, carrier.y, goalX, goalY);
    // Pressed? Lay it off to a teammate in space.
    const nearestFoe = this.nearestFoe(carrier);
    if (nearestFoe && nearestFoe < 30 && Math.random() < 0.5) {
      const mates = this.squads[carrier.team].filter((p) => p !== carrier && p.role !== 'gk');
      if (mates.length > 0) {
        this.passTo(carrier, mates[Math.floor(Math.random() * mates.length)]);
        return;
      }
    }
    if (dGoal < 230) {
      // In range: wind up for half a second or so, dribbling closer,
      // then shoot. The pause gives a defender time to get a foot in.
      if (carrier.aiAct <= 0) {
        if (!carrier.windingUp) {
          carrier.windingUp = true;
          carrier.aiAct = 0.5 + Math.random() * 0.6;
        } else {
          carrier.windingUp = false;
          this.aiShoot(carrier);
          return;
        }
      }
      carrier.steer(goalX, goalY, carrier.topSpeed * 0.7, dt);
      return;
    }
    carrier.windingUp = false;
    carrier.steer(goalX, goalY, carrier.topSpeed * 0.92, dt);
  }

  nearestFoe(player) {
    const foes = this.squads[player.team === 'foxes' ? 'herons' : 'foxes'];
    let best = Infinity;
    for (const f of foes) {
      const d = dist(player.x, player.y, f.x, f.y);
      if (d < best) best = d;
    }
    return best;
  }

  tryTrapOrBlock() {
    const ball = this.ball;
    if (ball.z > 40) return;
    let best = null;
    let bestD = Infinity;
    for (const side of ['foxes', 'herons']) {
      for (const p of this.squads[side]) {
        // The player who just kicked it may not take it straight back.
        if (ball.grace > 0 && p === ball.noTrap) continue;
        const d = dist(p.x, p.y, ball.x, ball.y);
        if (d < bestD) {
          bestD = d;
          best = p;
        }
      }
    }
    if (!best) return;
    if (ball.speed >= TRAP_SPEED) {
      // Too hot to trap: a body in the way blocks it. Keepers cover
      // more of the goal than an outfield player does.
      const blockR = best.role === 'gk' ? 28 : BLOCK_RADIUS;
      if (bestD < blockR && this.deflectCooldown <= 0) {
        this.deflectCooldown = 0.4;
        const a = angleTo(ball.x, ball.y, best.x, best.y) + Math.PI;
        ball.kick(Math.cos(a), Math.sin(a), 240, 90, best);
        ball.lastTouch = best.team;
        this.events.push('kick');
      }
      return;
    }
    if (bestD < TRAP_RADIUS && ball.z < 16) {
      this.givePossession(best);
    }
  }

  onGoal(team) {
    this.releaseBall();
    this.score[team] += 1;
    this.lastGoal = team;
    this.phase = 'goal';
    this.goalTimer = GOAL_PAUSE_SECONDS;
    this.excitement = 1;
    this.events.push('goal');
    for (const p of this.squads[team]) p.celebrate = GOAL_PAUSE_SECONDS;
  }

  resultText() {
    const f = this.score.foxes;
    const h = this.score.herons;
    if (f > h) return `Amber Foxes win ${f}–${h}`;
    if (h > f) return `Teal Herons win ${h}–${f}`;
    return `It ends level ${f}–${f}`;
  }

  goalBannerText() {
    const team = this.lastGoal;
    return `GOAL! ${TEAM_DEFS[team].name} ${this.score.foxes}–${this.score.herons}`;
  }

  clockText() {
    return formatClock(this.clock);
  }

  // ---- fixed scenes for screenshots: deterministic, no randomness ----

  applyShotScene(name) {
    const place = (team, spots) => {
      spots.forEach(([x, y], i) => {
        const p = this.squads[team][i];
        p.x = x;
        p.y = y;
        p.vx = 0;
        p.vy = 0;
        p.faceX = TEAM_DEFS[team].attackRight ? 1 : -1;
        p.faceY = 0;
        p.hasBall = false;
        p.celebrate = 0;
      });
    };
    if (name === 'play') {
      this.phase = 'playing';
      this.score = { foxes: 1, herons: 0 };
      this.clock = 84;
      this.excitement = 0.35;
      place('foxes', [[120, 380], [330, 250], [330, 510], [640, 300], [700, 360]]);
      place('herons', [[1000, 380], [760, 240], [760, 520], [520, 300], [480, 470]]);
      this.ball.reset(700, 360);
      this.givePossession(this.squads.foxes[4]);
      this.setControlled(this.squads.foxes[4]);
    } else if (name === 'goal') {
      this.phase = 'goal';
      this.goalTimer = 2.2;
      this.score = { foxes: 2, herons: 1 };
      this.clock = 47;
      this.lastGoal = 'foxes';
      this.excitement = 1;
      place('foxes', [[120, 380], [600, 250], [620, 520], [980, 330], [960, 430]]);
      place('herons', [[1000, 300], [900, 250], [880, 540], [700, 300], [650, 480]]);
      for (const p of this.squads.foxes) p.celebrate = 2.2;
      this.ball.reset(PITCH.x + PITCH.w + 14, PITCH_CY + 10);
      this.releaseBall();
      this.setControlled(this.squads.foxes[4]);
    } else if (name === 'end') {
      this.phase = 'fulltime';
      this.score = { foxes: 3, herons: 2 };
      this.clock = 0;
      this.excitement = 0.5;
      place('foxes', [[140, 380], [380, 260], [380, 500], [700, 320], [760, 430]]);
      place('herons', [[1000, 380], [640, 240], [660, 530], [520, 340], [470, 460]]);
      this.ball.reset(PITCH_CX, PITCH_CY);
      this.releaseBall();
      this.setControlled(this.squads.foxes[4]);
    } else {
      // 'start' and anything else: the title screen, ready to kick off.
      this.phase = 'title';
      this.score = { foxes: 0, herons: 0 };
      this.clock = MATCH_SECONDS;
      this.excitement = 0.15;
      this.kickoff('foxes');
      this.setControlled(pickControlled(this.squads, this.ball));
    }
  }
}
