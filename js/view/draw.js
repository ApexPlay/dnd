// Drawing: the island you plan on, and the battle floor, painted like a board game. Everything is drawn
// in code, so there are no pictures to load. The view only reads the game; it never changes it.
// What does not move is painted once into a hidden canvas; each frame only adds what does.
import { W, H } from '../sim/grid.js';
import { CLASSES, DUNGEONS } from '../data.js';
import { Rng } from '../sim/rng.js';

export const SITES = {
  town: { x: 0.27, y: 0.6 }, warren: { x: 0.63, y: 0.74 }, crypt: { x: 0.76, y: 0.42 }, lair: { x: 0.44, y: 0.2 },
};
const MONSTER_COLORS = {
  goblin: '#6fae4a', archer: '#5b8f3d', wolf: '#8f8f9a', skeleton: '#e8e4d4', orc: '#4e7a3a',
  darkmage: '#6a3d8f', ogre: '#b99a6a', whelp: '#c4453a',
};

const INK = '#2b1c12', PAPER = '#f2e5c9', CREAM = '#f6ead2', EMBER = '#e2703a', BRASS = '#d3a64a';
const SKIN = '#e2b48c', SOOT = '#17100c';
const SEA = ['#1f5a63', '#2f7f82', '#6fb3a6']; // deep, mid, shallow
const LAND = { sand: '#e3c98d', grass: '#8fa650', grass2: '#7b9444', light: '#a9bb62', path: '#d9b777', cliff: '#8a5f3c' };
const THEMES = {
  warren: { floor: ['#8a6a47', '#82623f', '#917250'], line: '#6b4e31', wall: '#4f3724', wallTop: '#6d4d32', rock: ['#a58a68', '#755a3e'], glow: '#ffb04d' },
  crypt: { floor: ['#7d8087', '#74777f', '#868990'], line: '#5b5e66', wall: '#3b3e48', wallTop: '#585c68', rock: ['#a6a9b0', '#666a73'], glow: '#8fd6c4' },
  lair: { floor: ['#5e4a48', '#564240', '#67524e'], line: '#3d2c2b', wall: '#2b1c1e', wallTop: '#4a3233', rock: ['#83686a', '#483637'], glow: '#ff6a2a' },
};
const serif = (n) => `700 ${n}px "Palatino Linotype", Palatino, Georgia, serif`;
const TAU = Math.PI * 2;

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
/** Blends two '#rrggbb' colours, `k` of the way from the first to the second. */
const mix = (a, b, k) => {
  const p = parseInt(a.slice(1), 16), q = parseInt(b.slice(1), 16);
  const ch = (s) => Math.round(((p >> s) & 255) * (1 - k) + ((q >> s) & 255) * k);
  return `#${((1 << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).slice(1)}`;
};
const rgba = (hex, a) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};

const trace = (c, pts, open) => {
  c.beginPath();
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  if (!open) c.closePath();
};
const fillPoly = (c, pts, fill) => { trace(c, pts); c.fillStyle = fill; c.fill(); };
const circle = (c, x, y, r, fill, stroke, lw) => {
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { if (lw) c.lineWidth = lw; c.strokeStyle = stroke; c.stroke(); }
};
const ellipse = (c, x, y, rx, ry, fill, stroke, lw) => {
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, TAU);
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { if (lw) c.lineWidth = lw; c.strokeStyle = stroke; c.stroke(); }
};
const stroke = (c, pts, color, w) => {
  trace(c, pts, true);
  c.strokeStyle = color; c.lineWidth = w; c.lineCap = 'round'; c.lineJoin = 'round';
  c.stroke();
};

/** Fills the current path in three tones (light upper left, shade lower right) and inks its edge. */
function tone(c, fill, x0, y0, x1, y1, lw) {
  c.fillStyle = fill;
  c.fill();
  // ink first: the shading below starts new paths, and restore() does not bring this one back
  if (lw) { c.lineWidth = lw; c.strokeStyle = INK; c.lineJoin = 'round'; c.stroke(); }
  c.save();
  c.clip();
  const w = x1 - x0, h = y1 - y0;
  fillPoly(c, [[x1, y0 + h * 0.3], [x1, y1], [x0 + w * 0.3, y1]], 'rgba(0,0,0,0.22)');
  fillPoly(c, [[x0, y0], [x0 + w * 0.65, y0], [x0, y0 + h * 0.6]], 'rgba(255,255,255,0.2)');
  c.restore();
}
function shape(c, pts, fill, lw) {
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  trace(c, pts);
  tone(c, fill, Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys), lw);
}
function oval(c, x, y, rx, ry, fill, lw) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, TAU);
  tone(c, fill, x - rx, y - ry, x + rx, y + ry, lw);
}
/** A rounded bar: a limb, a haft or a post. */
function bar(c, pts, color, w, lw) {
  stroke(c, pts, INK, w + lw * 2);
  stroke(c, pts, color, w);
}

// --- the little people ----------------------------------------------------------------
// Each is drawn facing right in units of its size, feet at (0, 0). Monsters are mirrored.

const TOPS = { fighter: 1.2, wizard: 1.38, cleric: 1.06, rogue: 0.92, ranger: 1.12, goblin: 0.84, archer: 0.86, wolf: 0.74, skeleton: 1.05, orc: 1.2, darkmage: 1.08, ogre: 1.35, whelp: 1.24 };

const eyes = (c, y, color, r = 0.022, dx = 0.02) => { for (const x of [-0.045, 0.065]) circle(c, x + dx, y, r, color); };
const legs = (c, color, lw, spread = 0.09, hip = -0.28, w = 0.12) => {
  for (const s of [-1, 1]) bar(c, [[s * spread, hip], [s * spread * 1.15, -w / 2]], color, w, lw);
};
const torso = (c, color, lw, top = 0.34, foot = 0.26, y0 = -0.66, y1 = -0.26) =>
  shape(c, [[-top / 2 + 0.04, y0], [top / 2 - 0.04, y0], [top / 2, y0 + 0.07], [foot / 2, y1], [-foot / 2, y1], [-top / 2, y0 + 0.07]], color, lw);
const arm = (c, pts, color, lw, hand = SKIN) => {
  bar(c, pts, color, 0.1, lw);
  circle(c, pts[pts.length - 1][0], pts[pts.length - 1][1], 0.055, hand, INK, lw);
};
const sword = (c, x, y, tx, ty, blade, lw, w = 0.07) => {
  const dx = tx - x, dy = ty - y, n = Math.hypot(dx, dy), ux = dx / n, uy = dy / n;
  const px = -uy * w / 2, py = ux * w / 2;
  shape(c, [[x + px, y + py], [tx - ux * w + px, ty - uy * w + py], [tx, ty], [tx - ux * w - px, ty - uy * w - py], [x - px, y - py]], blade, lw);
  bar(c, [[x - uy * 0.09, y + ux * 0.09], [x + uy * 0.09, y - ux * 0.09]], BRASS, 0.035, lw * 0.6);
  bar(c, [[x, y], [x - ux * 0.11, y - uy * 0.11]], '#6b4a2a', 0.04, lw * 0.6);
};
const bow = (c, x, y, r, lw) => {
  const a = 1.25;
  c.beginPath(); c.arc(x - r * 0.55, y, r, -a, a);
  c.lineCap = 'round';
  c.strokeStyle = INK; c.lineWidth = 0.05 + lw * 2; c.stroke();
  c.strokeStyle = '#8a5a3c'; c.lineWidth = 0.05; c.stroke();
  const ex = x - r * 0.55 + Math.cos(a) * r, ey = Math.sin(a) * r;
  stroke(c, [[ex, y - ey], [ex, y + ey]], CREAM, 0.018);
};

