// Drawing: the island you plan on, and the battle floor. Everything is drawn in code, so there are no
// pictures to load. The view only reads the game; it never changes it.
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
const SKIN = '#e8c39a';

const circle = (c, x, y, r, fill, stroke) => {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.strokeStyle = stroke; c.stroke(); }
};
const poly = (c, pts, fill) => {
  c.beginPath();
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.closePath();
  c.fillStyle = fill;
  c.fill();
};
const line = (c, x1, y1, x2, y2, color, w) => {
  c.beginPath();
  c.moveTo(x1, y1);
  c.lineTo(x2, y2);
  c.strokeStyle = color;
  c.lineWidth = w;
  c.lineCap = 'round';
  c.stroke();
};

/** A little character, standing with its feet at (x, y). `s` is its size. */
function figure(c, kind, team, x, y, s, down) {
  c.save();
  c.translate(x, y);
  c.lineWidth = Math.max(1, s * 0.06);
  c.fillStyle = 'rgba(0,0,0,0.3)';
  c.beginPath();
  c.ellipse(0, 0, s * 0.55, s * 0.18, 0, 0, Math.PI * 2);
  c.fill();
  if (down) {
    c.rotate(-1.4);
    c.translate(0, -s * 0.1);
    c.globalAlpha = 0.75;
  }
  const color = team === 'hero' ? CLASSES[kind].color : MONSTER_COLORS[kind];
  const body = (w, h, fill = color) => {
    poly(c, [[-w, 0], [w, 0], [w * 0.7, -h], [-w * 0.7, -h]], fill);
  };
  if (kind === 'wolf') {
    c.fillStyle = color;
    c.beginPath(); c.ellipse(0, -s * 0.35, s * 0.55, s * 0.28, 0, 0, Math.PI * 2); c.fill();
    circle(c, s * 0.5, -s * 0.5, s * 0.22, color);
    poly(c, [[s * 0.4, -s * 0.66], [s * 0.46, -s * 0.9], [s * 0.56, -s * 0.68]], color);
    poly(c, [[s * 0.62, -s * 0.52], [s * 0.85, -s * 0.46], [s * 0.62, -s * 0.4]], '#6d6d78');
    line(c, -s * 0.5, -s * 0.4, -s * 0.8, -s * 0.6, color, s * 0.1);
    circle(c, s * 0.55, -s * 0.54, s * 0.04, '#fff');
    c.restore();
    return;
  }
  if (kind === 'whelp') {
    poly(c, [[-s * 0.2, -s * 0.5], [-s * 0.9, -s * 1.0], [-s * 0.5, -s * 0.3]], '#8c2f2a');
    poly(c, [[s * 0.2, -s * 0.5], [s * 0.9, -s * 1.0], [s * 0.5, -s * 0.3]], '#8c2f2a');
  }
  const big = kind === 'ogre' || kind === 'whelp' ? 1.3 : kind === 'orc' ? 1.1 : 1;
  const k = s * big;
  body(k * 0.42, k * 0.62);
  const headY = -k * 0.78;
  const head = kind === 'skeleton' ? '#f1eee0' : ['goblin', 'archer', 'orc'].includes(kind) ? color : kind === 'ogre' ? '#c9a878' : kind === 'whelp' ? '#d8574b' : SKIN;
  circle(c, 0, headY, k * (kind === 'goblin' || kind === 'archer' ? 0.26 : 0.3), head, 'rgba(0,0,0,0.35)');
  const eye = (dx, col = '#222') => circle(c, dx * k, headY - k * 0.02, k * 0.045, col);
  eye(-0.1, kind === 'darkmage' ? '#e86bff' : '#222');
  eye(0.1, kind === 'darkmage' ? '#e86bff' : '#222');
  if (kind === 'fighter') {
    c.fillStyle = '#b8bcc4'; c.beginPath(); c.arc(0, headY - k * 0.05, k * 0.32, Math.PI, 0); c.fill();
    line(c, k * 0.5, -k * 0.35, k * 0.62, -k * 1.0, '#e6e9ef', k * 0.07);
    circle(c, -k * 0.4, -k * 0.35, k * 0.2, '#8a5a3c', '#e0c25a');
  } else if (kind === 'wizard') {
    poly(c, [[-k * 0.34, headY - k * 0.08], [k * 0.34, headY - k * 0.08], [0, headY - k * 0.85]], '#4a4aa8');
    line(c, -k * 0.52, -k * 0.1, -k * 0.5, -k * 1.1, '#8a5a3c', k * 0.06);
    circle(c, -k * 0.5, -k * 1.15, k * 0.09, '#ff9a3c');
  } else if (kind === 'cleric') {
    c.strokeStyle = '#ffe79a'; c.lineWidth = k * 0.05;
    c.beginPath(); c.ellipse(0, headY - k * 0.38, k * 0.2, k * 0.07, 0, 0, Math.PI * 2); c.stroke();
    line(c, k * 0.5, -k * 0.2, k * 0.5, -k * 0.9, '#a77a45', k * 0.07);
    circle(c, k * 0.5, -k * 0.95, k * 0.1, '#d9d9e0');
  } else if (kind === 'rogue') {
    poly(c, [[-k * 0.3, headY + k * 0.05], [k * 0.3, headY + k * 0.05], [0, headY - k * 0.45]], '#2e5c44');
    line(c, k * 0.45, -k * 0.35, k * 0.6, -k * 0.75, '#d9dce3', k * 0.06);
  } else if (kind === 'ranger') {
    c.fillStyle = '#4f7a2e'; c.beginPath(); c.arc(0, headY - k * 0.04, k * 0.31, Math.PI, 0); c.fill();
    c.strokeStyle = '#8a5a3c'; c.lineWidth = k * 0.06;
    c.beginPath(); c.arc(-k * 0.55, -k * 0.55, k * 0.4, -1.2, 1.2); c.stroke();
  } else if (kind === 'goblin' || kind === 'archer') {
    poly(c, [[-k * 0.24, headY], [-k * 0.55, headY - k * 0.12], [-k * 0.24, headY - k * 0.12]], color);
    poly(c, [[k * 0.24, headY], [k * 0.55, headY - k * 0.12], [k * 0.24, headY - k * 0.12]], color);
    if (kind === 'archer') { c.strokeStyle = '#8a5a3c'; c.lineWidth = k * 0.05; c.beginPath(); c.arc(k * 0.55, -k * 0.5, k * 0.35, -1.2, 1.2); c.stroke();
      line(c, k * 0.68, -k * 0.83, k * 0.68, -k * 0.17, '#e8e4d4', k * 0.025);
      line(c, k * 0.45, -k * 0.5, k * 1.02, -k * 0.5, '#e8e4d4', k * 0.035);
      poly(c, [[k * 1.1, -k * 0.5], [k * 0.96, -k * 0.57], [k * 0.96, -k * 0.43]], '#c9ccd4'); }
    else { // a scimitar: a broad blade that sweeps back
      line(c, k * 0.42, -k * 0.22, k * 0.47, -k * 0.38, '#7a5a3a', k * 0.08);
      c.beginPath(); c.moveTo(k * 0.42, -k * 0.38);
      c.quadraticCurveTo(k * 0.46, -k * 0.8, k * 0.82, -k * 0.98);
      c.quadraticCurveTo(k * 0.72, -k * 0.62, k * 0.55, -k * 0.38);
      c.closePath(); c.fillStyle = '#dfe3ea'; c.fill();
      line(c, k * 0.36, -k * 0.38, k * 0.6, -k * 0.37, '#c8a24a', k * 0.06);
    }
  } else if (kind === 'orc') {
    poly(c, [[-k * 0.12, headY + k * 0.12], [-k * 0.06, headY + k * 0.02], [-k * 0.02, headY + k * 0.12]], '#fff');
    poly(c, [[k * 0.12, headY + k * 0.12], [k * 0.06, headY + k * 0.02], [k * 0.02, headY + k * 0.12]], '#fff');
    line(c, k * 0.5, -k * 0.2, k * 0.5, -k * 1.0, '#7a5a3a', k * 0.07);
    poly(c, [[k * 0.5, -k * 1.0], [k * 0.78, -k * 0.9], [k * 0.5, -k * 0.7]], '#c9ccd4');
  } else if (kind === 'skeleton') {
    for (let i = 0; i < 3; i++) line(c, -k * 0.22, -k * (0.15 + i * 0.14), k * 0.22, -k * (0.15 + i * 0.14), 'rgba(40,40,40,0.5)', k * 0.04);
    line(c, k * 0.45, -k * 0.3, k * 0.55, -k * 0.8, '#bfae8a', k * 0.06);
  } else if (kind === 'darkmage') {
    poly(c, [[-k * 0.34, headY + k * 0.1], [k * 0.34, headY + k * 0.1], [0, headY - k * 0.55]], '#3b2358');
    line(c, -k * 0.5, -k * 0.1, -k * 0.5, -k * 1.1, '#5b4a3a', k * 0.06);
    circle(c, -k * 0.5, -k * 1.15, k * 0.09, '#e86bff');
  } else if (kind === 'ogre') {
    line(c, k * 0.5, -k * 0.1, k * 0.6, -k * 0.95, '#6b4a2a', k * 0.12);
    poly(c, [[-k * 0.1, headY + k * 0.14], [-k * 0.04, headY + k * 0.02], [0, headY + k * 0.14]], '#fff');
  } else if (kind === 'whelp') {
    poly(c, [[-k * 0.18, headY - k * 0.22], [-k * 0.1, headY - k * 0.5], [-k * 0.02, headY - k * 0.24]], '#f1e3b0');
    poly(c, [[k * 0.18, headY - k * 0.22], [k * 0.1, headY - k * 0.5], [k * 0.02, headY - k * 0.24]], '#f1e3b0');
  }
  c.restore();
}

