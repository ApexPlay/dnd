// One fight, in turns. Everyone rolls for initiative and then acts in that order: move, then
// one action (attack, special move, dash), then end the turn. It is all seeded dice, so the same
// fight with the same orders always plays out the same way.
import { Rng } from './rng.js';
import { roll, d20 } from './dice.js';
import { MONSTERS, CLASSES } from '../data.js';
import { heroStats } from './stats.js';
import { autoTurn } from './ai.js';
import { W, H, dist, inBounds, NEIGHBOURS } from './grid.js';

const HERO_CELLS = [[0, 2], [1, 1], [1, 4], [0, 5], [0, 3], [1, 6]];
const MONSTER_CELLS = [[9, 3], [8, 1], [8, 5], [9, 5], [9, 1], [8, 3], [9, 6], [9, 2]];

export class Battle {
  /** `heroes` are { id, name, cls, level, hp }; `kinds` are monster ids; `buildings` the town's levels. */
  constructor(seed, heroes, kinds, buildings = {}) {
    this.rng = new Rng(seed);
    this.log = [];
    this.events = []; // what the screen should show: hits, misses, healing
    this.round = 1;
    this.over = null; // 'won', 'lost' or 'fled'
    this.units = [];
    this.rocks = new Set();
    this.nextId = 1;
    const perColumn = [0, 0, 0, 0];
    for (let tries = 0; this.rocks.size < 7 && tries < 80; tries++) {
      const x = this.rng.int(3, 6);
      const y = this.rng.int(0, H - 1);
      if (perColumn[x - 3] >= 4 || this.rocks.has(y * W + x)) continue; // never wall the room in
      this.rocks.add(y * W + x);
      perColumn[x - 3]++;
    }
    heroes.forEach((h, i) => {
      const s = heroStats(h, buildings);
      const [x, y] = HERO_CELLS[i];
      this.units.push({
        id: this.nextId++, team: 'hero', kind: h.cls, heroId: h.id, name: h.name, letter: CLASSES[h.cls].letter,
        x, y, hp: Math.max(1, Math.min(h.hp, s.maxHp)), maxHp: s.maxHp, ac: s.ac, speed: s.speed, init: s.init,
        atk: s.atk, dmgBonus: s.dmgBonus, special: s.special, uses: s.special.uses, save: 2, down: false,
      });
    });
    kinds.forEach((k, i) => {
      const m = MONSTERS[k];
      const [x, y] = MONSTER_CELLS[i];
      this.units.push({
        // two or more of a kind are numbered, so you can tell which one is which
        num: kinds.filter((o) => o === k).length > 1 ? kinds.slice(0, i + 1).filter((o) => o === k).length : 0,
        id: this.nextId++, team: 'monster', kind: k, name: m.name, letter: m.letter, x, y,
        hp: m.hp, maxHp: m.hp, ac: m.ac, speed: m.speed, init: m.init, atk: m.attack, ranged: m.ranged || null,
        dmgBonus: 0, keepDistance: !!m.keepDistance, boss: !!m.boss, xp: m.xp, save: m.boss ? 2 : 1, down: false,
      });
    });
    for (const u of this.units) if (u.num) u.name = `${u.name} ${u.num}`;
    for (const u of this.units) u.rolled = d20(this.rng) + u.init;
    this.order = this.units.slice().sort((a, b) => b.rolled - a.rolled || b.init - a.init || a.id - b.id).map((u) => u.id);
    this.turn = -1;
    this.advance();
  }

  unit(id) { return this.units.find((u) => u.id === id); }
  get cur() { return this.unit(this.order[this.turn]); }
  get heroTurn() { return !this.over && this.cur.team === 'hero'; }
  unitAt(x, y) { return this.units.find((u) => !u.down && u.x === x && u.y === y) || null; }
  foesOf(u) { return this.units.filter((o) => o.team !== u.team && !o.down); }
  alliesOf(u) { return this.units.filter((o) => o.team === u.team && !o.down); }