const ART = {
  fighter(c, col, lw) {
    shape(c, [[-0.14, -0.66], [0.06, -0.66], [0.02, -0.14], [-0.4, -0.08]], '#a9332a', lw);
    legs(c, '#6d747c', lw);
    arm(c, [[-0.14, -0.58], [-0.3, -0.5]], '#b9c0c7', lw);
    sword(c, -0.32, -0.54, -0.46, -1.18, '#e4e8ee', lw, 0.09);
    torso(c, '#b9c0c7', lw, 0.36);
    bar(c, [[-0.13, -0.3], [0.13, -0.3]], col, 0.05, lw * 0.6);
    circle(c, 0, -0.8, 0.15, SKIN, INK, lw);
    eyes(c, -0.78, INK);
    c.beginPath(); c.arc(0, -0.82, 0.165, Math.PI, TAU); c.closePath();
    tone(c, '#b9c0c7', -0.17, -0.99, 0.17, -0.82, lw);
    shape(c, [[-0.02, -0.98], [-0.2, -1.08], [-0.28, -0.92], [-0.1, -0.96], [0.05, -0.96]], '#c4392c', lw);
    shape(c, [[0.08, -0.62], [0.36, -0.62], [0.35, -0.38], [0.22, -0.18], [0.09, -0.38]], col, lw);
    stroke(c, [[0.22, -0.57], [0.22, -0.28]], CREAM, 0.04);
  },
  wizard(c, col, lw) {
    const robe = '#3b3f8f';
    bar(c, [[0.33, -0.02], [0.33, -1.02]], '#8a5a3c', 0.05, lw);
    circle(c, 0.33, -1.09, 0.085, '#7ff0ff', INK, lw);
    circle(c, 0.31, -1.11, 0.028, '#ffffff');
    shape(c, [[-0.13, -0.66], [0.13, -0.66], [0.25, -0.03], [-0.25, -0.03]], robe, lw);
    stroke(c, [[-0.22, -0.09], [0.22, -0.09]], col, 0.04);
    arm(c, [[0.1, -0.58], [0.32, -0.46]], robe, lw);
    circle(c, 0, -0.8, 0.15, SKIN, INK, lw);
    eyes(c, -0.81, INK);
    shape(c, [[-0.13, -0.77], [0, -0.73], [0.15, -0.77], [0.1, -0.56], [0.02, -0.45], [-0.08, -0.6]], '#f1eee6', lw);
    ellipse(c, 0, -0.9, 0.27, 0.06, robe, INK, lw);
    shape(c, [[-0.16, -0.91], [-0.05, -1.2], [-0.17, -1.36], [0.06, -1.25], [0.16, -0.91]], robe, lw);
    stroke(c, [[-0.14, -0.95], [0.14, -0.95]], BRASS, 0.045);
  },
  cleric(c, col, lw) {
    legs(c, '#7a5f3f', lw);
    arm(c, [[-0.14, -0.58], [-0.27, -0.44]], col, lw);
    torso(c, col, lw, 0.36);
    shape(c, [[-0.09, -0.66], [0.1, -0.66], [0.12, -0.15], [-0.11, -0.15]], '#f1e8d0', lw);
    bar(c, [[0.005, -0.55], [0.005, -0.28]], BRASS, 0.045, lw * 0.5);
    bar(c, [[-0.06, -0.47], [0.07, -0.47]], BRASS, 0.045, lw * 0.5);
    circle(c, 0, -0.8, 0.15, SKIN, INK, lw);
    eyes(c, -0.79, INK);
    c.beginPath(); c.arc(0, -0.82, 0.155, Math.PI * 1.02, Math.PI * 1.98);
    c.strokeStyle = INK; c.lineWidth = 0.065; c.stroke();
    c.strokeStyle = '#ffd86a'; c.lineWidth = 0.04; c.stroke();
    bar(c, [[0.3, -0.34], [0.38, -0.88]], '#8a5a3c', 0.05, lw);
    oval(c, 0.39, -0.93, 0.1, 0.1, '#c5cbd2', lw);
    arm(c, [[0.14, -0.58], [0.32, -0.46]], col, lw);
    oval(c, -0.3, -0.42, 0.18, 0.18, '#b9c0c7', lw);
    circle(c, -0.3, -0.42, 0.06, BRASS, INK, lw * 0.7);
  },
  rogue(c, col, lw) {
    const teal = '#1f6b66';
    c.scale(1, 0.9);
    shape(c, [[-0.12, -0.66], [0.02, -0.66], [-0.06, -0.18], [-0.34, -0.14]], mix(teal, INK, 0.3), lw);
    bar(c, [[-0.08, -0.3], [-0.2, -0.2], [-0.2, -0.06]], '#3d3128', 0.11, lw);
    bar(c, [[0.08, -0.3], [0.22, -0.22], [0.18, -0.06]], '#3d3128', 0.11, lw);
    torso(c, '#4a3b30', lw, 0.32);
    bar(c, [[-0.12, -0.32], [0.12, -0.32]], col, 0.05, lw * 0.6);
    shape(c, [[-0.2, -0.7], [-0.17, -0.94], [0.01, -1.03], [0.17, -0.92], [0.2, -0.72], [0.08, -0.64], [-0.08, -0.64]], teal, lw);
    ellipse(c, 0.035, -0.8, 0.11, 0.12, '#6e4a38');
    eyes(c, -0.8, CREAM, 0.022);
    for (const s of [-1, 1]) {
      arm(c, [[s * 0.13, -0.58], [s * 0.3, -0.42]], teal, lw);
      sword(c, s * 0.34, -0.45, s * 0.5, -0.74, '#dfe3ea', lw, 0.06);
    }
  },
  ranger(c, col, lw) {
    const cloak = '#3f6b2c';
    bar(c, [[-0.16, -0.36], [-0.3, -0.72]], '#8a5a3c', 0.12, lw);
    for (const d of [-0.05, 0.03]) stroke(c, [[-0.31 + d, -0.75], [-0.37 + d, -0.9]], CREAM, 0.03);
    shape(c, [[-0.14, -0.66], [0.1, -0.66], [0.0, -0.14], [-0.34, -0.1]], cloak, lw);
    legs(c, '#6b4a2a', lw);
    torso(c, col, lw, 0.32);
    circle(c, 0, -0.8, 0.15, SKIN, INK, lw);
    eyes(c, -0.79, INK);
    c.beginPath(); c.arc(0, -0.84, 0.16, Math.PI, TAU); c.closePath();
    tone(c, cloak, -0.16, -1, 0.16, -0.84, lw);
    bar(c, [[-0.16, -0.85], [0.21, -0.86]], cloak, 0.035, lw * 0.6);
    shape(c, [[-0.08, -0.96], [-0.34, -1.12], [-0.18, -0.94]], '#d2503c', lw * 0.7);
    bow(c, 0.37, -0.5, 0.42, lw);
    arm(c, [[0.12, -0.56], [0.33, -0.5]], cloak, lw);
  },
  goblin(c, col, lw, o) { goblin(c, col, lw, o, false); },
  archer(c, col, lw, o) { goblin(c, col, lw, o, true); },
  wolf(c, col, lw) {
    const dark = mix(col, INK, 0.3), light = mix(col, CREAM, 0.35);
    shape(c, [[-0.3, -0.38], [-0.4, -0.56], [-0.5, -0.72], [-0.58, -0.58], [-0.5, -0.4], [-0.34, -0.26]], col, lw);
    for (const [hip, foot] of [[-0.17, -0.1], [0.14, 0.2]]) bar(c, [[hip, -0.28], [foot, -0.05]], dark, 0.08, lw);
    for (const [hip, foot] of [[-0.25, -0.29], [0.21, 0.29]]) bar(c, [[hip, -0.3], [foot, -0.04]], col, 0.09, lw);
    oval(c, -0.02, -0.33, 0.34, 0.17, col, lw);
    shape(c, [[0.14, -0.5], [0.25, -0.63], [0.4, -0.52], [0.38, -0.3], [0.3, -0.36], [0.27, -0.23], [0.2, -0.32], [0.11, -0.26]], light, lw);
    shape(c, [[0.21, -0.6], [0.24, -0.76], [0.34, -0.62]], dark, lw);
    oval(c, 0.32, -0.53, 0.13, 0.12, col, lw);
    shape(c, [[0.36, -0.61], [0.58, -0.51], [0.57, -0.45], [0.36, -0.42]], col, lw);
    shape(c, [[0.3, -0.62], [0.34, -0.77], [0.42, -0.6]], col, lw);
    circle(c, 0.57, -0.49, 0.028, INK);
    circle(c, 0.38, -0.55, 0.026, '#ffd23f');
  },
  skeleton(c, col, lw) {
    for (const s of [-1, 1]) bar(c, [[s * 0.06, -0.3], [s * 0.1, -0.17], [s * 0.1, -0.03]], col, 0.055, lw);
    ellipse(c, 0, -0.47, 0.14, 0.19, '#33261c');
    bar(c, [[0, -0.64], [0, -0.3]], col, 0.04, lw * 0.6);
    for (let i = 0; i < 4; i++) stroke(c, [[-0.13 + i * 0.012, -0.6 + i * 0.07], [0, -0.63 + i * 0.07], [0.13 - i * 0.012, -0.6 + i * 0.07]], col, 0.032);
    bar(c, [[-0.1, -0.3], [0.1, -0.3]], col, 0.07, lw);
    bar(c, [[-0.13, -0.62], [-0.25, -0.46], [-0.2, -0.3]], col, 0.05, lw);
    sword(c, 0.34, -0.5, 0.5, -1.0, '#a8765a', lw, 0.075);
    bar(c, [[0.13, -0.62], [0.27, -0.5], [0.34, -0.5]], col, 0.05, lw);
    oval(c, 0, -0.85, 0.16, 0.15, col, lw);
    shape(c, [[-0.07, -0.75], [0.12, -0.75], [0.1, -0.66], [-0.05, -0.66]], col, lw);
    for (const x of [-0.035, 0.085]) circle(c, x, -0.85, 0.045, '#1c130d');
    for (const x of [-0.01, 0.035, 0.08]) stroke(c, [[x, -0.73], [x, -0.68]], INK, 0.014);
  },
  orc(c, col, lw) {
    c.scale(1.1, 1.1);
    legs(c, '#4a3726', lw, 0.12, -0.3, 0.15);
    bar(c, [[0.34, -0.14], [0.34, -1.0]], '#7a5a3a', 0.06, lw);
    for (const s of [-1, 1]) shape(c, [[0.34, -0.93], [0.34 + s * 0.14, -1.03], [0.34 + s * 0.18, -0.87], [0.34 + s * 0.14, -0.71], [0.34, -0.8]], '#b9c0c7', lw);
    arm(c, [[-0.21, -0.6], [-0.32, -0.36]], col, lw, col);
    torso(c, '#6e4b33', lw, 0.5, 0.3);
    bar(c, [[-0.14, -0.3], [0.14, -0.3]], '#3d2c1e', 0.07, lw * 0.6);
    arm(c, [[0.21, -0.58], [0.33, -0.46]], col, lw, col);
    oval(c, 0.03, -0.77, 0.15, 0.14, col, lw);
    eyes(c, -0.8, '#ffd23f');
    stroke(c, [[-0.05, -0.72], [0.14, -0.72]], INK, 0.022);
    for (const x of [-0.03, 0.12]) shape(c, [[x - 0.03, -0.71], [x, -0.8], [x + 0.03, -0.71]], CREAM, lw * 0.6);
    c.beginPath(); c.arc(-0.21, -0.62, 0.15, Math.PI, TAU); c.closePath();
    tone(c, '#8b939b', -0.36, -0.77, -0.06, -0.62, lw);
    shape(c, [[-0.3, -0.73], [-0.34, -0.88], [-0.23, -0.77]], CREAM, lw * 0.7);
  },
  darkmage(c, col, lw) {
    shape(c, [[-0.14, -0.66], [0.14, -0.66], [0.27, -0.03], [0.17, -0.12], [0.09, -0.02], [0, -0.12], [-0.1, -0.02], [-0.18, -0.12], [-0.28, -0.04]], col, lw);
    stroke(c, [[0, -0.6], [0, -0.16]], mix(col, INK, 0.4), 0.035);
    arm(c, [[0.11, -0.58], [0.31, -0.55]], col, lw, '#b9a7c4');
    shape(c, [[-0.21, -0.68], [-0.19, -0.93], [0, -1.08], [0.18, -0.94], [0.21, -0.68], [0, -0.6]], col, lw);
    ellipse(c, 0.03, -0.81, 0.12, 0.13, '#160d1f');
    eyes(c, -0.82, '#c08bff', 0.032);
    shape(c, [[0.33, -0.62], [0.24, -0.76], [0.31, -0.82], [0.32, -1.0], [0.4, -0.86], [0.45, -0.9], [0.46, -0.72], [0.39, -0.63]], '#a35cf0', lw);
    circle(c, 0.36, -0.73, 0.045, '#e8d0ff');
  },
  ogre(c, col, lw) {
    c.scale(1.3, 1.3);
    legs(c, mix(col, INK, 0.2), lw, 0.14, -0.24, 0.15);
    bar(c, [[0.31, -0.34], [0.37, -0.64]], '#7a5a3a', 0.07, lw);
    shape(c, [[0.31, -0.6], [0.27, -0.84], [0.33, -1.0], [0.43, -0.98], [0.46, -0.78], [0.42, -0.6]], '#7a5130', lw);
    for (const [x, y, d] of [[0.28, -0.85, -1], [0.45, -0.82, 1], [0.34, -0.98, -1]]) shape(c, [[x, y - 0.04], [x + d * 0.04, y], [x, y + 0.04]], '#d5d9de', lw * 0.6);
    arm(c, [[-0.2, -0.62], [-0.34, -0.36]], col, lw, col);
    shape(c, [[-0.14, -0.74], [0.16, -0.74], [0.27, -0.6], [0.3, -0.38], [0.21, -0.21], [-0.2, -0.21], [-0.3, -0.38], [-0.26, -0.6]], col, lw);
    ellipse(c, 0.05, -0.4, 0.17, 0.15, mix(col, CREAM, 0.3));
    circle(c, 0.07, -0.35, 0.018, INK);
    shape(c, [[-0.21, -0.26], [0.22, -0.26], [0.18, -0.15], [0.06, -0.2], [-0.05, -0.14], [-0.19, -0.18]], '#6e4b33', lw);
    arm(c, [[0.21, -0.62], [0.31, -0.45]], col, lw, col);
    oval(c, 0.04, -0.77, 0.11, 0.1, col, lw);
    eyes(c, -0.79, INK, 0.018, 0.03);
    stroke(c, [[0, -0.72], [0.12, -0.72]], INK, 0.018);
    shape(c, [[0.08, -0.715], [0.1, -0.77], [0.12, -0.715]], CREAM, lw * 0.5);
  },
  whelp(c, col, lw) {
    c.scale(1.3, 1.3);
    const dark = mix(col, INK, 0.35), bone = '#f1e3b0';
    shape(c, [[-0.02, -0.45], [0.02, -0.92], [0.1, -0.74], [0.17, -0.8], [0.18, -0.62], [0.24, -0.62], [0.12, -0.42]], dark, lw);
    for (const [x, y] of [[-0.38, -0.22], [-0.27, -0.3], [-0.16, -0.46]]) shape(c, [[x - 0.045, y + 0.02], [x - 0.03, y - 0.1], [x + 0.045, y - 0.02]], bone, lw * 0.6);
    shape(c, [[-0.12, -0.44], [-0.32, -0.27], [-0.44, -0.19], [-0.47, -0.08], [-0.34, -0.14], [-0.14, -0.22]], col, lw);
    shape(c, [[-0.47, -0.04], [-0.48, -0.17], [-0.38, -0.11]], dark, lw * 0.7);
    for (const x of [-0.12, 0.15]) bar(c, [[x, -0.24], [x + 0.03, -0.05]], col, 0.1, lw);
    oval(c, 0, -0.33, 0.24, 0.17, col, lw);
    shape(c, [[0.08, -0.4], [0.2, -0.66], [0.31, -0.62], [0.23, -0.36]], col, lw);
    ellipse(c, 0.09, -0.27, 0.13, 0.09, '#f3dfb4');
    shape(c, [[-0.06, -0.42], [-0.43, -0.9], [-0.22, -0.76], [-0.2, -0.62], [-0.11, -0.68], [-0.06, -0.54], [0.06, -0.44]], col, lw);
    stroke(c, [[-0.06, -0.45], [-0.4, -0.87]], dark, 0.025);
    for (const x of [0.19, 0.3]) shape(c, [[x - 0.035, -0.75], [x - 0.1, -0.94], [x + 0.04, -0.77]], bone, lw * 0.7);
    shape(c, [[0.17, -0.66], [0.22, -0.78], [0.35, -0.77], [0.47, -0.67], [0.46, -0.58], [0.3, -0.56], [0.2, -0.58]], col, lw);
    circle(c, 0.3, -0.69, 0.027, '#ffd23f');
    circle(c, 0.43, -0.65, 0.012, INK);
    stroke(c, [[0.31, -0.6], [0.45, -0.6]], INK, 0.015);
  },
};

