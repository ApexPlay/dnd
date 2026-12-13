// The whole game apart from the fights: your heroes, your town, the days that pass, the dungeons you
// have cleared. Everything you do is a command (the same way every time, from a seed), so a save is just
// the seed and the commands so far, and two players could one day carry out the same commands.
import { Rng } from './rng.js';
import { Battle } from './battle.js';
import { heroStats, levelFor } from './stats.js';
import {
  BUILDINGS, START_BUILDINGS, CLASSES, DUNGEONS, START_PARTY, NAMES, RECRUIT_COST, PARTY_SIZE,
} from '../data.js';

const RESOURCES = ['gold', 'timber', 'iron'];
const BATTLE_COMMANDS = ['move', 'attack', 'special', 'dash', 'end', 'auto', 'retreat'];

export class Campaign {
  /** `players` is how many share the game; with five, a fifth hero starts with them. */
  constructor(seed, players = 1) {
    this.players = players;
    this.seed = seed >>> 0;
    this.rng = new Rng(this.seed);
    this.day = 1;
    this.res = { gold: 60, timber: 20, iron: 10 };
    this.buildings = { ...START_BUILDINGS };
    this.cleared = {};
    this.heroes = [];
    this.nextHeroId = 1;
    for (const cls of players > PARTY_SIZE ? [...START_PARTY, 'ranger'] : START_PARTY) this.addHero(cls);
    this.phase = 'base'; // 'base', 'battle', 'cleared' (a room is done), 'summary' (the dungeon is over)
    this.run = null;
    this.battle = null;
    this.news = [];
    this.won = false;
    this.commands = [];
  }

  say(text) {
    this.news.push(text);
    if (this.news.length > 60) this.news.shift();
  }

  addHero(cls) {
    const used = new Set(this.heroes.map((h) => h.name));
    const free = NAMES.filter((n) => !used.has(n));
    const name = free[this.rng.int(0, free.length - 1)];
    const hero = { id: this.nextHeroId++, name, cls, level: 1, xp: 0, hp: 0 };
    hero.hp = heroStats(hero, this.buildings).maxHp;
    this.heroes.push(hero);
    return hero;
  }

  hero(id) { return this.heroes.find((h) => h.id === id); }
  stats(hero) { return heroStats(hero, this.buildings); }
  get partySize() { return Math.max(PARTY_SIZE, this.players); }
  get rosterLimit() { return this.partySize + this.buildings.tavern; }

  canAfford(cost) { return Object.entries(cost).every(([r, n]) => this.res[r] >= n); }
  /** What the next level of a building costs: the base cost times the level. */
  costOf(id) {
    const next = this.buildings[id] + 1;
    return Object.fromEntries(Object.entries(BUILDINGS[id].cost).map(([r, n]) => [r, n * next]));
  }
  unlocked(id) { const need = DUNGEONS[id].needs; return !need || !!this.cleared[need]; }
  /** How a party measures up to a dungeon: 'locked', 'none' (nobody picked), 'few' (under 3), 'low' (level), 'hurt' (under 2/3 HP) or 'ready'. */
  readiness(id, party) {
    if (!this.unlocked(id)) return 'locked';
    const heroes = [...party].map((i) => this.hero(i)).filter(Boolean);
    if (!heroes.length) return 'none';
    const mean = (f) => heroes.reduce((n, h) => n + f(h), 0) / heroes.length;
    if (mean((h) => h.level) < DUNGEONS[id].level) return 'low';
    if (heroes.length < 3) return 'few';
    return mean((h) => h.hp / this.stats(h).maxHp) < 2 / 3 ? 'hurt' : 'ready';
  }
  income() {
    const b = this.buildings;
    return { gold: 5 + 5 * b.tavern, timber: 2 * b.sawmill, iron: 2 * b.mine };
  }

  /** Everything the game does with a command. Returns { ok: true } or { error }. */
  command(c) {
    const done = this.run_(c);
    if (done.ok) this.commands.push(c);
    return done;
  }

  run_(c) {
    if (BATTLE_COMMANDS.includes(c.type)) return this.fight(c);
    if (this.phase === 'base') {
      if (c.type === 'recruit') return this.recruit(c.cls);
      if (c.type === 'build') return this.build(c.id);
      if (c.type === 'rest') return this.rest();
      if (c.type === 'enter') return this.enter(c.dungeon, c.party);
    } else if (this.phase === 'cleared') {
      if (c.type === 'continue') return this.nextRoom();
      if (c.type === 'leave') return this.finish('left');
    } else if (this.phase === 'summary' && c.type === 'done') {
      this.run = null;
      this.phase = 'base';
      return { ok: true };
    }
    return { error: 'You cannot do that now.' };
  }

  // --- the town ----------------------------------------------------------------------

  recruit(cls) {
    if (!CLASSES[cls]) return { error: 'Unknown class.' };
    if (this.heroes.length >= this.rosterLimit) return { error: 'The tavern is full. Upgrade it for more room.' };
    if (this.res.gold < RECRUIT_COST) return { error: `Recruiting costs ${RECRUIT_COST} gold.` };
    this.res.gold -= RECRUIT_COST;
    const h = this.addHero(cls);
    this.say(`${h.name} the ${CLASSES[cls].name} joins you.`);
    return { ok: true };
  }

  build(id) {
    const def = BUILDINGS[id];
    if (!def) return { error: 'Unknown building.' };
    if (this.buildings[id] >= def.max) return { error: 'Already at its highest level.' };
    const cost = this.costOf(id);
    if (!this.canAfford(cost)) return { error: 'You cannot afford that.' };
    for (const [r, n] of Object.entries(cost)) this.res[r] -= n;
    this.buildings[id]++;
    for (const h of this.heroes) h.hp = Math.min(this.stats(h).maxHp, h.hp);
    this.say(`${def.name} is now level ${this.buildings[id]}.`);
    return { ok: true };
  }