  say(text) {
    this.log.push(text);
    if (this.log.length > 200) this.log.shift();
  }

  /** The next unit that is still standing gets its turn. */
  advance() {
    for (let i = 0; i < this.order.length; i++) {
      this.turn++;
      if (this.turn >= this.order.length) { this.turn = 0; this.round++; }
      const u = this.cur;
      if (!u.down) {
        u.movesLeft = u.speed;
        u.acted = false;
        return;
      }
    }
  }

  /** The squares `u` can walk to this turn, and what each costs. */
  reachable(u) {
    const seen = new Map([[u.y * W + u.x, 0]]);
    const queue = [[u.x, u.y]];
    while (queue.length) {
      const [x, y] = queue.shift();
      const d = seen.get(y * W + x);
      if (d >= u.movesLeft) continue;
      for (const [dx, dy] of NEIGHBOURS) {
        const nx = x + dx, ny = y + dy;
        const key = ny * W + nx;
        if (!inBounds(nx, ny) || seen.has(key) || this.rocks.has(key) || this.unitAt(nx, ny)) continue;
        seen.set(key, d + 1);
        queue.push([nx, ny]);
      }
    }
    return seen;
  }

  /** Which of its attacks `u` can use on `t` from where it stands, if any. */
  attackFor(u, t, from = u) {
    const d = dist(from, t);
    if (u.ranged && d > 1 && d <= u.ranged.range) return u.ranged;
    return d <= u.atk.range ? u.atk : null;
  }

  // --- what a unit can do on its turn --------------------------------------------------

  move(x, y) {
    const u = this.cur;
    if (this.over) return { error: 'The fight is over.' };
    const cost = this.reachable(u).get(y * W + x);
    if (cost === undefined || cost === 0) return { error: 'You cannot go there.' };
    u.x = x;
    u.y = y;
    u.movesLeft -= cost;
    return { ok: true };
  }

  attack(targetId) {
    const u = this.cur;
    const t = this.unit(targetId);
    if (this.over || u.acted) return { error: 'You have already acted this turn.' };
    if (!t || t.down || t.team === u.team) return { error: 'Pick an enemy.' };
    const atk = this.attackFor(u, t);
    if (!atk) return { error: 'Out of range.' };
    this.strike(u, t, atk);
    u.acted = true;
    this.checkOver();
    return { ok: true };
  }

  /** `arg` is { target: id } for a unit, or { x, y } for a square. */
  special(arg) {
    const u = this.cur;
    const sp = u.special;
    if (this.over || u.acted) return { error: 'You have already acted this turn.' };
    if (!sp) return { error: 'No special move.' };
    if (u.uses <= 0) return { error: 'No uses left.' };
    const t = arg.target !== undefined ? this.unit(arg.target) : null;
    if (sp.kind === 'selfheal') {
      this.heal(u, roll(this.rng, sp.dice), sp.name);
    } else if (sp.kind === 'heal') {
      if (!t || t.team !== u.team) return { error: 'Pick an ally.' };
      if (dist(u, t) > sp.range) return { error: 'Out of range.' };
      this.heal(t, roll(this.rng, sp.dice), sp.name, u);
    } else if (sp.kind === 'area') {
      if (arg.x === undefined || dist(u, arg) > sp.range) return { error: 'Out of range.' };
      const hit = this.foesOf(u).filter((f) => dist(f, arg) <= sp.radius);
      if (!hit.length) return { error: 'No enemies there.' };
      const dmg = roll(this.rng, sp.dice);
      this.say(`${u.name} casts ${sp.name}! ${dmg} damage, or half on a save (DC ${sp.dc}).`);
      for (const f of hit) {
        const save = d20(this.rng) + f.save;
        const taken = save >= sp.dc ? Math.max(1, Math.floor(dmg / 2)) : dmg;
        this.say(`  ${f.name} ${save >= sp.dc ? `saves (${save}) and takes` : `fails (${save}) and takes`} ${taken}.`);
        this.hurt(f, taken);
      }
    } else {
      if (!t || t.down || t.team === u.team) return { error: 'Pick an enemy.' };
      if (dist(u, t) > sp.range) return { error: 'Out of range.' };
      if (sp.kind === 'attack') {
        this.strike(u, t, { name: sp.name, bonus: sp.bonus, dice: sp.dice }, { advantage: true });
      } else if (sp.kind === 'multi') {
        for (let i = 0; i < sp.shots && !t.down; i++) this.strike(u, t, u.atk);
      }
    }
    u.uses--;
    u.acted = true;
    this.checkOver();
    return { ok: true };
  }

