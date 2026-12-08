// Lantern Yard Football — tuning, dimensions and tiny helpers.
// One place for every number the rest of the game shares, so a balance
// change never means hunting through the physics, the AI and the drawing.

export const WORLD_W = 1120;
export const WORLD_H = 760;

export const PITCH = { x: 80, y: 80, w: 960, h: 600 };
export const PITCH_CX = PITCH.x + PITCH.w / 2;
export const PITCH_CY = PITCH.y + PITCH.h / 2;

export const GOAL_HALF = 72; // half the height of a goal mouth, in world units
export const GOAL_DEPTH = 30; // how far the net sticks out past the line
export const CROSSBAR_Z = 34; // a ball above this height sails over the bar
export const PLAYER_R = 13;
export const BALL_R = 7;

export const MATCH_SECONDS = 180; // one 3-minute half, clock counts down
export const GOAL_PAUSE_SECONDS = 2.6;

export const TEAM_DEFS = {
  foxes: {
    name: 'Amber Foxes',
    short: 'FOX',
    shirt: '#f2a007',
    trim: '#7a4a00',
    shorts: '#22303c',
    skin: '#f2c89b',
    attackRight: true,
  },
  herons: {
    name: 'Teal Herons',
    short: 'HER',
    shirt: '#0fb5a3',
    trim: '#073b34',
    shorts: '#12343c',
    skin: '#e8b98d',
    attackRight: false,
  },
};

// Roles, in order: goalkeeper, two defenders, two forwards. The number is
// the shirt number; the spot is the formation home, in fractions of the
// team's own half measured from its own goal line.
export const FORMATION = [
  { role: 'gk', number: 1, fx: 0.05, fy: 0.5 },
  { role: 'df', number: 2, fx: 0.3, fy: 0.28 },
  { role: 'df', number: 3, fx: 0.3, fy: 0.72 },
  { role: 'fw', number: 9, fx: 0.62, fy: 0.32 },
  { role: 'fw', number: 10, fx: 0.62, fy: 0.68 },
];

export function clamp(v, a, b) {
  return v < a ? a : v > b ? b : v;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

export function angleTo(ax, ay, bx, by) {
  return Math.atan2(by - ay, bx - ax);
}

// Deterministic pseudo-random generator, so crowd dots and screenshot
// scenes look the same on every load.
export function mulberry32(seed) {
  let s = seed >>> 0;
  return function next() {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function formatClock(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r < 10 ? '0' : ''}${r}`;
}