function goblin(c, col, lw, o, archer) {
  const hood = '#7a5433';
  for (const s of [-1, 1]) bar(c, [[s * 0.07, -0.22], [s * 0.11, -0.05]], col, 0.1, lw);
  if (o.mirror) c.scale(-1, 1); // the other hand holds the weapon
  if (!archer) {
    shape(c, [[0.29, -0.32], [0.31, -0.55], [0.4, -0.66], [0.56, -0.71], [0.47, -0.6], [0.4, -0.48], [0.37, -0.32]], '#d5d9de', lw);
    bar(c, [[0.32, -0.33], [0.32, -0.24]], '#6b4a2a', 0.045, lw * 0.6);
  }
  if (o.mirror) c.scale(-1, 1);
  shape(c, [[-0.12, -0.52], [0.12, -0.52], [0.18, -0.19], [0.1, -0.23], [0.05, -0.16], [-0.02, -0.23], [-0.09, -0.16], [-0.17, -0.21]], o.tint('#8a6038'), lw);
  if (o.mirror) c.scale(-1, 1);
  if (archer) bow(c, 0.37, -0.39, 0.31, lw);
  arm(c, [[0.1, -0.47], [0.3, -0.38]], col, lw, col);
  arm(c, [[-0.1, -0.47], [-0.21, -0.29]], col, lw, col);
  if (o.mirror) c.scale(-1, 1);
  if (archer) oval(c, 0, -0.66, 0.2, 0.19, o.tint(hood), lw);
  for (const s of [-1, 1]) shape(c, [[s * 0.14, -0.69], [s * 0.4, -0.78], [s * 0.15, -0.56]], col, lw);
  oval(c, 0.02, -0.63, archer ? 0.165 : 0.19, archer ? 0.155 : 0.17, col, lw);
  if (archer) shape(c, [[-0.17, -0.67], [-0.18, -0.8], [-0.02, -0.87], [0.2, -0.76], [0.2, -0.69], [0.02, -0.75]], o.tint(hood), lw);
  eyes(c, -0.65, '#ffe23a', 0.036, 0.03);
  for (const x of [0.015, 0.125]) circle(c, x, -0.648, 0.014, INK);
  stroke(c, [[-0.03, -0.54], [0.05, -0.52], [0.13, -0.55]], INK, 0.022);
}

const SPRITES = new Map();
const BOX = 2.2, FOOT_X = 1.1, FOOT_Y = 1.75; // the sprite's size, and where the feet are in it, in units of s

/** A shadow with a feathered edge, so things stand up off the floor. */
function softShadow(c, x, y, rx, ry) {
  c.save();
  c.translate(x, y);
  c.scale(rx, ry);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, 'rgba(0,0,0,0.6)'); g.addColorStop(0.6, 'rgba(0,0,0,0.42)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = g;
  c.beginPath(); c.arc(0, 0, 1, 0, TAU); c.fill();
  c.restore();
}

function makeSprite(kind, team, s, down, variant, dpr) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = Math.ceil(BOX * s * dpr);
  const c = cv.getContext('2d');
  c.setTransform(s * dpr, 0, 0, s * dpr, FOOT_X * s * dpr, FOOT_Y * s * dpr);
  const lw = Math.max(1.5, s * 0.035) / s;
  c.lineJoin = 'round';
  c.lineCap = 'round';
  const hero = team === 'hero';
  // the base everyone stands on tells the sides apart
  const rim = 3 / s;
  softShadow(c, 0.05, 0.08, 0.56, 0.24);
  ellipse(c, 0, rim, 0.42, 0.16, hero ? CREAM : '#3a100b', INK, lw);
  ellipse(c, 0, 0, 0.42, 0.16, hero ? CLASSES[kind].color : '#7a2318', hero ? CREAM : '#3a100b', lw);
  ellipse(c, 0.02, 0.01, 0.27, 0.08, 'rgba(0,0,0,0.25)');

  const shift = [0, 0.08, -0.08][variant % 3];
  const tint = (col) => (shift ? mix(col, shift > 0 ? '#ffffff' : '#000000', Math.abs(shift)) : col);
  const col = hero ? CLASSES[kind].color : tint(MONSTER_COLORS[kind]);
  const art = document.createElement('canvas');
  art.width = cv.width;
  art.height = cv.height;
  const a = art.getContext('2d');
  a.setTransform(c.getTransform());
  a.lineJoin = 'round';
  a.lineCap = 'round';
  if (down) { // lying on its side, on the base
    a.translate(0, -0.17);
    a.rotate(Math.PI / 2);
    a.scale(0.85, 0.85);
    a.translate(0, 0.55);
  }
  if (!hero) a.scale(-1, 1); // monsters face left
  ART[kind](a, col, lw, { mirror: variant % 3 === 1, tint });
  if (down) { // washed out
    const img = a.getImageData(0, 0, art.width, art.height);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const g = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
      for (let k = 0; k < 3; k++) d[i + k] = g + (d[i + k] - g) * 0.6;
    }
    a.putImageData(img, 0, 0);
  }
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.drawImage(art, 0, 0);
  return cv;
}

/** A little character, standing with its feet at (x, y). `s` is its size. `flash` lightens it when struck. */
function figure(c, kind, team, x, y, s, down, variant = 0, flash = false) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const key = `${kind}|${team}|${s}|${down ? 1 : 0}|${variant}|${dpr}`;
  let sp = SPRITES.get(key);
  if (!sp) { sp = { cv: makeSprite(kind, team, s, down, variant, dpr) }; SPRITES.set(key, sp); }
  const at = [x - FOOT_X * s, y - FOOT_Y * s, BOX * s, BOX * s];
  c.drawImage(sp.cv, ...at);
  if (!flash) return;
  if (!sp.flash) {
    sp.flash = document.createElement('canvas');
    sp.flash.width = sp.cv.width;
    sp.flash.height = sp.cv.height;
    const f = sp.flash.getContext('2d');
    f.drawImage(sp.cv, 0, 0);
    f.globalCompositeOperation = 'source-in';
    f.fillStyle = CREAM;
    f.fillRect(0, 0, sp.cv.width, sp.cv.height);
  }
  c.globalAlpha = 0.5;
  c.drawImage(sp.flash, ...at);
  c.globalAlpha = 1;
}

// --- the places on the island ---------------------------------------------------------
// `k` gives a colour for this place (washed out while it is locked); `u` is the island's unit.