  /** A day goes by: the town pays out. */
  passDay() {
    this.day++;
    const inc = this.income();
    for (const r of RESOURCES) this.res[r] += inc[r];
  }

  rest() {
    this.passDay();
    for (const h of this.heroes) {
      const max = this.stats(h).maxHp;
      h.hp = this.buildings.temple ? max : Math.min(max, h.hp + Math.ceil(max / 2));
    }
    this.say(this.buildings.temple ? 'A day of rest. The temple heals everyone.' : 'A day of rest. Everyone heals a little.');
    return { ok: true };
  }

  // --- dungeons ----------------------------------------------------------------------

  enter(id, party) {
    const d = DUNGEONS[id];
    if (!d) return { error: 'Unknown place.' };
    if (!this.unlocked(id)) return { error: 'That place is not open to you yet.' };
    const ids = [...new Set(party)];
    if (ids.length < 1 || ids.length > this.partySize || ids.some((i) => !this.hero(i))) return { error: `Pick 1 to ${this.partySize} heroes.` };
    this.run = { dungeon: id, room: 0, party: ids, loot: { gold: 0, timber: 0, iron: 0 }, xp: 0, result: null, levelUps: [] };
    this.startRoom();
    return { ok: true };
  }

  startRoom() {
    const d = DUNGEONS[this.run.dungeon];
    const heroes = this.run.party.map((i) => this.hero(i));
    this.battle = new Battle(this.rng.int(1, 2 ** 31 - 1), heroes, d.rooms[this.run.room], this.buildings);
    this.phase = 'battle';
    this.say(`${d.name}: room ${this.run.room + 1} of ${d.rooms.length}.`);
  }

  fight(c) {
    if (this.phase !== 'battle') return { error: 'There is no fight.' };
    const b = this.battle;
    if (!b.heroTurn && c.type !== 'retreat' && c.type !== 'auto') return { error: 'It is not your turn.' };
    let r;
    if (c.type === 'move') r = b.move(c.x, c.y);
    else if (c.type === 'attack') r = b.attack(c.target);
    else if (c.type === 'special') r = b.special(c.arg || {});
    else if (c.type === 'dash') r = b.dash();
    else if (c.type === 'end') r = b.end();
    else if (c.type === 'retreat') r = b.retreat();
    else r = b.autoPlay(); // 'auto': whoever's turn it is plays itself
    if (r.ok && b.over) this.endFight();
    return r;
  }

  endFight() {
    const b = this.battle;
    const run = this.run;
    for (const u of b.units) {
      if (u.team !== 'hero') continue;
      const h = this.hero(u.heroId);
      h.hp = Math.max(1, u.hp);
    }
    if (b.over === 'won') {
      const d = DUNGEONS[run.dungeon];
      const library = this.buildings.library;
      const total = b.units.filter((u) => u.team === 'monster').reduce((n, u) => n + u.xp, 0);
      const each = Math.floor((total * (1 + 0.1 * library)) / run.party.length);
      for (const id of run.party) this.award(this.hero(id), each);
      run.xp += each;
      run.loot.gold += 8 + 4 * run.room;
      run.room++;
      if (run.room < d.rooms.length) {
        this.phase = 'cleared';
        this.say(`The room is clear. Everyone earns ${each} experience.`);
      } else {
        const repeat = !!this.cleared[run.dungeon];
        for (const [r, n] of Object.entries(d.loot)) run.loot[r] += repeat ? Math.floor(n / 2) : n;
        this.cleared[run.dungeon] = true;
        this.finish('cleared');
      }
    } else if (b.over === 'lost') {
      this.finish('defeated');
    } else {
      this.finish('left');
    }
  }

  nextRoom() {
    this.startRoom();
    return { ok: true };
  }

  award(hero, xp) {
    hero.xp += xp;
    const level = levelFor(hero.xp);
    while (hero.level < level) {
      hero.level++;
      hero.hp += this.stats(hero).maxHp - this.stats({ ...hero, level: hero.level - 1 }).maxHp;
      this.run.levelUps.push(`${hero.name} reaches level ${hero.level}!`);
      this.say(`${hero.name} reaches level ${hero.level}!`);
    }
  }

  finish(result) {
    const run = this.run;
    run.result = result;
    if (result === 'defeated') {
      for (const r of RESOURCES) run.loot[r] = Math.floor(run.loot[r] / 2);
      this.say('The party was beaten back, but you rescued half of the loot.');
    }
    for (const r of RESOURCES) this.res[r] += run.loot[r];
    this.passDay();
    this.battle = null;
    this.phase = 'summary';
    if (!this.won && Object.keys(DUNGEONS).every((d) => this.cleared[d])) {
      this.won = true;
      this.say('Every dungeon is cleared. You win! You can keep playing.');
    }
    return { ok: true };
  }
}

export const SAVE_VERSION = 1;

/** A save is the seed and every command so far. */
export function toSave(c) { return { v: SAVE_VERSION, seed: c.seed, players: c.players, commands: c.commands }; }

/** The game again, by playing the commands back. Null if the save is not one this version can read. */
export function fromSave(save) {
  if (!save || save.v !== SAVE_VERSION || !Array.isArray(save.commands)) return null;
  const c = new Campaign(save.seed, save.players || 1);
  for (const cmd of save.commands) if (!c.command(cmd).ok) return null;
  return c;
}
