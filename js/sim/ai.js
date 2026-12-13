// How a computer-controlled unit plays its turn: look at every square it could walk to, work out the
// best thing to do from there, and go for the best of them. Monsters use it, and so do heroes on
// auto, so it knows about the special moves too.
import { average } from './dice.js';
import { W, H, dist, inBounds, NEIGHBOURS } from './grid.js';

const chance = (bonus, ac, advantage = false) => {
  const p = Math.min(0.95, Math.max(0.05, (21 - (ac - bonus)) / 20));
  return advantage ? 1 - (1 - p) * (1 - p) : p;
};

/** How many steps every square is from the nearest of `targets`, walking round rocks. */
function field(b, targets) {
  const d = new Map();
  const queue = [];
  for (const t of targets) { d.set(t.y * W + t.x, 0); queue.push([t.x, t.y]); }
  while (queue.length) {
    const [x, y] = queue.shift();
    for (const [dx, dy] of NEIGHBOURS) {
      const nx = x + dx, ny = y + dy;
      const key = ny * W + nx;
      if (!inBounds(nx, ny) || d.has(key) || b.rocks.has(key)) continue;
      d.set(key, d.get(y * W + x) + 1);
      queue.push([nx, ny]);
    }
  }
  return d;
}

/** Everything useful `u` could do from square `pos`, each with a score. */
function options(b, u, pos, foes) {
  const out = [];
  const at = { x: pos.x, y: pos.y };
  const nearFoe = foes.length ? Math.min(...foes.map((f) => dist(at, f))) : 9;
  const kill = (dmg, f) => (dmg >= f.hp ? 6 : 0);
  for (const f of foes) {
    const atk = b.attackFor(u, f, at);
    if (!atk) continue;
    const base = chance(atk.bonus, f.ac) * (average(atk.dice) + u.dmgBonus);
    let score = base + kill(base * 1.5, f) + (1 - f.hp / f.maxHp) * 2;
    if (atk.sneak && b.units.some((o) => o !== u && o.team === u.team && !o.down && dist(o, f) <= 1)) {
      score += chance(atk.bonus, f.ac) * average(atk.sneak);
    }
    out.push({ score, act: { type: 'attack', target: f.id } });
  }
  const sp = u.special;
  if (sp && u.uses > 0) {
    if (sp.kind === 'selfheal' && u.hp <= u.maxHp * 0.4) {
      out.push({ score: 9 + (u.maxHp - u.hp) / 2, act: { type: 'special', arg: {} } });
    } else if (sp.kind === 'heal') {
      for (const a of b.units) {
        if (a.team !== u.team || dist(at, a) > sp.range) continue;
        const missing = a.down ? a.maxHp : a.maxHp - a.hp;
        const amount = average(sp.dice);
        if (a.down) out.push({ score: 12, act: { type: 'special', arg: { target: a.id } } });
        else if (missing >= Math.max(5, amount * 0.8)) {
          out.push({ score: Math.min(missing, amount) * 0.9 + (a.hp < a.maxHp * 0.4 ? 3 : 0), act: { type: 'special', arg: { target: a.id } } });
        }
      }
    } else if (sp.kind === 'area') {
      for (const f of foes) {
        if (dist(at, f) > sp.range) continue;
        const caught = foes.filter((o) => dist(o, f) <= sp.radius).length;
        const score = caught * average(sp.dice) * 0.7 - (caught < 2 ? 3 : 0);
        out.push({ score, act: { type: 'special', arg: { x: f.x, y: f.y } } });
      }
    } else if (sp.kind === 'attack') {
      for (const f of foes) {
        if (dist(at, f) > sp.range) continue;
        const dmg = chance(sp.bonus, f.ac, true) * average(sp.dice);
        out.push({ score: dmg + kill(dmg * 1.5, f) + 1, act: { type: 'special', arg: { target: f.id } } });
      }
    } else if (sp.kind === 'multi') {
      for (const f of foes) {
        if (dist(at, f) > sp.range) continue;
        const dmg = sp.shots * chance(u.atk.bonus, f.ac) * (average(u.atk.dice) + u.dmgBonus) * 0.95;
        out.push({ score: dmg + kill(dmg, f), act: { type: 'special', arg: { target: f.id } } });
      }
    }
  }
  if (u.atk.range > 1 && out.length) {
    for (const o of out) o.score += nearFoe >= 3 ? 1.5 : nearFoe <= 1 ? -1.5 : 0; // archers and mages keep their distance
  }
  return out;
}

export function autoTurn(b, u) {
  const foes = b.foesOf(u);
  if (!foes.length) return;
  const cells = [...b.reachable(u)].map(([key, cost]) => ({ x: key % W, y: Math.floor(key / W), cost }));
  let best = null;
  for (const c of cells) {
    for (const o of options(b, u, c, foes)) {
      const score = o.score - 0.05 * c.cost;
      if (!best || score > best.score) best = { score, cell: c, act: o.act };
    }
  }
  if (best) {
    if (best.cell.cost > 0) b.move(best.cell.x, best.cell.y);
    if (best.act.type === 'attack') b.attack(best.act.target);
    else b.special(best.act.arg);
    return;
  }
  // nothing to hit this turn: walk towards the nearest enemy, round the rocks
  const toward = field(b, foes);
  let step = null;
  for (const c of cells) {
    const d = toward.get(c.y * W + c.x);
    if (d === undefined) continue;
    if (!step || d < step.d || (d === step.d && c.cost < step.cost)) step = { ...c, d };
  }
  if (step && step.cost > 0) b.move(step.x, step.y);
  // a unit that closed in with movement to spare can still strike
  const near = b.foesOf(u).find((f) => b.attackFor(u, f));
  if (near) b.attack(near.id);
}