const SITE_ART = {
  warren(c, x, y, u, k, lw) {
    shape(c, [[x - u * 0.75, y + u * 0.35], [x - u * 0.62, y - u * 0.12], [x - u * 0.3, y - u * 0.45], [x + u * 0.15, y - u * 0.55], [x + u * 0.55, y - u * 0.25], [x + u * 0.75, y + u * 0.35]], k('#7a5a3a'), lw);
    c.beginPath(); c.moveTo(x - u * 0.33, y + u * 0.36); c.ellipse(x, y + u * 0.1, u * 0.33, u * 0.34, 0, Math.PI, TAU); c.lineTo(x + u * 0.33, y + u * 0.36); c.closePath();
    c.fillStyle = '#1c120a'; c.fill(); c.strokeStyle = INK; c.lineWidth = lw; c.stroke();
    for (const s of [-1, 1]) bar(c, [[x + s * u * 0.36, y + u * 0.35], [x + s * u * 0.34, y - u * 0.18]], k('#9a6c40'), u * 0.1, lw);
    bar(c, [[x - u * 0.45, y - u * 0.18], [x + u * 0.45, y - u * 0.18]], k('#9a6c40'), u * 0.1, lw);
    for (const s of [-1, 1]) ellipse(c, x + s * u * 0.1, y + u * 0.12, u * 0.05, u * 0.035, k('#ffd23f'));
    bar(c, [[x + u * 0.42, y - u * 0.3], [x + u * 0.46, y - u * 0.95]], k('#7a5a3a'), u * 0.04, lw * 0.7);
    shape(c, [[x + u * 0.46, y - u * 0.95], [x + u * 0.88, y - u * 0.86], [x + u * 0.76, y - u * 0.74], [x + u * 0.84, y - u * 0.62], [x + u * 0.46, y - u * 0.65]], k('#b9461b'), lw);
    circle(c, x + u * 0.62, y - u * 0.8, u * 0.07, k(PAPER));
    for (const s of [-1, 1]) circle(c, x + u * 0.62 + s * u * 0.026, y - u * 0.81, u * 0.017, INK);
  },
  crypt(c, x, y, u, k, lw) {
    const stone = k('#a6a9b0');
    shape(c, [[x - u * 0.55, y - u * 0.3], [x + u * 0.55, y - u * 0.3], [x + u * 0.55, y + u * 0.3], [x - u * 0.55, y + u * 0.3]], k('#83868f'), lw);
    shape(c, [[x - u * 0.7, y - u * 0.3], [x, y - u * 0.75], [x + u * 0.7, y - u * 0.3]], stone, lw);
    circle(c, x, y - u * 0.46, u * 0.07, k('#585c68'), INK, lw * 0.7);
    for (const s of [-1, 1]) {
      shape(c, [[x + s * u * 0.36, y - u * 0.3], [x + s * u * 0.53, y - u * 0.3], [x + s * u * 0.53, y + u * 0.3], [x + s * u * 0.36, y + u * 0.3]], stone, lw);
    }
    shape(c, [[x - u * 0.68, y + u * 0.3], [x + u * 0.68, y + u * 0.3], [x + u * 0.72, y + u * 0.42], [x - u * 0.72, y + u * 0.42]], stone, lw);
    c.beginPath(); c.moveTo(x - u * 0.2, y + u * 0.3); c.arc(x, y - u * 0.02, u * 0.2, Math.PI, TAU); c.lineTo(x + u * 0.2, y + u * 0.3); c.closePath();
    c.fillStyle = '#17252a'; c.fill(); c.strokeStyle = INK; c.lineWidth = lw; c.stroke();
    ellipse(c, x, y + u * 0.2, u * 0.13, u * 0.09, k('#8fd6c4'));
    for (const [gx, lean] of [[-0.72, -0.25], [0.74, 0.22]]) {
      c.save(); c.translate(x + gx * u, y + u * 0.45); c.rotate(lean);
      c.beginPath(); c.moveTo(-u * 0.12, 0); c.arc(0, -u * 0.22, u * 0.12, Math.PI, TAU); c.lineTo(u * 0.12, 0); c.closePath();
      tone(c, stone, -u * 0.12, -u * 0.34, u * 0.12, 0, lw);
      stroke(c, [[0, -u * 0.27], [0, -u * 0.1]], INK, lw * 0.8);
      stroke(c, [[-u * 0.06, -u * 0.21], [u * 0.06, -u * 0.21]], INK, lw * 0.8);
      c.restore();
    }
  },
  lair(c, x, y, u, k, lw) {
    shape(c, [[x - u * 0.8, y + u * 0.42], [x - u * 0.55, y - u * 0.1], [x - u * 0.42, y - u * 0.05], [x - u * 0.22, y - u * 0.58], [x + u * 0.05, y - u * 0.4], [x + u * 0.28, y - u * 0.7], [x + u * 0.5, y - u * 0.12], [x + u * 0.62, y - u * 0.2], [x + u * 0.8, y + u * 0.42]], k('#4a3436'), lw);
    c.beginPath(); c.moveTo(x - u * 0.38, y + u * 0.42); c.ellipse(x, y + u * 0.14, u * 0.38, u * 0.36, 0, Math.PI, TAU); c.lineTo(x + u * 0.38, y + u * 0.42); c.closePath();
    c.fillStyle = '#1c0d0a'; c.fill(); c.strokeStyle = INK; c.lineWidth = lw; c.stroke();
    ellipse(c, x, y + u * 0.28, u * 0.24, u * 0.14, k('#e2582a'));
    for (const dx of [-0.24, -0.08, 0.08, 0.24]) {
      const top = y - u * 0.2 + Math.abs(dx) * u * 0.35;
      shape(c, [[x + (dx - 0.055) * u, top], [x + (dx + 0.055) * u, top], [x + dx * u, top + u * 0.17]], k(CREAM), lw * 0.6);
    }
    for (const s of [-1, 1]) shape(c, [[x + s * u * 0.08, y - u * 0.46], [x + s * u * 0.36, y - u * 0.66], [x + s * u * 0.3, y - u * 0.42], [x + s * u * 0.12, y - u * 0.34]], k('#d9ccac'), lw * 0.7);
    oval(c, x, y - u * 0.38, u * 0.15, u * 0.13, k(PAPER), lw);
    for (const s of [-1, 1]) circle(c, x + s * u * 0.055, y - u * 0.39, u * 0.035, '#1c0d0a');
    stroke(c, [[x + u * 0.3, y + u * 0.06], [x + u * 0.46, y + u * 0.2], [x + u * 0.42, y + u * 0.32], [x + u * 0.62, y + u * 0.44], [x + u * 0.86, y + u * 0.46]], k('#ff6a2a'), u * 0.07);
  },
};

/** Where each building stands in the town, from its centre, in island units. */
const PLOTS = { temple: [0, -0.8], tavern: [-0.75, -0.35], forge: [0.75, -0.3], library: [-0.8, 0.35], sawmill: [0.8, 0.4], mine: [0.1, 0.65] };
const plotSize = (u, level) => u * (0.42 + 0.06 * level);

function building(c, id, level, x, y, u, lw) {
  const s = plotSize(u, level);
  const box = (x0, y0, x1, y1, col) => shape(c, [[x + x0 * s, y + y0 * s], [x + x1 * s, y + y0 * s], [x + x1 * s, y + y1 * s], [x + x0 * s, y + y1 * s]], col, lw);
  const poly = (pts, col) => shape(c, pts.map(([a, b]) => [x + a * s, y + b * s]), col, lw);
  const dot = (a, b, r, col) => circle(c, x + a * s, y + b * s, r * s, col, INK, lw * 0.7);
  if (!level) { // an empty plot, staked out
    const r = u * 0.24;
    c.setLineDash([4, 3]);
    c.strokeStyle = INK; c.lineWidth = 1.5;
    c.strokeRect(x - r, y - r * 0.55, r * 2, r * 1.1);
    c.setLineDash([]);
    for (const d of [-r, r]) bar(c, [[x + d, y + r * 0.55], [x + d, y + r * 0.55 - u * 0.2]], '#9a6c40', u * 0.05, lw * 0.7);
    return;
  }
  if (id === 'tavern') {
    const eaves = level >= 2 ? -0.42 : -0.12;
    if (level >= 3) box(0.18, eaves - 0.55, 0.36, eaves, '#8a5f3c');
    box(-0.45, eaves, 0.45, 0.4, PAPER);
    if (level >= 2) stroke(c, [[x - 0.45 * s, y - 0.1 * s], [x + 0.45 * s, y - 0.1 * s]], '#6b4a2a', lw * 1.5);
    poly([[-0.58, eaves], [0, eaves - 0.5], [0.58, eaves]], '#b0432c');
    box(-0.1, 0.08, 0.1, 0.4, '#6b4a2a');
    box(-0.35, 0.02, -0.2, 0.16, '#ffd97a');
    bar(c, [[x + 0.45 * s, y + 0.02 * s], [x + 0.7 * s, y + 0.02 * s]], '#6b4a2a', s * 0.05, lw * 0.6);
    box(0.52, 0.06, 0.74, 0.28, BRASS);
  } else if (id === 'forge') {
    if (level >= 3) box(-0.4, -0.72, -0.22, -0.2, '#6d6a66');
    if (level >= 2) box(0.18, -0.78, 0.38, -0.2, '#6d6a66');
    box(-0.45, -0.15, 0.45, 0.4, '#8b8680');
    poly([[-0.56, -0.12], [-0.3, -0.45], [0.3, -0.45], [0.56, -0.12]], '#43393a');
    c.beginPath(); c.moveTo(x - 0.18 * s, y + 0.4 * s); c.arc(x, y + 0.14 * s, 0.18 * s, Math.PI, TAU); c.lineTo(x + 0.18 * s, y + 0.4 * s); c.closePath();
    c.fillStyle = '#ff8a2a'; c.fill(); c.strokeStyle = INK; c.lineWidth = lw; c.stroke();
    circle(c, x, y + 0.28 * s, 0.07 * s, '#ffd86a');
  } else if (id === 'temple') {
    box(-0.45, -0.15, 0.45, 0.4, '#f4efe2');
    c.beginPath(); c.arc(x, y - 0.2 * s, 0.3 * s, Math.PI, TAU); c.closePath();
    tone(c, '#e8b93e', x - 0.3 * s, y - 0.5 * s, x + 0.3 * s, y - 0.2 * s, lw);
    stroke(c, [[x, y - 0.5 * s], [x, y - 0.72 * s]], BRASS, lw * 1.6);
    poly([[-0.55, -0.15], [-0.45, -0.24], [0.45, -0.24], [0.55, -0.15]], '#d9d2c0');
    for (const d of [-0.3, 0.2]) box(d, -0.05, d + 0.1, 0.4, '#d9d2c0');
    box(-0.08, 0.12, 0.08, 0.4, '#6b4a2a');
  } else if (id === 'library') {
    if (level >= 2) {
      const top = level >= 3 ? -0.85 : -0.52;
      box(0.16, top, 0.48, 0.3, '#d9d2c0');
      poly([[0.1, top], [0.32, top - 0.36], [0.54, top]], '#3d5f8f');
      box(0.26, top + 0.12, 0.38, top + 0.27, '#ffd97a');
    }
    box(-0.45, -0.1, 0.3, 0.4, '#e6dcc4');
    poly([[-0.56, -0.08], [-0.08, -0.52], [0.4, -0.08]], '#3d5f8f');
    box(-0.18, 0.1, 0.02, 0.4, '#6b4a2a');
    box(-0.38, 0.03, -0.27, 0.19, '#ffd97a');
  } else if (id === 'sawmill') {
    const logs = (cx, cy) => { for (const [a, b] of [[0, 0], [0.17, 0], [0.085, -0.14]]) dot(cx + a, cy + b, 0.09, '#c8975c'); };
    box(-0.45, -0.08, 0.25, 0.34, '#8a5f3c');
    poly([[-0.54, -0.06], [-0.1, -0.42], [0.34, -0.06]], '#6b4a2a');
    const teeth = [];
    for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU, r = i % 2 ? 0.2 : 0.25; teeth.push([0.3 + Math.cos(a) * r, 0.12 + Math.sin(a) * r]); }
    poly(teeth, '#c5cbd2');
    dot(0.3, 0.12, 0.05, INK);
    if (level >= 2) logs(-0.5, 0.4);
    if (level >= 3) logs(0.02, 0.46);
  } else if (id === 'mine') {
    poly([[-0.55, 0.3], [-0.42, -0.25], [-0.1, -0.48], [0.28, -0.36], [0.5, 0.3]], '#8b8680');
    c.fillStyle = '#1c120a'; c.fillRect(x - 0.22 * s, y - 0.08 * s, 0.38 * s, 0.38 * s);
    for (const d of [-0.22, 0.16]) bar(c, [[x + d * s, y + 0.3 * s], [x + d * s, y - 0.1 * s]], '#9a6c40', s * 0.08, lw);
    bar(c, [[x - 0.29 * s, y - 0.1 * s], [x + 0.23 * s, y - 0.1 * s]], '#9a6c40', s * 0.08, lw);
    const cart = (cx, cy, ore) => {
      if (ore) for (const a of [-0.07, 0.07, 0]) dot(cx + a, cy - 0.1 - (a ? 0 : 0.05), 0.07, '#d9863a');
      poly([[cx - 0.16, cy - 0.1], [cx + 0.16, cy - 0.1], [cx + 0.1, cy + 0.08], [cx - 0.1, cy + 0.08]], '#6b4a2a');
      for (const a of [-0.08, 0.08]) dot(cx + a, cy + 0.1, 0.045, '#43393a');
    };
    if (level >= 2) cart(0.38, 0.28, false);
    if (level >= 3) cart(-0.45, 0.34, true);
  }
}

