// Lantern Yard Football — entry point: canvas, loop, HUD and wiring.
// This file owns the frame loop and the DOM around the canvas; the match
// itself lives in fixture.js and only reports events back here.

import { Fixture } from './fixture.js';
import { Controls } from './controls.js';
import { SoundBank } from './audio.js';
import { Effects } from './effects.js';
import { drawScene } from './render.js';
import { WORLD_W, WORLD_H, TEAM_DEFS, PITCH } from './settings.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const fixture = new Fixture();
const controls = new Controls(canvas);
const sound = new SoundBank();
const effects = new Effects();

// ---- HUD elements ----
const hud = {
  score: document.getElementById('score'),
  clock: document.getElementById('clock'),
  staminaFill: document.getElementById('staminaFill'),
  staminaRow: document.getElementById('staminaRow'),
  hint: document.getElementById('hint'),
  title: document.getElementById('title'),
  goalBanner: document.getElementById('goalBanner'),
  fulltime: document.getElementById('fulltime'),
  fulltimeText: document.getElementById('fulltimeText'),
  paused: document.getElementById('paused'),
};

// ---- view: fit the 1120x760 world into the window ----
const view = { scale: 1, ox: 0, oy: 0 };
function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
  view.scale = Math.min(canvas.width / WORLD_W, canvas.height / WORLD_H);
  view.ox = (canvas.width - WORLD_W * view.scale) / 2;
  view.oy = (canvas.height - WORLD_H * view.scale) / 2;
}
window.addEventListener('resize', resize);
resize();

controls.toWorld = (clientX, clientY) => {
  const rect = canvas.getBoundingClientRect();
  const px = (clientX - rect.left) * (canvas.width / rect.width);
  const py = (clientY - rect.top) * (canvas.height / rect.height);
  return {
    x: (px - view.ox) / view.scale,
    y: (py - view.oy) / view.scale,
  };
};

function mouseWorld() {
  if (!controls.mouseIn) return null;
  return controls.toWorld(controls.mouseClient.x, controls.mouseClient.y);
}

// ---- fixed scenes for screenshots (?shot=start|play|goal|end) ----
const shot = new URLSearchParams(window.location.search).get('shot');
if (shot) fixture.applyShotScene(shot);
// A goal scene opens mid-celebration, so its confetti is already falling.
if (fixture.phase === 'goal') {
  const goalX = fixture.lastGoal === 'foxes' ? PITCH.x + PITCH.w : PITCH.x;
  effects.goalBurst(goalX, 380);
}

// ---- match events: sound and banners ----
function handleEvents() {
  for (const event of fixture.events) {
    if (event === 'whistle-start') sound.whistle(1);
    else if (event === 'whistle-end') sound.whistle(3);
    else if (event === 'kick') sound.kick(0.8);
    else if (event === 'pass') sound.passTick();
    else if (event === 'goal') {
      sound.cheer();
      const goalX = fixture.lastGoal === 'foxes'
        ? PITCH.x + PITCH.w
        : PITCH.x;
      effects.goalBurst(goalX, 380);
    }
  }
  fixture.events.length = 0;
}

// ---- HUD text, updated only when it changes ----
const lastHud = { score: '', clock: '', hint: '', stamina: -1 };
function updateHud() {
  const score = `${TEAM_DEFS.foxes.short} ${fixture.score.foxes} – ${fixture.score.herons} ${TEAM_DEFS.herons.short}`;
  if (score !== lastHud.score) {
    hud.score.textContent = score;
    lastHud.score = score;
  }
  const clock = fixture.clockText();
  if (clock !== lastHud.clock) {
    hud.clock.textContent = clock;
    lastHud.clock = clock;
  }
  const stamina = fixture.controlled ? Math.round(fixture.controlled.stamina) : 100;
  if (stamina !== lastHud.stamina) {
    hud.staminaFill.style.width = `${stamina}%`;
    hud.staminaFill.style.background = stamina < 25 ? '#ff5a5a' : '#ffd76e';
    lastHud.stamina = stamina;
  }
  let hint = '';
  if (fixture.phase === 'title') hint = 'Press Enter or click to kick off';
  else if (fixture.phase === 'fulltime') hint = 'Press R to play again';
  else if (fixture.paused) hint = 'Paused — P to resume';
  else if (fixture.phase === 'goal') hint = fixture.goalBannerText();
  else if (fixture.ball.carrier && fixture.ball.carrier.team === 'foxes') hint = 'WASD move · Shift sprint · Click pass · Space hold to shoot · Z tackle · Q switch';
  else hint = 'WASD move · Shift sprint · Z tackle · Q switch — win the ball back';
  if (hint !== lastHud.hint) {
    hud.hint.textContent = hint;
    lastHud.hint = hint;
  }

  hud.title.style.display = fixture.phase === 'title' ? 'flex' : 'none';
  hud.goalBanner.style.display = fixture.phase === 'goal' ? 'block' : 'none';
  if (fixture.phase === 'goal') hud.goalBanner.textContent = fixture.goalBannerText();
  hud.fulltime.style.display = fixture.phase === 'fulltime' ? 'flex' : 'none';
  if (fixture.phase === 'fulltime') {
    hud.fulltimeText.textContent = fixture.resultText();
  }
  hud.paused.style.display = fixture.paused && fixture.phase === 'playing' ? 'block' : 'none';
  hud.staminaRow.style.display = fixture.phase === 'playing' ? 'flex' : 'none';
}

// ---- main loop ----
let lastTime = performance.now();
let elapsed = 0;

function frame(now) {
  const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
  lastTime = now;
  elapsed += dt;

  // Global keys.
  if (controls.wasPressed('Enter')) {
    sound.ensure();
    if (fixture.phase === 'title' || fixture.phase === 'fulltime') fixture.startMatch();
  }
  if (controls.wasPressed('KeyR')) {
    sound.ensure();
    if (fixture.phase === 'fulltime' || fixture.phase === 'playing' || fixture.phase === 'goal') {
      fixture.startMatch();
    }
  }
  if (controls.wasPressed('KeyP')) fixture.paused = !fixture.paused;
  if (controls.wasPressed('KeyM')) sound.setMuted(!sound.muted);
  if (controls.gesture) sound.ensure();
  if (controls.wasPressed('Space')) sound.ensure();

  // Click on the title or full-time screen kicks off.
  if (controls.gesture && (fixture.phase === 'title' || fixture.phase === 'fulltime')) {
    if (controls.wasPressed('Enter')) {
      // handled above
    } else if (controls.passAim) {
      controls.consumePassAim();
      sound.ensure();
      fixture.startMatch();
    }
  }

  controls.chargeShot(dt);
  const input = {
    move: controls.moveVector(),
    sprint: controls.sprinting,
    tackle: controls.consumeTackle(),
    switch: controls.consumeSwitch(),
    passAim: controls.consumePassAim(),
    shootPower: controls.consumeShoot(),
  };
  fixture.update(dt, input);
  effects.ballTrail(fixture.ball, dt);
  effects.update(dt);
  handleEvents();

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(view.scale, 0, 0, view.scale, view.ox, view.oy);
  drawScene(ctx, fixture, effects, elapsed, mouseWorld());
  updateHud();
  controls.endFrame();
  requestAnimationFrame(frame);
}

// A handle for automated play-testing; the game never reads it itself.
window.__lantern = { fixture, controls, effects, version: 1 };

requestAnimationFrame(frame);