export class Stage {
  constructor(canvas) {
    this.cv = canvas;
    this.ctx = canvas.getContext('2d');
    this.floats = [];
    this.seen = 0;
    this.shown = new Map(); // where each unit is drawn: it glides to where it really is
    this.cache = null;
    this.still = !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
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
  }

  // --- the island ---------------------------------------------------------------------

  /** The sea, the island and its trees, drawn once for this size. */
  island(seed) {
    const key = `${this.w}x${this.h}:${seed}`;
    if (this.cache && this.cache.key === key) return this.cache.cv;
    const cv = document.createElement('canvas');
    cv.width = Math.round(this.w * this.dpr);
    cv.height = Math.round(this.h * this.dpr);
    const c = cv.getContext('2d');
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const g = c.createLinearGradient(0, 0, 0, this.h);
    g.addColorStop(0, '#1d4a73'); g.addColorStop(1, '#173a5c');
    c.fillStyle = g; c.fillRect(0, 0, this.w, this.h);
    const rng = new Rng(seed ^ 0x9e3779b9);
    c.strokeStyle = 'rgba(255,255,255,0.08)'; c.lineWidth = 1.5;
    for (let i = 0; i < 40; i++) {
      const x = rng.next() * this.w, y = rng.next() * this.h;
      c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + 8, y - 4, x + 16, y); c.stroke();
    }
    const cx = this.w * 0.5, cy = this.h * 0.52;
    const rx = this.w * 0.46, ry = this.h * 0.44;
    const a = rng.next() * 6, b = rng.next() * 6;
    const shape = (k) => {
      c.beginPath();
      for (let i = 0; i <= 90; i++) {
        const t = (i / 90) * Math.PI * 2;
        const r = k * (1 + 0.1 * Math.sin(3 * t + a) + 0.06 * Math.sin(5 * t + b) + 0.03 * Math.sin(9 * t));
        const x = cx + Math.cos(t) * rx * r, y = cy + Math.sin(t) * ry * r;
        if (i) c.lineTo(x, y); else c.moveTo(x, y);
      }
      c.closePath();
    };
    shape(1.04); c.fillStyle = '#e0cf9a'; c.fill();
    shape(0.97); c.fillStyle = '#5b8f46'; c.fill();
    shape(0.7); c.fillStyle = '#6a9d4f'; c.fill();
    // higher ground, lit from the top left, and tufts of grass
    for (let i = 0; i < 5; i++) {
      const x = cx + (rng.next() - 0.5) * rx, y = cy + (rng.next() - 0.5) * ry;
      const r = Math.min(this.w, this.h) * (0.07 + rng.next() * 0.07);
      const hill = c.createRadialGradient(x - r * 0.3, y - r * 0.3, 0, x, y, r);
      hill.addColorStop(0, 'rgba(190,220,120,0.35)'); hill.addColorStop(0.7, 'rgba(120,160,80,0.12)'); hill.addColorStop(1, 'rgba(30,60,30,0)');
      circle(c, x, y, r, hill);
    }
    for (let i = 0; i < 260; i++) {
      const x = cx + (rng.next() - 0.5) * rx * 1.7, y = cy + (rng.next() - 0.5) * ry * 1.7;
      if (((x - cx) / (rx * 0.85)) ** 2 + ((y - cy) / (ry * 0.85)) ** 2 > 1) continue;
      const shade = rng.next() < 0.5 ? 'rgba(35,80,35,0.45)' : 'rgba(180,215,120,0.35)';
      line(c, x, y, x - 2, y - 4, shade, 1.2);
      line(c, x, y, x + 2, y - 4, shade, 1.2);
    }
    this.shore = (ctx, k) => {
      ctx.beginPath();
      for (let i = 0; i <= 90; i++) {
        const t = (i / 90) * Math.PI * 2;
        const r = k * (1 + 0.1 * Math.sin(3 * t + a) + 0.06 * Math.sin(5 * t + b) + 0.03 * Math.sin(9 * t));
        const x = cx + Math.cos(t) * rx * r, y = cy + Math.sin(t) * ry * r;
        if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
      }
      ctx.closePath();
    };
    for (let i = 0; i < 70; i++) {
      const x = this.w * (0.1 + rng.next() * 0.8), y = this.h * (0.1 + rng.next() * 0.8);
      const near = Object.values(SITES).some((p) => Math.hypot(p.x * this.w - x, p.y * this.h - y) < Math.min(this.w, this.h) * 0.14);
      const inland = ((x - cx) / (rx * 0.85)) ** 2 + ((y - cy) / (ry * 0.85)) ** 2 < 1;
      if (near || !inland) continue;
      const s = 7 + rng.next() * 6;
      poly(c, [[x, y - s * 1.6], [x - s * 0.7, y], [x + s * 0.7, y]], '#2f6a3a');
      poly(c, [[x, y - s * 2.1], [x - s * 0.55, y - s * 0.7], [x + s * 0.55, y - s * 0.7]], '#38804a');
    }
    c.setLineDash([6, 7]);
    c.strokeStyle = 'rgba(235,215,160,0.55)'; c.lineWidth = 3;
    for (const id of ['warren', 'crypt', 'lair']) {
      const p = SITES.town, q = SITES[id];
      c.beginPath(); c.moveTo(p.x * this.w, p.y * this.h);
      c.quadraticCurveTo((p.x + q.x) / 2 * this.w, ((p.y + q.y) / 2 - 0.08) * this.h, q.x * this.w, q.y * this.h);
      c.stroke();
    }
    this.cache = { key, cv };
    return cv;
  }

  drawBase(camp, ui, now = 0) {
    const c = this.ctx;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.drawImage(this.island(camp.seed), 0, 0, this.w, this.h);
    const u = Math.min(this.w, this.h) / 9;
    const t = this.still ? 0 : now / 1000; // the clock for everything that moves
    // waves running in to the shore
    c.lineWidth = 2;
    for (let i = 0; i < 2; i++) {
      const k = (t * 0.22 + i / 2) % 1;
      this.shore(c, 1.11 - k * 0.07);
      c.strokeStyle = `rgba(220,240,255,${0.35 * Math.sin(k * Math.PI)})`;
      c.stroke();
    }
    const font = (size, weight = 600) => { c.font = `${weight} ${size}px -apple-system, system-ui, sans-serif`; c.textAlign = 'center'; };
    const label = (text, x, y) => {
      font(Math.max(11, u * 0.34));
      c.shadowColor = 'rgba(0,0,0,0.6)'; c.shadowBlur = 6; c.shadowOffsetY = 3;
      c.lineWidth = 4; c.strokeStyle = 'rgba(10,20,35,0.85)'; c.strokeText(text, x, y);
      c.shadowColor = 'transparent'; c.shadowBlur = 0; c.shadowOffsetY = 0;
      c.fillStyle = '#f3ecd6'; c.fillText(text, x, y);
    };
    const pill = (text, x, y, color) => {
      const size = Math.max(10, u * 0.27);
      font(size, 700);
      const w = c.measureText(text).width + size;
      c.fillStyle = 'rgba(10,20,35,0.88)'; c.beginPath(); // a lozenge made of two half circles: older iPads have no roundRect
      c.arc(x - w / 2 + size * 0.75, y, size * 0.75, Math.PI / 2, Math.PI * 1.5);
      c.arc(x + w / 2 - size * 0.75, y, size * 0.75, -Math.PI / 2, Math.PI / 2);
      c.closePath(); c.fill();
      c.strokeStyle = color; c.lineWidth = 1.5; c.stroke();
      c.fillStyle = color; c.textBaseline = 'middle'; c.fillText(text, x, y + 0.5); c.textBaseline = 'alphabetic';
    };
    const glow = (x, y, r, rgb, a) => {
      const g = c.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(1, `rgba(${rgb},0)`);
      circle(c, x, y, r, g);
    };
    this.drawTown(camp, ui, u, t);
    label('Your town', SITES.town.x * this.w, SITES.town.y * this.h + u * 1.1);
    for (const [id, d] of Object.entries(DUNGEONS)) {
      const s = SITES[id];
      const x = s.x * this.w, y = s.y * this.h;
      const state = camp.readiness(id, ui.party);
      const open = state !== 'locked';
      if (ui.hover === id) glow(x, y - u * 0.1, u * 1.2, '255,231,154', 0.45);
      const waiting = open && !camp.cleared[id];
      if (waiting) { // a ring that spreads out from a place with a quest to do
        const k = (t * 0.6) % 1;
        c.lineWidth = 2;
        for (const [rx, alpha] of [[u * 0.95, 0.9], [u * (0.95 + k * 0.45), 0.8 * (1 - k)]]) {
          c.beginPath(); c.ellipse(x, y + u * 0.3, rx, rx * 0.42, 0, 0, Math.PI * 2);
          c.strokeStyle = `rgba(255,231,154,${alpha})`; c.stroke();
        }
      }
      c.globalAlpha = open ? 1 : 0.75;
      if (id === 'warren') {
        poly(c, [[x - u * 0.75, y + u * 0.3], [x - u * 0.5, y - u * 0.35], [x - u * 0.1, y - u * 0.55], [x + u * 0.5, y - u * 0.38], [x + u * 0.75, y + u * 0.3]], '#6d6a60');
        c.fillStyle = '#16120d'; c.beginPath(); c.ellipse(x, y + u * 0.3, u * 0.3, u * 0.5, 0, Math.PI, 0); c.fill();
        for (const side of [-1, 1]) { line(c, x + side * u * 0.36, y + u * 0.3, x + side * u * 0.33, y - u * 0.2, '#7a5a3a', u * 0.08); }
        line(c, x - u * 0.4, y - u * 0.2, x + u * 0.4, y - u * 0.2, '#7a5a3a', u * 0.08);
        for (const side of [-1, 1]) circle(c, x + side * u * 0.09, y + u * 0.08, u * 0.035, '#c8f26a');
      }
      if (id === 'crypt') { // a skull for a gate
        for (const side of [-1, 1]) {
          c.fillStyle = '#8a8a96'; c.beginPath(); c.arc(x + side * u * 0.75, y - u * 0.05, u * 0.17, Math.PI, 0); c.lineTo(x + side * u * 0.75 + u * 0.17, y + u * 0.3); c.lineTo(x + side * u * 0.75 - u * 0.17, y + u * 0.3); c.fill();
        }
        circle(c, x, y - u * 0.3, u * 0.5, '#cfcbbd');
        c.fillStyle = '#cfcbbd'; c.fillRect(x - u * 0.34, y - u * 0.1, u * 0.68, u * 0.42);
        for (const side of [-1, 1]) circle(c, x + side * u * 0.2, y - u * 0.34, u * 0.13, '#1c1a24');
        poly(c, [[x, y - u * 0.2], [x - u * 0.07, y - u * 0.06], [x + u * 0.07, y - u * 0.06]], '#1c1a24');
        c.fillStyle = '#1c1a24'; c.fillRect(x - u * 0.2, y + u * 0.04, u * 0.4, u * 0.28);
        for (let i = -1; i <= 1; i++) line(c, x + i * u * 0.11, y + u * 0.04, x + i * u * 0.11, y + u * 0.32, '#8a8a96', u * 0.035);
      }
      if (id === 'lair') {
        const shade = c.createRadialGradient(x, y, u * 0.3, x, y, u * 1.7); // the high ground around the mountain
        shade.addColorStop(0, 'rgba(45,30,25,0.45)'); shade.addColorStop(1, 'rgba(45,30,25,0)');
        circle(c, x, y, u * 1.7, shade);
        poly(c, [[x - u * 0.95, y + u * 0.35], [x - u * 0.35, y - u * 0.45], [x - u * 0.15, y - u * 0.75], [x + u * 0.12, y - u * 0.7], [x + u * 0.95, y + u * 0.35]], '#5b4a4a');
        if (open) glow(x, y + u * 0.2, u * 0.55, '255,120,40', 0.55 + 0.2 * Math.sin(t * 4));
        poly(c, [[x - u * 0.28, y + u * 0.35], [x - u * 0.12, y], [x + u * 0.12, y - u * 0.02], [x + u * 0.28, y + u * 0.35]], '#2a1d1d');
        glow(x - u * 0.02, y - u * 0.78, u * 0.3, '255,110,50', 0.9);
        for (let i = 0; i < 6; i++) { // embers rising
          const k = (t * 0.4 + i / 6) % 1;
          circle(c, x + Math.sin(i * 2.4 + t) * u * 0.22, y - u * 0.75 - k * u * 0.75, u * 0.04 * (1 - k) + 0.5, `rgba(255,${150 + i * 12},60,${1 - k})`);
        }
      }
      c.globalAlpha = 1;
      if (!open) { // a padlock with a light behind it, beside the place so it does not hide it
        const lx = x + u * 0.8, ly = y + u * 0.05;
        glow(lx, ly, u * 0.5, '255,210,90', 0.6 + 0.2 * Math.sin(t * 2.5));
        c.strokeStyle = '#ffe79a'; c.lineWidth = Math.max(2, u * 0.08); c.beginPath(); c.arc(lx, ly - u * 0.05, u * 0.14, Math.PI, 0); c.stroke();
        c.fillStyle = '#ffd24a'; c.fillRect(lx - u * 0.22, ly - u * 0.05, u * 0.44, u * 0.34);
        circle(c, lx, ly + u * 0.1, u * 0.055, '#4a3608');
      }
      if (camp.cleared[id]) { c.strokeStyle = '#8fe08f'; c.lineWidth = 5; c.beginPath(); c.moveTo(x + u * 0.55, y - u * 0.62); c.lineTo(x + u * 0.7, y - u * 0.47); c.lineTo(x + u * 1.0, y - u * 0.82); c.stroke(); }
      if (ui.site === id) { c.strokeStyle = '#ffe79a'; c.lineWidth = 3; c.beginPath(); c.arc(x, y - u * 0.1, u * 0.95, 0, Math.PI * 2); c.stroke(); }
      if (waiting) pill('! Quest available', x, y - u * ({ warren: 0.9, crypt: 1.15, lair: 1.7 })[id] + Math.sin(t * 3) * u * 0.05, '#ffe79a');
      label(d.name, x, y + u * 0.78);
      const color = !open ? '#cfd6e6' : camp.cleared[id] || state === 'ready' ? '#8fe08f' : '#ffc366';
      pill(`${open ? '' : '🔒 '}Lv ${d.level}+`, x, y + u * 1.25, color);
    }
    // what the mouse is over
    if (ui.hover) {
      const s = SITES[ui.hover];
      const d = DUNGEONS[ui.hover];
      const state = d && camp.readiness(ui.hover, ui.party);
      const text = !d ? 'Open the Town tab' : state === 'locked' ? `Clear the ${DUNGEONS[d.needs].name} to unlock`
        : state === 'ready' ? 'Party ready: see the quest' : state === 'none' ? 'Pick heroes on the Quests tab' : state === 'few' ? 'Bring more heroes' : state === 'hurt' ? 'Party is hurt: rest first' : 'Party under-levelled';
      font(Math.max(10, u * 0.27), 700);
      const half = c.measureText(text).width / 2 + 12;
      pill(text, Math.max(half, Math.min(this.w - half, s.x * this.w)), Math.max(14, s.y * this.h - u * 1.55), '#ffe79a');
    }
  }

  /** The town: a wall, a tavern with its sign, and more houses as it grows, with smoke from the chimneys. */
  drawTown(camp, ui, u, t) {
    const c = this.ctx;
    const x = SITES.town.x * this.w, y = SITES.town.y * this.h;
    if (ui.hover === 'town') {
      const g = c.createRadialGradient(x, y, 0, x, y, u * 1.7);
      g.addColorStop(0, 'rgba(255,231,154,0.55)'); g.addColorStop(1, 'rgba(255,231,154,0)');
      circle(c, x, y, u * 1.7, g);
    }
    const level = Object.values(camp.buildings).reduce((a, b) => a + b, 0);
    const houses = Math.min(8, 2 + Math.floor(level / 2));
    const wall = (from, to) => { // half of the ring: the back goes behind the houses, the front before them
      c.beginPath(); c.ellipse(x, y + u * 0.05, u * 1.35, u * 0.78, 0, from, to);
      c.strokeStyle = '#8d8a80'; c.lineWidth = u * 0.16; c.stroke();
      for (let i = 0; i <= 6; i++) {
        const a = from + ((to - from) * i) / 6;
        const px = x + Math.cos(a) * u * 1.35, py = y + u * 0.05 + Math.sin(a) * u * 0.78;
        c.fillStyle = '#a9a598'; c.fillRect(px - u * 0.08, py - u * 0.2, u * 0.16, u * 0.26);
      }
    };
    wall(Math.PI, Math.PI * 2);
    const house = (hx, hy, i, wide = 1) => {
      c.fillStyle = '#d9b98a'; c.fillRect(hx - u * 0.25 * wide, hy - u * 0.2, u * 0.5 * wide, u * 0.32);
      c.fillStyle = '#6b4a35'; c.fillRect(hx + u * 0.1 * wide, hy - u * 0.5, u * 0.09, u * 0.22);
      poly(c, [[hx - u * 0.32 * wide, hy - u * 0.2], [hx + u * 0.32 * wide, hy - u * 0.2], [hx, hy - u * 0.52]], i % 2 ? '#8f3b2e' : '#a24b32');
      c.fillStyle = '#ffd97a'; c.fillRect(hx - u * 0.15 * wide, hy - u * 0.08, u * 0.1, u * 0.1);
      for (let p = 0; p < 3; p++) {
        const k = (t * 0.3 + p / 3 + i * 0.37) % 1;
        circle(c, hx + u * 0.145 * wide + Math.sin(k * 3 + i) * u * 0.08, hy - u * 0.55 - k * u * 0.5, u * (0.05 + k * 0.08), `rgba(225,228,235,${0.45 * (1 - k)})`);
      }
    };
    const spots = [[-0.75, -0.25], [0.75, -0.25], [0, -0.42], [-0.75, 0.3], [0.75, 0.3], [-0.38, -0.02], [0.38, -0.02], [0, 0.05]];
    const placed = spots.slice(0, houses - 1).concat([[0, 0.45]]).sort((p, q) => p[1] - q[1]);
    placed.forEach(([dx, dy], i) => {
      const tavern = dx === 0 && dy === 0.45;
      house(x + dx * u, y + dy * u, i, tavern ? 1.4 : 1);
      if (tavern) { // the sign: a mug on a board
        const sx = x + u * 0.56, sy = y + u * 0.34;
        line(c, sx, sy + u * 0.25, sx, sy - u * 0.18, '#5b4330', u * 0.07);
        c.fillStyle = '#4a3322'; c.fillRect(sx - u * 0.25, sy - u * 0.55, u * 0.5, u * 0.44);
        c.fillStyle = '#ffc83a'; c.fillRect(sx - u * 0.14, sy - u * 0.4, u * 0.2, u * 0.24);
        c.lineWidth = u * 0.05; c.strokeStyle = '#ffc83a';
        c.beginPath(); c.arc(sx + u * 0.06, sy - u * 0.28, u * 0.09, -Math.PI / 2, Math.PI / 2); c.stroke();
        for (let f = 0; f < 3; f++) circle(c, sx - u * (0.11 - f * 0.07), sy - u * 0.42, u * 0.055, '#fff');
      }
    });
    wall(0, Math.PI * 0.36);
    wall(Math.PI * 0.64, Math.PI);
  }

  siteAt(px, py) {
    const u = Math.min(this.w, this.h) / 9;
    for (const [id, s] of Object.entries(SITES)) {
      const dx = px - s.x * this.w, dy = py - s.y * this.h;
      // the place itself, or the name and level written under it
      if (Math.hypot(dx, dy) < u * 1.1 || (Math.abs(dx) < u && dy > 0 && dy < u * 1.5)) return id;
    }
    return null;
  }

  // --- the battle floor ---------------------------------------------------------------

  layout() {
    const top = 40; // the turn order sits here
    this.ts = Math.max(20, Math.floor(Math.min(this.w / W, (this.h - top - 4) / H)));
    this.ox = Math.floor((this.w - this.ts * W) / 2);
    this.oy = top + Math.floor((this.h - top - this.ts * H) / 2);
  }

  tileAt(px, py) {
    const x = Math.floor((px - this.ox) / this.ts), y = Math.floor((py - this.oy) / this.ts);
    return x >= 0 && y >= 0 && x < W && y < H ? { x, y } : null;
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
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.fillStyle = '#0f1424'; c.fillRect(0, 0, this.w, this.h);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        c.fillStyle = (x + y) % 2 ? '#3b3f52' : '#34384a';
        c.fillRect(ox + x * ts, oy + y * ts, ts, ts);
        for (let i = 0; i < 4; i++) { // grit and cracks, the same every time for a square
          const n = (x * 73 + y * 151 + i * 37) % 97;
          c.fillStyle = i % 2 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.18)';
          c.fillRect(ox + x * ts + ts * (0.1 + (n % 8) / 10), oy + y * ts + ts * (0.1 + ((n >> 3) % 8) / 10), ts * (0.04 + (n % 3) * 0.02), ts * 0.03);
        }
        if (b.rocks.has(y * W + x)) {
          poly(c, [[ox + x * ts + ts * 0.15, oy + y * ts + ts * 0.85], [ox + x * ts + ts * 0.3, oy + y * ts + ts * 0.3], [ox + x * ts + ts * 0.65, oy + y * ts + ts * 0.2], [ox + x * ts + ts * 0.9, oy + y * ts + ts * 0.8]], '#6c7080');
          poly(c, [[ox + x * ts + ts * 0.3, oy + y * ts + ts * 0.3], [ox + x * ts + ts * 0.65, oy + y * ts + ts * 0.2], [ox + x * ts + ts * 0.55, oy + y * ts + ts * 0.5]], '#8b90a2');
        }
      }
    }
    c.strokeStyle = 'rgba(255,255,255,0.05)'; c.lineWidth = 1;
    for (let i = 0; i <= W; i++) { c.beginPath(); c.moveTo(ox + i * ts, oy); c.lineTo(ox + i * ts, oy + H * ts); c.stroke(); }
    for (let i = 0; i <= H; i++) { c.beginPath(); c.moveTo(ox, oy + i * ts); c.lineTo(ox + W * ts, oy + i * ts); c.stroke(); }
    const colors = { move: 'rgba(90,160,255,0.35)', hit: 'rgba(255,90,70,0.45)', cast: 'rgba(255,170,60,0.4)', ally: 'rgba(90,220,140,0.4)' };
    for (const m of ui.marks || []) {
      if (m.kind === 'reach') continue;
      c.fillStyle = colors[m.kind] || colors.move;
      c.fillRect(ox + m.x * ts + 1, oy + m.y * ts + 1, ts - 2, ts - 2);
    }
    // units glide from square to square, and the one whose turn it is stands in a ring
    const cur = b.over ? null : b.cur;
    const drawn = [...b.units].sort((p, q) => p.y - q.y);
    for (const u of drawn) {
      let p = this.shown.get(u.id);
      if (!p) { p = { x: u.x, y: u.y }; this.shown.set(u.id, p); }
      p.x += (u.x - p.x) * 0.25;
      p.y += (u.y - p.y) * 0.25;
      if (Math.abs(u.x - p.x) < 0.01) p.x = u.x;
      if (Math.abs(u.y - p.y) < 0.01) p.y = u.y;
      if (u.down && u.team === 'monster') continue;
      const cx = ox + (p.x + 0.5) * ts, cy = oy + (p.y + 0.5) * ts;
      if (u === cur) {
        c.strokeStyle = '#ffe79a'; c.lineWidth = 3;
        c.beginPath(); c.ellipse(cx, cy + ts * 0.3, ts * 0.46, ts * 0.2, 0, 0, Math.PI * 2); c.stroke();
      }
      if (u.id === ui.spot) { // pointed at in the turn order
        c.strokeStyle = '#7fe7ff'; c.lineWidth = 3;
        c.strokeRect(cx - ts * 0.48, cy - ts * 0.48, ts * 0.96, ts * 0.96);
      }
      const bob = u === cur ? Math.sin(now / 160) * 1.5 : 0;
      figure(c, u.kind, u.team, cx, cy + ts * 0.3 + bob, ts * 0.78, u.down);
      if (u.num && !u.down) { // the same number as in the turn order
        circle(c, cx - ts * 0.33, cy - ts * 0.33, ts * 0.15, '#a33b3b', '#fff');
        c.fillStyle = '#fff'; c.font = `800 ${Math.round(ts * 0.2)}px system-ui, sans-serif`;
        c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(u.num, cx - ts * 0.33, cy - ts * 0.32); c.textBaseline = 'alphabetic';
      }
      if (!u.down) {
        const bw = ts * 0.72, bx = cx - bw / 2, by = cy + ts * 0.4;
        c.fillStyle = 'rgba(0,0,0,0.6)'; c.fillRect(bx - 1, by - 1, bw + 2, 6);
        const f = u.hp / u.maxHp;
        c.fillStyle = f > 0.5 ? '#5fd06a' : f > 0.25 ? '#e8c43a' : '#e0503a';
        c.fillRect(bx, by, bw * f, 4);
      }
    }
    for (const m of ui.marks || []) {
      const mx = ox + (m.x + 0.5) * ts, my = oy + (m.y + 0.5) * ts;
      if (m.kind === 'reach') { // could be struck after moving
        c.setLineDash([5, 4]); c.strokeStyle = 'rgba(255,120,100,0.85)'; c.lineWidth = 2;
        c.strokeRect(ox + m.x * ts + 3, oy + m.y * ts + 3, ts - 6, ts - 6);
        c.setLineDash([]);
      }
      if (m.kind === 'hit') { // a crosshair on an enemy in range
        const r = ts * 0.36;
        circle(c, mx, my, r, null, '#ff6a55');
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) line(c, mx + dx * r * 0.7, my + dy * r * 0.7, mx + dx * r * 1.3, my + dy * r * 1.3, '#ff6a55', 2);
      }
      if (m.kind === 'hit' || m.kind === 'cast') {
        c.strokeStyle = m.kind === 'hit' ? '#ff6a55' : '#ffb04a'; c.lineWidth = 2;
        c.strokeRect(ox + m.x * ts + 2, oy + m.y * ts + 2, ts - 4, ts - 4);
      }
    }
    // what just happened, as numbers that float up
    for (; this.seen < b.events.length; this.seen++) {
      const e = b.events[this.seen];
      const u = b.unit(e.id);
      if (!u) continue;
      const text = e.kind === 'miss' ? 'miss' : e.kind === 'down' ? '✕' : `${e.kind === 'heal' ? '+' : '-'}${e.amount}${e.kind === 'crit' ? '!' : ''}`;
      const color = e.kind === 'heal' ? '#7dffa0' : e.kind === 'miss' ? '#cfd6e6' : e.kind === 'crit' ? '#ffd24a' : '#ff7a6a';
      this.floats.push({ x: u.x, y: u.y, text, color, t0: now });
    }
    this.floats = this.floats.filter((f) => now - f.t0 < 1100);
    c.textAlign = 'center';
    c.font = `800 ${Math.round(ts * 0.38)}px -apple-system, system-ui, sans-serif`;
    for (const f of this.floats) {
      const k = (now - f.t0) / 1100;
      c.globalAlpha = 1 - k * k;
      const x = ox + (f.x + 0.5) * ts, y = oy + (f.y + 0.2) * ts - k * ts * 0.6;
      c.lineWidth = 4; c.strokeStyle = 'rgba(10,15,30,0.9)'; c.strokeText(f.text, x, y);
      c.fillStyle = f.color; c.fillText(f.text, x, y);
    }
    c.globalAlpha = 1;
  }

  /** Forgets the units of a finished fight. */
  clear() {
    this.shown.clear();
    this.floats = [];
    this.seen = 0;
  }
}