  dash() {
    const u = this.cur;
    if (this.over || u.acted) return { error: 'You have already acted this turn.' };
    u.acted = true;
    u.movesLeft += u.speed;
    this.say(`${u.name} dashes.`);
    return { ok: true };
  }

  end() {
    if (this.over) return { error: 'The fight is over.' };
    this.advance();
    return { ok: true };
  }

  /** A computer-controlled unit takes its whole turn (monsters, or heroes on auto). */
  autoPlay() {
    if (this.over) return { error: 'The fight is over.' };
    autoTurn(this, this.cur);
    if (!this.over) this.advance();
    return { ok: true };
  }

  retreat() {
    if (this.over) return { error: 'The fight is over.' };
    this.over = 'fled';
    this.say('The party retreats.');
    return { ok: true };
  }

  // --- the dice ----------------------------------------------------------------------

  strike(a, t, atk, { advantage = false } = {}) {
    const r1 = d20(this.rng);
    const r2 = advantage ? d20(this.rng) : 0;
    const r = Math.max(r1, r2);
    const crit = r === 20;
    const total = r + atk.bonus;
    const shown = advantage ? `${r1}/${r2}` : `${r}`;
    if (!(crit || (r !== 1 && total >= t.ac))) {
      this.say(`${a.name} uses ${atk.name} on ${t.name}: ${shown}+${atk.bonus} = ${total} against AC ${t.ac}. Miss.`);
      this.events.push({ kind: 'miss', id: t.id });
      return false;
    }
    let dmg = roll(this.rng, atk.dice, { crit }) + (a.dmgBonus || 0);
    let sneak = 0;
    if (atk.sneak && this.units.some((o) => o !== a && o.team === a.team && !o.down && dist(o, t) <= 1)) {
      sneak = roll(this.rng, atk.sneak, { crit });
      dmg += sneak;
    }
    this.say(`${a.name} uses ${atk.name} on ${t.name}: ${shown}+${atk.bonus} = ${total} against AC ${t.ac}. ${crit ? 'Critical hit! ' : 'Hit. '}${dmg} damage${sneak ? ' (sneak attack)' : ''}.`);
    this.hurt(t, dmg, crit);
    return true;
  }

  hurt(t, amount, crit = false) {
    t.hp = Math.max(0, t.hp - amount);
    this.events.push({ kind: crit ? 'crit' : 'hit', id: t.id, amount });
    if (t.hp === 0 && !t.down) {
      t.down = true;
      this.say(`${t.name} ${t.team === 'hero' ? 'falls unconscious' : 'is defeated'}!`);
      this.events.push({ kind: 'down', id: t.id });
    }
  }

  heal(t, amount, name, by = t) {
    const wasDown = t.down;
    t.hp = Math.min(t.maxHp, t.hp + amount);
    t.down = false;
    this.say(`${by.name} uses ${name}${t === by ? '' : ` on ${t.name}`}: ${amount} healed${wasDown ? `, and ${t.name} stands up` : ''}.`);
    this.events.push({ kind: 'heal', id: t.id, amount });
  }

  checkOver() {
    if (this.over) return true;
    if (!this.units.some((u) => u.team === 'monster' && !u.down)) this.over = 'won';
    else if (!this.units.some((u) => u.team === 'hero' && !u.down)) this.over = 'lost';
    if (this.over === 'won') this.say('Victory!');
    if (this.over === 'lost') this.say('The party has fallen.');
    return !!this.over;
  }
}