function padlock(c, x, y, s) {
  c.beginPath(); c.arc(x, y - s * 0.1, s * 0.24, Math.PI, TAU);
  c.strokeStyle = INK; c.lineWidth = s * 0.2; c.stroke();
  c.strokeStyle = BRASS; c.lineWidth = s * 0.1; c.stroke();
  shape(c, [[x - s * 0.36, y - s * 0.08], [x + s * 0.36, y - s * 0.08], [x + s * 0.36, y + s * 0.45], [x - s * 0.36, y + s * 0.45]], BRASS, 1.5);
  circle(c, x, y + s * 0.17, s * 0.08, INK);
}

/** A torch or lair flame; `f` is 0 or 1 for its two shapes. */
function flame(c, x, y, s, f, outer, inner) {
  const lean = f ? 0.14 : -0.14;
  shape(c, [[x - s * 0.4, y], [x - s * 0.42, y - s * 0.45], [x + s * lean, y - s * (f ? 1.25 : 1.1)], [x + s * 0.42, y - s * 0.45], [x + s * 0.4, y], [x, y + s * 0.2]], outer, 1.5);
  fillPoly(c, [[x - s * 0.2, y], [x + s * lean * 0.5, y - s * 0.65], [x + s * 0.2, y]], inner);
}

export class Stage {
  constructor(canvas) {
    this.cv = canvas;
    this.ctx = canvas.getContext('2d');
    this.floats = [];
    this.seen = 0;
    this.shown = new Map(); // where each unit is drawn: it glides to where it really is
    this.struck = new Map(); // when each unit was last hit
    this.cache = null; // the island, and everything on it that stands still
    this.field = null; // the battle floor and its walls
    this.ribbons = {};
    this.pointer = null; // where the mouse is, to light the square under it
    this.still = !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    canvas.addEventListener?.('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      const r = canvas.getBoundingClientRect();
      this.pointer = { x: e.clientX - r.left, y: e.clientY - r.top };
    });
    canvas.addEventListener?.('pointerleave', () => { this.pointer = null; });
    this.resize();
  }

  resize() {
    const r = this.cv.getBoundingClientRect();
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.w = Math.max(1, r.width);
    this.h = Math.max(1, r.height);
    this.cv.width = Math.round(this.w * this.dpr);
    this.cv.height = Math.round(this.h * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.cache = null;
    this.field = null;
    SPRITES.clear();
  }

  /** A hidden canvas the size of the shown one. */
  layer() {
    const cv = document.createElement('canvas');
    cv.width = this.cv.width;
    cv.height = this.cv.height;
    const c = cv.getContext('2d');
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.lineJoin = 'round';
    c.lineCap = 'round';
    return { cv, c };
  }

  // --- the island ---------------------------------------------------------------------

  get unit() { return Math.min(this.w, this.h) / 9; }

  /** The coast: points around the middle, wobbled by the seed and pushed out where a place needs land. */
  coast(seed) {
    const u = this.unit;
    const rng = new Rng(seed ^ 0x9e3779b9);
    const a = rng.next() * TAU, b = rng.next() * TAU;
    const cx = this.w * 0.5, cy = this.h * 0.52, rx = this.w * 0.46, ry = this.h * 0.42;
    const places = Object.values(SITES).map((p) => {
      const dx = (p.x * this.w - cx) / rx, dy = (p.y * this.h - cy) / ry;
      return { t: Math.atan2(dy, dx), r: Math.hypot(dx, dy) + (u * 1.1) / Math.min(rx, ry) };
    });
    const pts = [];
    for (let i = 0; i < 96; i++) {
      const t = (i / 96) * TAU;
      let r = 1 + 0.035 * Math.sin(3 * t + a) + 0.018 * Math.sin(5 * t + b) + 0.007 * Math.sin(11 * t);
      for (const p of places) {
        const d = Math.abs(Math.atan2(Math.sin(t - p.t), Math.cos(t - p.t)));
        if (d < 0.6 && p.r > r) r += (Math.min(1.06, p.r) - r) * (1 - d / 0.6);
      }
      r = clamp(r, 0.94, 1.06);
      pts.push([cx + Math.cos(t) * rx * r, cy + Math.sin(t) * ry * r]);
    }
    return { pts, cx, cy, rng };
  }

  /** Sea, land, trees, places and town, painted once until something about them changes. */
  island(camp, info) {
    const key = [this.w, this.h, camp.seed, Object.entries(camp.buildings).join(), info.map((i) => `${+i.open}${+i.cleared}`).join()].join(':');
    if (this.cache && this.cache.key === key) return this.cache;
    const { cv, c } = this.layer();
    const u = this.unit;
    const lw = Math.max(1.5, u * 0.035);
    const { pts, cx, cy, rng } = this.coast(camp.seed);
    const px = (p) => p.x * this.w, py = (p) => p.y * this.h;
    const path = (list, dy = 0) => { trace(c, list.map(([x, y]) => [x, y + dy])); };

    c.fillStyle = SEA[0];
    c.fillRect(0, 0, this.w, this.h);
    for (const [width, col] of [[u * 1.6, SEA[1]], [u * 0.8, SEA[2]]]) {
      path(pts, u * 0.11); c.strokeStyle = col; c.lineWidth = width; c.stroke();
    }
    path(pts, u * 0.22); c.fillStyle = LAND.cliff; c.fill(); c.strokeStyle = INK; c.lineWidth = lw; c.stroke();
    path(pts); c.fillStyle = LAND.sand; c.fill(); c.stroke();
    const grass = pts.map(([x, y]) => {
      const d = Math.hypot(x - cx, y - cy) || 1, k = Math.max(0, d - u * 0.25) / d;
      return [cx + (x - cx) * k, cy + (y - cy) * k];
    });
    path(grass); c.fillStyle = LAND.grass; c.fill();
    const onGrass = (x, y, margin = 0) => ((x - cx) / (this.w * 0.46 - u * 0.25 - margin)) ** 2 + ((y - cy) / (this.h * 0.42 - u * 0.25 - margin)) ** 2 < 0.96;
    c.save();
    path(grass); c.clip();
    for (let i = 0; i < 4; i++) {
      const x = cx + (rng.next() - 0.5) * this.w * 0.65, y = cy + (rng.next() - 0.5) * this.h * 0.6;
      const r = u * (1.1 + rng.next());
      ellipse(c, x, y, r * 1.4, r * 0.8, i % 2 ? LAND.light : LAND.grass2);
    }
    c.restore();

    // the roads from the town
    const roads = ['warren', 'crypt', 'lair'].map((id) => {
      const p = SITES.town, q = SITES[id];
      const a = [px(p), py(p)], m = [(px(p) + px(q)) / 2, (py(p) + py(q)) / 2 - this.h * 0.08], b = [px(q), py(q) + u * 0.4];
      return { a, m, b };
    });
    for (const [width, col] of [[u * 0.3, '#a98550'], [u * 0.22, LAND.path]]) {
      for (const r of roads) {
        c.beginPath(); c.moveTo(...r.a); c.quadraticCurveTo(...r.m, ...r.b);
        c.strokeStyle = col; c.lineWidth = width; c.stroke();
      }
    }
    const roadPoints = roads.flatMap(({ a, m, b }) => Array.from({ length: 21 }, (_, i) => {
      const t = i / 20;
      return [0, 1].map((k) => (1 - t) ** 2 * a[k] + 2 * t * (1 - t) * m[k] + t * t * b[k]);
    }));

    // keep the places, their names and the roads clear
    const spots = Object.entries(SITES).flatMap(([id, p]) => {
      const r = id === 'town' ? u * 1.8 : u * 1.3;
      return [[px(p), py(p), r], [px(p), py(p) + u * (id === 'town' ? 1.45 : 0.85), u * 1.3]];
    });
    const free = (x, y, pad = 0) => onGrass(x, y, pad)
      && spots.every(([sx, sy, r]) => Math.hypot(sx - x, sy - y) > r)
      && roadPoints.every(([sx, sy]) => Math.hypot(sx - x, sy - y) > u * 0.35);

    for (let i = 0, n = 0; i < 400 && n < 60; i++) {
      const x = rng.next() * this.w, y = rng.next() * this.h;
      if (!free(x, y)) continue;
      n++;
      stroke(c, [[x - u * 0.06, y - u * 0.08], [x, y], [x + u * 0.06, y - u * 0.09]], '#647c34', 1.5);
    }

    const trees = [], bare = [];
    const lair = SITES.lair;
    for (let i = 0; i < 300 && trees.length < 40; i++) {
      const gx = rng.next() * this.w, gy = rng.next() * this.h;
      if (!free(gx, gy, u * 0.3) || Math.hypot(gx - px(lair), gy - py(lair)) < u * 2.4) continue;
      const count = rng.int(4, 7);
      for (let j = 0; j < count * 3 && trees.length < 40; j++) {
        const x = gx + (rng.next() - 0.5) * u * 1.8, y = gy + (rng.next() - 0.5) * u * 1.1;
        if (free(x, y, u * 0.2) && trees.every((t) => Math.hypot(t[0] - x, t[1] - y) > u * 0.3)) trees.push([x, y]);
        if (j >= count) break;
      }
    }
    for (let i = 0; i < 300 && bare.length < 8; i++) {
      const t = rng.next() * TAU, r = u * (1.3 + rng.next() * 1.3);
      const x = px(lair) + Math.cos(t) * r * 1.3, y = py(lair) + Math.sin(t) * r * 0.8;
      if (free(x, y, u * 0.15)) bare.push([x, y]);
    }
    const peaks = [[-1.5, 0.05, 0.9], [1.45, -0.05, 1], [-2.1, 0.35, 0.65], [2.05, 0.3, 0.6]];
    for (const [dx, dy, k] of peaks) {
      const x = px(lair) + dx * u, y = py(lair) + dy * u;
      if (!onGrass(x, y)) continue;
      shape(c, [[x - u * 0.65 * k, y + u * 0.3], [x - u * 0.05 * k, y - u * 0.85 * k], [x + u * 0.65 * k, y + u * 0.3]], '#7d7570', lw);
      shape(c, [[x - u * 0.27 * k, y - u * 0.42 * k], [x - u * 0.05 * k, y - u * 0.85 * k], [x + u * 0.22 * k, y - u * 0.4 * k], [x + u * 0.08 * k, y - u * 0.48 * k], [x - u * 0.05 * k, y - u * 0.34 * k], [x - u * 0.15 * k, y - u * 0.46 * k]], CREAM, lw * 0.7);
    }
    for (const [x, y] of [...trees.map((t) => [...t, 0]), ...bare.map((t) => [...t, 1])].sort((p, q) => p[1] - q[1])) {
      const dead = bare.some((b) => b[0] === x && b[1] === y);
      ellipse(c, x + u * 0.06, y, u * 0.22, u * 0.09, 'rgba(43,28,18,0.3)');
      if (dead) {
        bar(c, [[x, y], [x, y - u * 0.55]], '#5a4634', u * 0.06, lw * 0.6);
        for (const [a, b, d] of [[-0.18, 0.5, 0.28], [0.17, 0.62, 0.38], [-0.1, 0.72, 0.52]]) stroke(c, [[x, y - d * u], [x + a * u, y - b * u]], '#3d2c1e', lw);
        continue;
      }
      bar(c, [[x, y], [x, y - u * 0.18]], '#7a5130', u * 0.07, lw * 0.6);
      circle(c, x, y - u * 0.34, u * 0.22, '#4f7a3a', INK, lw * 0.8);
      circle(c, x - u * 0.06, y - u * 0.4, u * 0.11, '#6f9a4a');
    }
    if (this.w >= 520) { // a compass rose in the corner with the most sea
      const r = u * 0.45;
      const corners = [[r + 12, r + 12], [this.w - r - 12, r + 12], [r + 12, this.h - r - 12], [this.w - r - 12, this.h - r - 12]];
      const room = ([x, y]) => Math.min(...pts.map(([a, b]) => Math.hypot(a - x, b - y)));
      const [x, y] = corners.sort((p, q) => room(q) - room(p))[0];
      c.globalAlpha = 0.5;
      circle(c, x, y, r * 0.55, null, CREAM, 1.5);
      for (let i = 0; i < 8; i++) {
        const t = (i / 8) * TAU - Math.PI / 2, len = i % 2 ? r * 0.55 : r;
        fillPoly(c, [[x + Math.cos(t) * len, y + Math.sin(t) * len], [x + Math.cos(t + 1.57) * r * 0.14, y + Math.sin(t + 1.57) * r * 0.14], [x + Math.cos(t - 1.57) * r * 0.14, y + Math.sin(t - 1.57) * r * 0.14]], CREAM);
      }
      c.globalAlpha = 1;
    }

    this.paintTown(c, camp, u, lw);
    this.ribbons = {};
    info.forEach(({ id, open, cleared }) => {
      const x = px(SITES[id]), y = py(SITES[id]);
      const k = open ? (col) => col : (col) => mix(col, '#8d8a78', 0.45);
      ellipse(c, x, y + u * 0.34, u * 0.82, u * 0.24, 'rgba(43,28,18,0.3)');
      SITE_ART[id](c, x, y, u, k, lw);
      this.ribbons[id] = this.ribbon(c, x, y + u * 0.82, DUNGEONS[id].name, `Lv ${DUNGEONS[id].level}`, !open, cleared);
    });
    this.ribbons.town = this.ribbon(c, px(SITES.town), py(SITES.town) + u * 1.45, 'Your Town');
    this.cache = { key, cv, pts, cx, cy };
    return this.cache;
  }

  /** A parchment name tag with notched ends, kept inside the canvas. Returns where it is. */
  ribbon(c, x, y, name, level, locked, cleared) {
    const u = this.unit;
    const size = clamp(u * 0.3, 13, 18);
    const h = Math.max(24, u * 0.5);
    const lock = locked ? Math.max(u * 0.35, 13) : 0;
    c.font = serif(size);
    const nameW = c.measureText(name).width;
    const levelW = level ? c.measureText(level).width + 6 : 0;
    const tick = cleared ? size : 0;
    const width = nameW + levelW + tick + (lock ? lock + 3 : 0) + h * 0.9;
    const left = clamp(x - width / 2, 8, Math.max(8, this.w - 8 - width));
    const top = clamp(y - h / 2, 8, Math.max(8, this.h - 8 - h));
    trace(c, [[left, top], [left + width, top], [left + width - h * 0.3, top + h / 2], [left + width, top + h], [left, top + h], [left + h * 0.3, top + h / 2]]);
    c.fillStyle = PAPER; c.fill(); c.strokeStyle = INK; c.lineWidth = 1.5; c.stroke();
    let at = left + h * 0.45;
    const mid = top + h / 2;
    if (lock) { padlock(c, at + lock / 2, mid - lock * 0.1, lock); at += lock + 3; }
    c.textAlign = 'left';
    c.textBaseline = 'middle';
    c.fillStyle = INK; c.fillText(name, at, mid + 1); at += nameW;
    if (level) { c.fillStyle = '#654c35'; c.fillText(level, at + 6, mid + 1); at += levelW; }
    if (tick) stroke(c, [[at + size * 0.25, mid], [at + size * 0.48, mid + size * 0.25], [at + size * 0.95, mid - size * 0.32]], '#3f6b2c', 3);
    c.textAlign = 'center';
    c.textBaseline = 'alphabetic';
    return { x: left, y: top, w: width, h };
  }

  /** The town: a palisade with a gate, and a plot for each building. */
  paintTown(c, camp, u, lw) {
    const x = SITES.town.x * this.w, y = SITES.town.y * this.h;
    ellipse(c, x, y, u * 1.35, u * 1.1, LAND.path, '#a98550', lw);
    const stakes = (from, to) => {
      const n = Math.ceil((to - from) * 7);
      for (let i = 0; i <= n; i++) {
        const t = from + ((to - from) * i) / n;
        const sx = x + Math.cos(t) * u * 1.35, sy = y + Math.sin(t) * u * 1.1;
        shape(c, [[sx - u * 0.07, sy + u * 0.06], [sx - u * 0.07, sy - u * 0.18], [sx, sy - u * 0.28], [sx + u * 0.07, sy - u * 0.18], [sx + u * 0.07, sy + u * 0.06]], '#9a6c40', Math.max(1, lw * 0.7));
      }
    };
    stakes(Math.PI, TAU);
    // the gate faces down and to the right, towards the road to the Warren
    stakes(0, 0.3);
    stakes(0.85, Math.PI);
    for (const t of [0.3, 0.85]) bar(c, [[x + Math.cos(t) * u * 1.35, y + Math.sin(t) * u * 1.1], [x + Math.cos(t) * u * 1.35, y + Math.sin(t) * u * 1.1 - u * 0.45]], '#7a5130', u * 0.11, lw);
    ellipse(c, x, y + u * 0.05, u * 0.2, u * 0.09, '#8b8680', INK, lw);
    bar(c, [[x - u * 0.11, y + u * 0.02], [x + u * 0.11, y + u * 0.08]], '#7a5130', u * 0.05, lw * 0.6);
    bar(c, [[x + u * 0.11, y + u * 0.02], [x - u * 0.11, y + u * 0.08]], '#7a5130', u * 0.05, lw * 0.6);
    for (const [id, [dx, dy]] of Object.entries(PLOTS)) building(c, id, camp.buildings[id] || 0, x + dx * u, y + dy * u, u, Math.max(1, lw * 0.8));
  }

  drawBase(camp, ui, now = 0) {
    const c = this.ctx;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const info = Object.keys(DUNGEONS).map((id) => ({ id, open: camp.readiness(id, ui.party) !== 'locked', cleared: !!camp.cleared[id] }));
    const isle = this.island(camp, info);
    c.drawImage(isle.cv, 0, 0, this.w, this.h);
    const u = this.unit;
    const t = this.still ? 0 : now / 1000; // the clock for everything that moves
    const frame = this.still ? 0 : Math.floor(now / 180) % 2;
    // waves running in to the shore
    for (let i = 0; i < 2; i++) {
      const k = (t * 0.22 + i / 2) % 1;
      const grow = 1.09 - k * 0.045;
      trace(c, isle.pts.map(([x, y]) => [isle.cx + (x - isle.cx) * grow, isle.cy + (y - isle.cy) * grow + u * 0.11]));
      c.strokeStyle = rgba(CREAM, 0.4 * Math.sin(k * Math.PI));
      c.lineWidth = 2;
      c.stroke();
    }
    const tx = SITES.town.x * this.w, ty = SITES.town.y * this.h;
    flame(c, tx, ty + u * 0.04, u * 0.17, frame, EMBER, '#ffd86a');
    for (const [id, dx, dy] of [['tavern', 0.27, -0.75], ['forge', 0.28, -0.85]]) {
      const level = camp.buildings[id] || 0;
      if (!level) continue;
      const s = plotSize(u, level);
      const hx = tx + PLOTS[id][0] * u + dx * s, hy = ty + PLOTS[id][1] * u + (id === 'tavern' && level < 2 ? -0.5 : dy) * s;
      for (let i = 0; i < 3; i++) {
        const k = (t * 0.3 + i / 3 + (id === 'forge' ? 0.17 : 0)) % 1;
        circle(c, hx + Math.sin(k * 4 + i) * u * 0.08, hy - k * u * 0.6, u * (0.05 + k * 0.08), rgba(CREAM, 0.6 * (1 - k)));
      }
    }
    for (const { id, open, cleared } of info) {
      const x = SITES[id].x * this.w, y = SITES[id].y * this.h;
      if (id === 'lair' && open) {
        const r = u * 0.55;
        const g = c.createRadialGradient(x, y + u * 0.22, 0, x, y + u * 0.22, r);
        g.addColorStop(0, rgba('#ff6a2a', 0.4 + 0.2 * Math.sin(t * 3))); g.addColorStop(1, rgba('#ff6a2a', 0));
        circle(c, x, y + u * 0.22, r, g);
      }
      if (open && !cleared) { // a quest is waiting here
        const my = y - u * (id === 'lair' ? 1.02 : 1.05) + (this.still ? 0 : Math.sin(t * 3) * u * 0.06);
        const mx = id === 'warren' ? x - u * 0.15 : x;
        const r = Math.max(8, u * 0.25);
        circle(c, mx, my, r, EMBER, INK, 1.5);
        c.fillStyle = CREAM; c.font = serif(Math.round(r * 1.5));
        c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('!', mx, my + 1); c.textBaseline = 'alphabetic';
      }
    }
    const ring = (id, color, dashed) => {
      const x = SITES[id].x * this.w, y = SITES[id].y * this.h;
      const town = id === 'town';
      c.beginPath();
      c.ellipse(x, y + (town ? 0 : u * 0.2), u * (town ? 1.52 : 0.98), u * (town ? 1.24 : 0.4), 0, 0, TAU);
      if (dashed) c.setLineDash([8, 6]);
      c.strokeStyle = color; c.lineWidth = 3; c.stroke();
      c.setLineDash([]);
    };
    if (ui.hover && SITES[ui.hover]) ring(ui.hover, CREAM, false);
    if (ui.site && SITES[ui.site]) ring(ui.site, EMBER, true);
  }

  siteAt(px, py) {
    const u = this.unit;
    for (const [id, r] of Object.entries(this.ribbons)) {
      if (px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h) return id;
    }
    for (const [id, s] of Object.entries(SITES)) {
      const dx = px - s.x * this.w, dy = py - s.y * this.h;
      // the place itself, or just under it
      if (Math.hypot(dx, dy) < u * (id === 'town' ? 1.35 : 1.1) || (Math.abs(dx) < u && dy > 0 && dy < u * 1.5)) return id;
    }
    return null;
  }

  // --- the battle floor ---------------------------------------------------------------

  layout() {
    const order = this.w < 520 ? 58 : 74; // the turn order sits here
    this.ts = Math.max(20, Math.floor(Math.min((this.w - 8) / W, (this.h - order - 8) / (H + 0.9))));
    this.ox = Math.floor((this.w - this.ts * W) / 2);
    this.oy = order + Math.round(0.9 * this.ts) + Math.max(0, Math.round((this.h - order - 8 - (H + 0.9) * this.ts) / 2));
  }

  tileAt(px, py) {
    const x = Math.floor((px - this.ox) / this.ts), y = Math.floor((py - this.oy) / this.ts);
    return x >= 0 && y >= 0 && x < W && y < H ? { x, y } : null;
  }

  /** The walls, floor, torches and rocks of this fight, painted once. */
  battleLayer(b, dungeon) {
    const key = [this.w, this.h, this.dpr, dungeon, [...b.rocks].join()].join('|');
    if (this.field && this.field.key === key) return this.field.cv;
    const { cv, c } = this.layer();
    const th = THEMES[dungeon];
    const { ts, ox, oy } = this;
    const bw = W * ts, bh = H * ts, edge = ts * 0.35;
    const rng = new Rng(dungeon.length * 7919 + 17);
    c.fillStyle = SOOT; c.fillRect(0, 0, this.w, this.h);

    // side and near walls, seen from above, then the far wall seen from the front
    c.fillStyle = th.wallTop;
    c.fillRect(ox - edge, oy - ts * 0.9, bw + edge * 2, bh + ts * 0.9 + edge);
    c.strokeStyle = INK; c.lineWidth = 2;
    c.strokeRect(ox - edge, oy - ts * 0.9, bw + edge * 2, bh + ts * 0.9 + edge);
    for (let y = oy; y < oy + bh; y += ts * 0.8) for (const x of [ox - edge, ox + bw]) stroke(c, [[x, y], [x + edge, y]], rgba(INK, 0.45), 1.5);
    for (let x = ox; x <= ox + bw; x += ts * 0.9) stroke(c, [[x, oy + bh], [x, oy + bh + edge]], rgba(INK, 0.45), 1.5);
    const wallY = oy - ts * 0.7;
    c.fillStyle = th.wall; c.fillRect(ox - edge, wallY, bw + edge * 2, ts * 0.7);
    const course = ts * 0.7 / 3;
    for (let r = 0; r < 3; r++) {
      let x = ox - edge;
      while (x < ox + bw + edge) {
        const len = Math.min(ts * (0.45 + rng.next() * 0.45), ox + bw + edge - x);
        const y = wallY + r * course;
        const lift = rgba('#ffffff', 0.04 + rng.next() * 0.08);
        if (dungeon === 'warren') ellipse(c, x + len / 2, y + course / 2, len * 0.47, course * 0.46, lift, rgba(INK, 0.6), 1);
        else if (dungeon === 'crypt') { c.fillStyle = lift; c.fillRect(x + 1, y + 1, len - 2, course - 2); c.strokeStyle = rgba(INK, 0.55); c.lineWidth = 1; c.strokeRect(x, y, len, course); }
        else {
          fillPoly(c, [[x, y + course], [x + len * 0.35, y + course * 0.1], [x + len * 0.7, y + course * 0.45], [x + len, y + course]], lift);
          stroke(c, [[x, y + course], [x + len * 0.35, y + course * 0.1], [x + len * 0.7, y + course * 0.45], [x + len, y + course]], rgba(INK, 0.6), 1);
        }
        x += len;
      }
    }
    stroke(c, [[ox - edge, wallY], [ox + bw + edge, wallY]], INK, 2);

    // floor
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const h = new Rng((x * 73856093) ^ (y * 19349663) ^ (dungeon.length * 83492791));
        h.next();
        const px = ox + x * ts, py = oy + y * ts;
        c.fillStyle = th.floor[h.int(0, 2)];
        c.fillRect(px, py, ts, ts);
        c.strokeStyle = th.line; c.lineWidth = 1; c.strokeRect(px + 0.5, py + 0.5, ts, ts);
        if (h.int(0, 5) || b.rocks.has(y * W + x)) continue;
        const at = (a, d) => [px + a * ts, py + d * ts];
        const kind = h.int(0, 2);
        if (dungeon === 'warren') {
          if (kind === 0) for (let i = 0; i < 4; i++) ellipse(c, ...at(0.2 + h.next() * 0.6, 0.2 + h.next() * 0.6), ts * 0.05, ts * 0.035, '#b49b78', '#5b422b', 1);
          else if (kind === 1) { stroke(c, [at(0.02, 0.3), at(0.3, 0.42), at(0.5, 0.36), at(0.78, 0.6)], '#5b422b', ts * 0.05); stroke(c, [at(0.34, 0.42), at(0.4, 0.68)], '#5b422b', ts * 0.03); }
          else { stroke(c, [at(0.3, 0.6), at(0.65, 0.42)], '#dccfae', ts * 0.06); for (const [a, d] of [[0.3, 0.6], [0.65, 0.42]]) circle(c, ...at(a, d), ts * 0.05, '#dccfae'); }
        } else if (dungeon === 'crypt') {
          if (kind < 2) stroke(c, [at(0.15, 0.2), at(0.4, 0.42), at(0.36, 0.62), at(0.68, 0.84)], '#4a4d55', 1.5);
          else {
            c.strokeStyle = '#565a63'; c.lineWidth = 1.5; c.strokeRect(...at(0.16, 0.16), ts * 0.68, ts * 0.68);
            circle(c, ...at(0.5, 0.5), ts * 0.16, null, '#54746f', 1.5);
            stroke(c, [at(0.5, 0.26), at(0.5, 0.74)], '#54746f', 1.5);
          }
        } else {
          c.globalAlpha = 0.6;
          stroke(c, [at(0.1, 0.7), at(0.34, 0.55), at(0.48, 0.66), at(0.7, 0.38), at(0.9, 0.3)], '#ff6a2a', 2);
          stroke(c, [at(0.48, 0.66), at(0.6, 0.86)], '#ff6a2a', 1.5);
          c.globalAlpha = 1;
        }
      }
    }

    // the light
    for (const col of [2, 7]) {
      const x = ox + (col + 0.5) * ts, y = oy - ts * 0.44;
      const g = c.createRadialGradient(x, y, 0, x, y, ts * 2.5);
      g.addColorStop(0, rgba(th.glow, 0.22)); g.addColorStop(1, rgba(th.glow, 0));
      circle(c, x, y, ts * 2.5, g);
      if (dungeon === 'lair') { // lava shows through the wall instead of torches
        stroke(c, [[x - ts * 0.35, wallY], [x - ts * 0.08, y - ts * 0.06], [x - ts * 0.18, y + ts * 0.12], [x + ts * 0.12, oy]], '#ff6a2a', 3);
        stroke(c, [[x - ts * 0.08, y - ts * 0.06], [x + ts * 0.25, y - ts * 0.12], [x + ts * 0.32, y + ts * 0.14]], '#ffb04d', 2);
      } else {
        bar(c, [[x, y + ts * 0.24], [x, y + ts * 0.02]], '#7a5130', ts * 0.08, 1.5);
        bar(c, [[x - ts * 0.09, y + ts * 0.04], [x + ts * 0.09, y + ts * 0.04]], '#43393a', ts * 0.05, 1.5);
      }
    }
    const fade = (x0, y0, x1, y1, rx, ry, rw, rh) => {
      const g = c.createLinearGradient(x0, y0, x1, y1);
      g.addColorStop(0, 'rgba(0,0,0,0.25)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g; c.fillRect(rx, ry, rw, rh);
    };
    const v = ts * 0.8;
    fade(ox, 0, ox + v, 0, ox, oy, v, bh);
    fade(ox + bw, 0, ox + bw - v, 0, ox + bw - v, oy, v, bh);
    fade(0, oy, 0, oy + v, ox, oy, bw, v);
    fade(0, oy + bh, 0, oy + bh - v, ox, oy + bh - v, bw, v);

    for (const key2 of [...b.rocks].sort((p, q) => p - q)) this.rock(c, dungeon, key2 % W, Math.floor(key2 / W));
    this.field = { key, cv };
    return cv;
  }

  rock(c, dungeon, tx, ty) {
    const { ts, ox, oy } = this;
    const th = THEMES[dungeon];
    const [light, dark] = th.rock;
    const x = ox + (tx + 0.5) * ts, y = oy + (ty + 0.5) * ts;
    const lw = Math.max(1.5, ts * 0.03);
    const poly = (pts, col) => shape(c, pts.map(([a, b]) => [x + a * ts, y + b * ts]), col, lw);
    softShadow(c, x + ts * 0.06, y + ts * 0.32, ts * 0.56, ts * 0.24);
    if (dungeon === 'crypt' && (tx + ty) % 2) { // a broken column
      poly([[-0.34, 0.2], [0.34, 0.2], [0.34, 0.36], [-0.34, 0.36]], dark);
      poly([[-0.24, 0.22], [-0.24, -0.34], [-0.1, -0.24], [0.02, -0.4], [0.14, -0.22], [0.24, -0.28], [0.24, 0.22]], light);
      for (const a of [-0.1, 0.08]) stroke(c, [[x + a * ts, y - ts * 0.16], [x + a * ts, y + ts * 0.18]], dark, lw);
    } else if (dungeon === 'crypt') { // a sarcophagus
      poly([[-0.42, -0.08], [0.42, -0.08], [0.4, 0.34], [-0.4, 0.34]], dark);
      poly([[-0.43, -0.12], [-0.32, -0.32], [0.32, -0.32], [0.43, -0.12], [0.36, -0.02], [-0.36, -0.02]], light);
      stroke(c, [[x - ts * 0.2, y - ts * 0.17], [x + ts * 0.2, y - ts * 0.17]], dark, lw * 1.4);
      stroke(c, [[x - ts * 0.08, y - ts * 0.25], [x - ts * 0.08, y - ts * 0.09]], dark, lw * 1.4);
    } else if (dungeon === 'lair') { // jagged basalt
      poly([[-0.44, 0.32], [-0.36, -0.06], [-0.24, 0.02], [-0.14, -0.4], [0, -0.1], [0.08, -0.26], [0.18, 0.32]], light);
      poly([[0, 0.34], [0.12, -0.12], [0.26, -0.32], [0.36, 0], [0.43, 0.34]], dark);
      poly([[-0.14, 0.36], [-0.04, 0.02], [0.1, 0.14], [0.14, 0.36]], mix(dark, light, 0.5));
    } else { // a boulder
      poly([[-0.43, 0.24], [-0.38, -0.08], [-0.16, -0.32], [0.14, -0.36], [0.36, -0.16], [0.43, 0.2], [0.24, 0.36], [-0.24, 0.37]], light);
      poly([[0.14, 0.36], [0.2, 0.06], [0.38, -0.1], [0.43, 0.2], [0.24, 0.36]], dark);
      poly([[-0.43, 0.24], [-0.2, 0.17], [0.2, 0.18], [0.43, 0.2], [0.24, 0.36], [-0.24, 0.37]], mix(dark, '#000000', 0.3)); // weight at the foot
      stroke(c, [[x - ts * 0.16, y - ts * 0.3], [x - ts * 0.06, y - ts * 0.04], [x - ts * 0.18, y + ts * 0.14]], dark, lw);
    }
  }

  /** Squares to light up: `ui.marks` is a list of { x, y, kind }. */
  drawBattle(b, ui, now) {
    if (this.ref !== b) { // a new fight: forget the last one, and skip what happened before we looked
      this.clear();
      this.ref = b;
      this.seen = b.events.length;
    }
    this.layout();
    const c = this.ctx;
    const { ts, ox, oy } = this;
    const dungeon = THEMES[ui.dungeon] ? ui.dungeon : 'warren';
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.drawImage(this.battleLayer(b, dungeon), 0, 0, this.w, this.h);
    if (dungeon !== 'lair') {
      const frame = this.still ? 0 : Math.floor(now / 180) % 2;
      const [outer, inner] = dungeon === 'crypt' ? ['#5fc7b4', '#e4fff6'] : ['#f08a2e', '#ffe08a'];
      for (const col of [2, 7]) flame(c, ox + (col + 0.5) * ts, oy - ts * 0.44, ts * 0.17, frame, outer, inner);
    }
    const marks = ui.marks || [];
    this.floorMarks(marks);

    // what just happened: numbers that float up, and a flinch from whoever was struck
    for (; this.seen < b.events.length; this.seen++) {
      const e = b.events[this.seen];
      const u = b.unit(e.id);
      if (!u) continue;
      if (e.kind === 'hit' || e.kind === 'crit') this.struck.set(e.id, now);
      this.floats.push({ x: u.x, y: u.y, kind: e.kind, amount: e.amount, t0: now });
    }

    // units glide from square to square, and the one whose turn it is stands in a ring
    const cur = b.over ? null : b.cur;
    const s = Math.round(ts * 0.72);
    const tags = [];
    for (const u of [...b.units].sort((p, q) => p.y - q.y)) {
      let p = this.shown.get(u.id);
      if (!p) { p = { x: u.x, y: u.y }; this.shown.set(u.id, p); }
      p.x += (u.x - p.x) * 0.25;
      p.y += (u.y - p.y) * 0.25;
      if (Math.abs(u.x - p.x) < 0.01) p.x = u.x;
      if (Math.abs(u.y - p.y) < 0.01) p.y = u.y;
      if (u.down && u.team === 'monster') continue;
      const hit = now - (this.struck.get(u.id) ?? -1e9) < 120;
      const cx = ox + (p.x + 0.5) * ts + (hit && !this.still ? ts * 0.08 : 0);
      const feet = oy + (p.y + 0.5) * ts + ts * 0.28;
      const bob = u === cur && !this.still ? Math.sin(now / 160) * s * 0.02 : 0;
      const variant = u.num > 1 && (u.kind === 'goblin' || u.kind === 'archer') ? (u.num - 1) % 3 : 0;
      if (u === cur) {
        c.beginPath(); c.ellipse(cx, feet, s * 0.52, s * 0.23, 0, 0, TAU);
        c.setLineDash([6, 4]);
        c.lineDashOffset = this.still ? 0 : -now / 60;
        c.strokeStyle = INK; c.lineWidth = 5; c.stroke();
        c.strokeStyle = '#ffb04d'; c.lineWidth = 3; c.stroke();
        c.setLineDash([]);
        c.lineDashOffset = 0;
      }
      if (u.id === ui.spot) { // pointed at in the turn order
        const x = ox + p.x * ts, y = oy + p.y * ts;
        c.strokeStyle = '#8fd0e8'; c.lineWidth = 3;
        c.strokeRect(x + 1, y + 1, ts - 2, ts - 2);
      }
      figure(c, u.kind, u.team, cx, feet + bob, s, u.down, variant, hit);
      tags.push({ u, cx, feet, bob });
    }

    this.topMarks(marks);

    // bars, numbers and arrows go over everyone, so nobody hides them
    for (const { u, cx, feet, bob } of tags) {
      const top = feet + bob - TOPS[u.kind] * s;
      if (u.down) { // crossed bones over a fallen hero
        const y = feet - s * 0.62, r = s * 0.14;
        for (const d of [-1, 1]) {
          bar(c, [[cx - r, y - r * 0.7 * d], [cx + r, y + r * 0.7 * d]], CREAM, s * 0.06, 1.5);
        }
        continue;
      }
      const hpH = Math.max(5, ts * 0.09), hpW = ts * 0.8;
      const hpY = Math.max(1, top - hpH - 2);
      if (u.team === 'hero' || u.hp < u.maxHp) {
        const f = clamp(u.hp / u.maxHp, 0, 1);
        c.fillStyle = INK; c.fillRect(cx - hpW / 2 - 1.5, hpY - 1.5, hpW + 3, hpH + 3);
        c.fillStyle = '#5a4634'; c.fillRect(cx - hpW / 2, hpY, hpW, hpH);
        c.fillStyle = f > 0.5 ? '#7fae4e' : f > 0.25 ? '#e0a93a' : '#d2503c';
        c.fillRect(cx - hpW / 2, hpY, hpW * f, hpH);
      }
      if (u.num) { // the same number as in the turn order
        const r = Math.max(8, ts * 0.15);
        const x = cx - ts * 0.31, y = feet + ts * 0.02;
        circle(c, x, y, r, PAPER, INK, 1.5);
        c.fillStyle = INK; c.font = `800 ${Math.round(Math.max(11, ts * 0.2))}px system-ui, sans-serif`;
        c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(u.num, x, y + 0.5); c.textBaseline = 'alphabetic';
      }
      if (u === cur) {
        const a = ts * 0.13, y = Math.max(a * 1.5, hpY - 4);
        shape(c, [[cx - a, y - a * 1.3], [cx + a, y - a * 1.3], [cx, y]], EMBER, 2);
      }
    }
    this.drawFloats(now);
  }

  /** What lies on the floor under the figures. */
  floorMarks(marks) {
    const c = this.ctx;
    const { ts, ox, oy } = this;
    const move = new Set(marks.filter((m) => m.kind === 'move').map((m) => m.y * W + m.x));
    if (move.size) {
      const over = this.pointer && this.tileAt(this.pointer.x, this.pointer.y);
      if (over && move.has(over.y * W + over.x)) {
        c.fillStyle = rgba('#8fd0e8', 0.35);
        c.fillRect(ox + over.x * ts, oy + over.y * ts, ts, ts);
      }
      for (const key of move) {
        const x = key % W, y = Math.floor(key / W);
        circle(c, ox + (x + 0.5) * ts, oy + (y + 0.5) * ts, ts * 0.11, CREAM, rgba(INK, 0.4), 1);
      }
      // one line round the whole area that can be reached, the hero's own square included
      const hero = this.ref.cur;
      const area = new Set(move);
      if (hero) area.add(hero.y * W + hero.x);
      c.beginPath();
      const d = Math.max(3, ts * 0.06);
      const has = (x, y) => x >= 0 && x < W && y >= 0 && y < H && area.has(y * W + x);
      for (const key of area) {
        const x = key % W, y = Math.floor(key / W);
        const l = ox + x * ts, t = oy + y * ts;
        // each open side of the square, as (towards outside) and (along the side)
        for (const [nx, ny, ax, ay] of [[0, -1, 1, 0], [0, 1, 1, 0], [-1, 0, 0, 1], [1, 0, 0, 1]]) {
          if (has(x + nx, y + ny)) continue;
          const px = l + (nx > 0 ? ts - d : nx < 0 ? d : 0), py = t + (ny > 0 ? ts - d : ny < 0 ? d : 0);
          // at each end: stop short at an outer corner, run on at an inner one, meet the neighbour otherwise
          const end = (way) => (!has(x + way * ax, y + way * ay) ? -d : has(x + way * ax + nx, y + way * ay + ny) ? d : 0);
          const from = -end(-1), to = ts + end(1);
          c.moveTo(px + ax * from, py + ay * from);
          c.lineTo(px + ax * to, py + ay * to);
        }
      }
      c.strokeStyle = '#8fd0e8'; c.lineWidth = 2.5; c.lineCap = 'round'; c.stroke();
    }
    const fills = { hit: ['#d2503c', 0.3], cast: ['#e2703a', 0.28], ally: ['#7fae4e', 0.3] };
    for (const m of marks) {
      if (!fills[m.kind]) continue;
      const x = ox + m.x * ts, y = oy + m.y * ts;
      c.fillStyle = rgba(...fills[m.kind]);
      c.fillRect(x + 1, y + 1, ts - 2, ts - 2);
      if (m.kind === 'hit') { // a crosshair round the base
        const cx = x + ts / 2, cy = y + ts * 0.78;
        ellipse(c, cx, cy, ts * 0.4, ts * 0.18, null, '#ff7a5c', 2.5);
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          stroke(c, [[cx + dx * ts * 0.33, cy + dy * ts * 0.13], [cx + dx * ts * 0.48, cy + dy * ts * 0.23]], '#ff7a5c', 2.5);
        }
      } else {
        c.strokeStyle = fills[m.kind][0]; c.lineWidth = 2;
        c.strokeRect(x + 2, y + 2, ts - 4, ts - 4);
      }
    }
  }

  /** Corner brackets round enemies, over the figures. */
  topMarks(marks) {
    const c = this.ctx;
    const { ts, ox, oy } = this;
    const a = ts * 0.26;
    for (const m of marks) {
      if (m.kind !== 'hit' && m.kind !== 'reach') continue;
      const l = ox + m.x * ts + 2, t = oy + m.y * ts + 2, r = l + ts - 4, b = t + ts - 4;
      const reach = m.kind === 'reach'; // could be struck after moving
      if (reach) c.setLineDash([4, 3]);
      for (const pts of [[[l, t + a], [l, t], [l + a, t]], [[r - a, t], [r, t], [r, t + a]], [[r, b - a], [r, b], [r - a, b]], [[l + a, b], [l, b], [l, b - a]]]) {
        stroke(c, pts, '#ff7a5c', reach ? 2 : 3);
      }
      c.setLineDash([]);
    }
  }

  drawFloats(now) {
    const c = this.ctx;
    const { ts, ox, oy } = this;
    this.floats = this.floats.filter((f) => now - f.t0 < 1100);
    const size = Math.max(16, ts * 0.42);
    c.textAlign = 'center';
    c.lineJoin = 'round';
    for (const f of this.floats) {
      const k = (now - f.t0) / 1100;
      c.globalAlpha = 1 - k * k;
      const x = ox + (f.x + 0.5) * ts, y = oy + (f.y + 0.2) * ts - (this.still ? 0 : k * ts * 0.6);
      if (f.kind === 'down') { // struck down: a cross
        const r = size * 0.35;
        for (const d of [-1, 1]) bar(c, [[x - r, y - size * 0.3 - r * d], [x + r, y - size * 0.3 + r * d]], '#ffb39c', size * 0.18, 2.5);
        continue;
      }
      const crit = f.kind === 'crit';
      const px = crit ? size * 1.4 : size;
      if (crit) {
        const burst = [];
        for (let i = 0; i < 12; i++) {
          const t = (i / 12) * TAU, r = i % 2 ? px * 0.4 : px * 0.95;
          burst.push([x + Math.cos(t) * r * 1.25, y - px * 0.33 + Math.sin(t) * r * 0.85]);
        }
        fillPoly(c, burst, '#ffd86a');
      }
      const text = f.kind === 'miss' ? 'miss' : f.kind === 'heal' ? `+${f.amount}` : `-${f.amount}`;
      c.font = serif(Math.round(px));
      c.lineWidth = 4; c.strokeStyle = INK; c.strokeText(text, x, y);
      c.fillStyle = crit ? EMBER : f.kind === 'heal' ? '#b8e08a' : f.kind === 'miss' ? '#e5d3ae' : '#ffb39c';
      c.fillText(text, x, y);
    }
    c.globalAlpha = 1;
  }

  /** Forgets the units of a finished fight. */
  clear() {
    this.shown.clear();
    this.struck.clear();
    this.floats = [];
    this.seen = 0;
  }
}
