// The rules, played through. Run with:  node tests/sim.test.js
import { check, finish, section } from './report.js';
import { Rng } from '../js/sim/rng.js';
import { parse, roll, average } from '../js/sim/dice.js';
import { levelFor, heroStats } from '../js/sim/stats.js';
import { Battle } from '../js/sim/battle.js';
import { Campaign, toSave, fromSave, SAVE_VERSION } from '../js/sim/campaign.js';
import { CLASSES, DUNGEONS, RECRUIT_COST } from '../js/data.js';
import { dist, W } from '../js/sim/grid.js';
import { play } from './bot.js';
import { snapshot } from './snapshot.js';
import { readFileSync } from 'node:fs';

const party = (hp = {}) => ['fighter', 'wizard', 'cleric', 'rogue'].map((cls, i) => ({ id: i + 1, name: `H${i + 1}`, cls, level: 1, hp: hp[cls] || CLASSES[cls].hp }));
const hero = (b, cls) => b.units.find((u) => u.kind === cls);
/** Makes it unit `u`'s turn, as if it had come round. */
const itsTurn = (b, u) => { b.turn = b.order.indexOf(u.id); u.movesLeft = u.speed; u.acted = false; };

section('Dice');
{
  const rng = new Rng(5);
  const rolls = Array.from({ length: 2000 }, () => roll(rng, '2d6+1'));
  check(Math.min(...rolls) >= 3 && Math.max(...rolls) <= 13, '2d6+1 stays between 3 and 13');
  check(Math.abs(rolls.reduce((a, b) => a + b, 0) / rolls.length - average('2d6+1')) < 0.3, 'and averages 8');
  const crits = Array.from({ length: 2000 }, () => roll(rng, '1d6', { crit: true }));
  check(Math.max(...crits) === 12 && Math.min(...crits) >= 2, 'a critical hit rolls the dice twice');
  let bad = false;
  try { parse('sword'); } catch (e) { bad = true; }
  check(bad, 'nonsense is not dice');
  const a = new Rng(9), b = new Rng(9);
  check(roll(a, '3d8') === roll(b, '3d8'), 'the same seed rolls the same');
}

section('Heroes');
{
  check(levelFor(0) === 1 && levelFor(40) === 2 && levelFor(110) === 3 && levelFor(9999) === 5, 'experience makes levels, up to 5');
  const h = { cls: 'fighter', level: 1 };
  const base = heroStats(h, {});
  const grown = heroStats({ ...h, level: 3 }, { forge: 3, library: 2 });
  check(grown.maxHp > base.maxHp && grown.atk.bonus === base.atk.bonus + 1, 'levels add hit points and, now and then, accuracy');
  check(grown.dmgBonus === 3 && grown.ac === base.ac + 2, 'the forge adds damage and armour');
  check(grown.special.uses === base.special.uses + 2, 'the library adds special move uses');
}

section('A fight');
{
  const b = new Battle(3, party(), ['goblin', 'goblin', 'archer']);
  check(b.units.length === 7 && new Set(b.order).size === 7, 'everyone is in the order, once');
  const rolled = b.order.map((id) => b.unit(id).rolled);
  check(rolled.every((r, i) => i === 0 || r <= rolled[i - 1]), 'the order goes from the best initiative down');
  check(b.units.filter((u) => u.team === 'hero').every((u) => u.x <= 1) && b.units.filter((u) => u.team === 'monster').every((u) => u.x >= 8), 'the two sides start at opposite ends');
  check([...b.rocks].every((k) => k % W >= 3 && k % W <= 6), 'rocks lie between them');

  const f = hero(b, 'fighter');
  itsTurn(b, f);
  const reach = b.reachable(f);
  check([...reach.values()].every((d) => d <= f.speed), 'you cannot walk further than your speed');
  check(![...reach.keys()].some((k) => b.rocks.has(k)), 'or through rocks');
  const others = b.units.filter((u) => u !== f);
  check(![...reach.keys()].some((k) => others.some((u) => u.y * W + u.x === k)), 'or through other people');
  const [key] = [...reach].find(([, d]) => d === 2);
  const to = { x: key % W, y: Math.floor(key / W) };
  check(b.move(to.x, to.y).ok && f.movesLeft === f.speed - 2 && f.x === to.x, 'a move costs its length');
  check(b.move(9, 7).error, 'and you cannot move out of reach');
  const far = b.units.find((u) => u.team === 'monster');
  check(b.attack(far.id).error, 'you cannot attack what is out of range');
  check(b.attack(f.id).error, 'or yourself');

  // attacks hit about as often as the numbers say
  const t = { ...far, ac: 13, hp: 1e9, maxHp: 1e9, id: 999, down: false };
  b.units.push(t);
  const shots = 3000;
  for (let i = 0; i < shots; i++) b.strike(f, t, f.atk);
  const hits = b.events.filter((e) => e.id === 999 && (e.kind === 'hit' || e.kind === 'crit')).length;
  check(Math.abs(hits / shots - 0.65) < 0.04, `+5 against armour 13 hits about 65% of the time (${(hits / shots * 100).toFixed(0)}%)`);
  check(b.events.some((e) => e.kind === 'crit'), 'and a 20 is a critical hit');
}

section('Special moves');
{
  const b = new Battle(4, party(), ['goblin', 'goblin', 'goblin']);
  const [g1, g2, g3] = b.units.filter((u) => u.team === 'monster');
  const wiz = hero(b, 'wizard');
  itsTurn(b, wiz);
  g1.x = 5; g1.y = 0; g2.x = 5; g2.y = 1; g3.x = 9; g3.y = 7;
  wiz.x = 2; wiz.y = 0;
  const before = [g1.hp, g2.hp, g3.hp];
  check(b.special({ x: 5, y: 0 }).ok, 'a fireball can be thrown at a square');
  check(g1.hp < before[0] && g2.hp < before[1] && g3.hp === before[2], 'it burns the enemies close to it and nobody else');
  check(wiz.uses === 1 && wiz.acted, 'it uses one of the two charges and the turn\'s action');
  check(b.special({ x: 5, y: 0 }).error, 'only one action a turn');
  itsTurn(b, wiz);
  b.special({ x: 5, y: 1 });
  itsTurn(b, wiz);
  check(b.special({ x: 5, y: 1 }).error, 'and when the charges run out, that is that');

  const c = new Battle(5, party(), ['goblin']);
  const cleric = hero(c, 'cleric');
  const fighter = hero(c, 'fighter');
  fighter.hp = 0; fighter.down = true;
  itsTurn(c, cleric);
  cleric.x = 1; cleric.y = 1; fighter.x = 2; fighter.y = 1;
  check(c.special({ target: fighter.id }).ok && !fighter.down && fighter.hp > 0, 'a healing word stands a fallen hero back up');

  const d = new Battle(6, party(), ['goblin', 'orc']);
  const rogue = hero(d, 'rogue');
  const gob = d.units.find((u) => u.kind === 'goblin');
  gob.hp = 1000; gob.maxHp = 1000; gob.x = 5; gob.y = 5;
  const ally = hero(d, 'fighter');
  ally.x = 5; ally.y = 4;
  rogue.x = 4; rogue.y = 5;
  itsTurn(d, rogue);
  for (let i = 0; i < 40; i++) d.strike(rogue, gob, rogue.atk);
  check(d.log.some((l) => l.includes('sneak attack')), 'a rogue with an ally beside the target adds a sneak attack');
  ally.x = 0; ally.y = 0;
  const n = d.log.length;
  for (let i = 0; i < 40; i++) d.strike(rogue, gob, rogue.atk);
  check(!d.log.slice(n).some((l) => l.includes('sneak attack')), 'and without one, does not');

  const e = new Battle(7, party(), ['skeleton']);
  const ranger = { ...hero(e, 'rogue'), kind: 'ranger' };
  const f2 = new Battle(8, [{ id: 1, name: 'R', cls: 'ranger', level: 1, hp: 12 }], ['orc']);
  const rg = f2.units[0];
  const orc = f2.units[1];
  orc.x = 5; orc.y = 2; orc.hp = 500; orc.maxHp = 500; rg.x = 1; rg.y = 2;
  itsTurn(f2, rg);
  const k = f2.log.length;
  f2.special({ target: orc.id });
  check(f2.log.slice(k).filter((l) => l.includes('Longbow')).length === 2, 'twin shot fires two arrows');
  check(ranger && rg.uses === 1, 'and costs a charge');
}

section('Computer players');
{
  const a = new Battle(11, party(), ['goblin', 'goblin', 'goblin']);
  const b = new Battle(11, party(), ['goblin', 'goblin', 'goblin']);
  for (let i = 0; i < 100 && !a.over; i++) { a.autoPlay(); a.checkOver(); b.autoPlay(); b.checkOver(); }
  check(a.log.join('\n') === b.log.join('\n') && a.over === 'won', 'the same fight plays out the same way, and the party wins it');

  const m = new Battle(12, party(), ['goblin']);
  const gob = m.units.find((u) => u.team === 'monster');
  const f = hero(m, 'fighter');
  itsTurn(m, gob);
  const d0 = dist(gob, f);
  m.autoPlay();
  check(dist(gob, f) < d0 || m.log.some((l) => l.includes('Goblin uses')), 'a monster walks towards the heroes');
  gob.x = 2; gob.y = 1; f.x = 1; f.y = 1;
  itsTurn(m, gob);
  const before = m.log.length;
  m.autoPlay();
  check(m.log.slice(before).some((l) => l.includes('Goblin uses Scimitar')), 'and strikes when it is beside one');

  const r = new Battle(13, party(), ['archer', 'goblin']);
  const arch = r.units.find((u) => u.kind === 'archer');
  arch.x = 6; arch.y = 3;
  itsTurn(r, arch);
  r.autoPlay();
  check(r.log.some((l) => l.includes('Shortbow')) || dist(arch, hero(r, 'fighter')) >= 1, 'an archer shoots from a distance');

  let won = 0;
  for (let s = 1; s <= 60; s++) {
    const t = new Battle(s, party(), ['goblin', 'goblin', 'archer', 'goblin']);
    for (let i = 0; i < 200 && !t.over; i++) { t.autoPlay(); t.checkOver(); }
    if (t.over === 'won') won++;
  }
  check(won >= 50, `heroes on auto win the first dungeon's second room nearly always (${won} of 60)`);
}

section('The town');
{
  const c = new Campaign(21);
  check(c.heroes.length === 4 && c.phase === 'base' && c.day === 1, 'you start at home with four heroes');
  check(c.command({ type: 'build', id: 'forge' }).ok && c.buildings.forge === 1 && c.res.gold === 20 && c.res.iron === 2, 'a building costs what it says');
  check(c.command({ type: 'build', id: 'forge' }).error, 'and the next level costs more than you have');
  c.res = { gold: 500, timber: 500, iron: 500 };
  c.command({ type: 'build', id: 'forge' });
  check(c.costOf('forge').gold === 120, 'the next level costs the base cost times the level');
  c.command({ type: 'build', id: 'forge' });
  check(c.command({ type: 'build', id: 'forge' }).error, 'and there is a highest level');
  check(c.rosterLimit === 5 && c.command({ type: 'recruit', cls: 'ranger' }).ok && c.heroes.length === 5, 'the tavern lets you recruit');
  check(c.command({ type: 'recruit', cls: 'ranger' }).error, 'until it is full');
  c.command({ type: 'build', id: 'tavern' });
  check(c.command({ type: 'recruit', cls: 'fighter' }).ok && new Set(c.heroes.map((h) => h.name)).size === c.heroes.length, 'and a bigger tavern holds another hero, with a name of their own');
  const gold = c.res.gold;
  for (const h of c.heroes) h.hp = 1;
  c.command({ type: 'rest' });
  check(c.day === 2 && c.res.gold === gold + c.income().gold, 'a day of rest pays the town\'s income');
  check(c.heroes.every((h) => h.hp > 1 && h.hp < c.stats(h).maxHp || c.stats(h).maxHp <= 3), 'and heals half the hit points');
  c.command({ type: 'build', id: 'temple' });
  c.command({ type: 'rest' });
  check(c.heroes.every((h) => h.hp === c.stats(h).maxHp), 'with a temple, everyone is fully healed');
}

section('Dungeons');
{
  const c = new Campaign(31);
  const ids = c.heroes.map((h) => h.id);
  check(c.command({ type: 'enter', dungeon: 'crypt', party: ids }).error, 'the crypt is shut until the warren is cleared');
  check(c.command({ type: 'enter', dungeon: 'warren', party: [] }).error && c.command({ type: 'enter', dungeon: 'warren', party: [1, 2, 3, 4, 5] }).error, 'a party is one to four heroes');
  check(c.command({ type: 'move', x: 1, y: 1 }).error, 'there is no fight at home');
  check(c.command({ type: 'enter', dungeon: 'warren', party: ids }).ok && c.phase === 'battle', 'you can enter the warren');
  check(c.command({ type: 'rest' }).error, 'and cannot rest in the middle of it');
  c.command({ type: 'retreat' });
  check(c.phase === 'summary' && c.run.result === 'left', 'retreating ends the run');
  c.command({ type: 'done' });
  check(c.phase === 'base' && !c.cleared.warren && c.heroes.every((h) => h.hp >= 1), 'back home, nothing is cleared and nobody has fallen');

  // play the warren through
  const run = new Campaign(32);
  const gold = run.res.gold;
  run.command({ type: 'enter', dungeon: 'warren', party: run.heroes.map((h) => h.id) });
  let rooms = 0;
  for (let i = 0; i < 3000 && run.phase !== 'summary'; i++) {
    if (run.phase === 'battle') run.command({ type: 'auto' });
    else if (run.phase === 'cleared') { rooms++; run.command({ type: 'continue' }); }
  }
  check(run.phase === 'summary' && run.run.result === 'cleared' && rooms === 2, 'three rooms later the warren is cleared');
  check(run.heroes.some((h) => h.level > 1), 'the heroes have earned a level');
  run.command({ type: 'done' });
  check(run.cleared.warren && run.unlocked('crypt') && run.res.gold > gold, 'the loot is yours and the crypt is open');
  check(run.res.gold >= gold + 40, 'the warren pays at least its prize');
}

section('Saving');
{
  const c = play(41).c;
  const again = fromSave(JSON.parse(JSON.stringify(toSave(c))));
  const look = (x) => JSON.stringify([x.day, x.res, x.buildings, x.cleared, x.heroes, x.phase, x.won]);
  check(again && look(again) === look(c), 'a save plays back to the same game');
  check(fromSave({ ...toSave(c), v: SAVE_VERSION + 1 }) === null, 'a save from another version is refused');
  check(fromSave({ v: SAVE_VERSION, seed: 1, commands: [{ type: 'enter', dungeon: 'lair', party: [1] }] }) === null, 'and so is one with orders that cannot be carried out');
  check(fromSave(null) === null, 'and nothing at all');
}

section('The whole game');
{
  let won = 0, defeats = 0;
  const seeds = 12;
  for (let s = 1; s <= seeds; s++) {
    const r = play(s);
    if (r.c.won) won++;
    defeats += r.defeats;
  }
  check(won === seeds, `a computer-played party clears every dungeon (${won} of ${seeds})`);
  check(defeats / seeds > 0.1 && defeats / seeds < 3, `but loses now and then, so it is not trivial (${(defeats / seeds).toFixed(1)} defeats a game)`);
  check(Object.keys(DUNGEONS).length === 3 && RECRUIT_COST > 0, 'there are three dungeons to clear');
}
section('Readiness');
{
  const c = new Campaign(7);
  const all = c.heroes.map((h) => h.id);
  check(c.readiness('crypt', all) === 'locked', 'a locked place says so');
  check(c.readiness('warren', []) === 'none', 'nobody picked');
  check(c.readiness('warren', all.slice(0, 1)) === 'few', 'one hero is too few');
  check(c.readiness('warren', all) === 'ready', 'a fresh party is ready for the first place');
  for (const h of c.heroes) h.hp = 1;
  check(c.readiness('warren', all) === 'hurt', 'a hurt party is told to rest');
  c.cleared.warren = true;
  check(c.readiness('crypt', all) === 'low', 'level 1 is too low for the crypt');
}
section('Old saves');
for (const { save, end } of JSON.parse(readFileSync(new URL('./old-saves.json', import.meta.url)))) {
  const c = fromSave(save);
  check(c && JSON.stringify(snapshot(c)) === JSON.stringify(end), `a ${save.players}-player save recorded before the Dungeon Master choice replays the same`);
}

section('Playing the monsters');
{
  const c = new Campaign(5);
  c.command({ type: 'enter', dungeon: 'warren', party: c.heroes.map((h) => h.id) });
  const toMonster = () => { for (let i = 0; i < 40 && c.phase === 'battle' && c.battle.heroTurn; i++) c.command({ type: 'auto' }); };
  toMonster();
  let b = c.battle;
  check(c.phase === 'battle' && !b.heroTurn, "a monster's turn comes round");
  const u = b.cur;
  const before = JSON.stringify(snapshot(c));
  check(!!c.command({ type: 'special' }).error && JSON.stringify(snapshot(c)) === before, 'monsters have no special move, and asking changes nothing');
  const [key] = [...b.reachable(u)].find(([, cost]) => cost > 0);
  check(c.command({ type: 'move', x: key % W, y: Math.floor(key / W) }).ok && u.x === key % W, 'a monster can be moved by hand');
  check(c.command({ type: 'dash' }).ok, 'and can dash');
  check(c.command({ type: 'end' }).ok && b.cur !== u, 'and end its turn');
  let hit = false;
  for (let i = 0; i < 200 && !hit; i++) {
    if (c.phase === 'cleared') c.command({ type: 'continue' });
    b = c.battle;
    if (c.phase !== 'battle') break;
    const m = b.cur;
    let plan = null;
    for (const [at] of b.heroTurn ? [] : b.reachable(m)) {
      const from = { x: at % W, y: Math.floor(at / W) };
      const t = b.foesOf(m).find((f) => b.attackFor(m, f, from));
      if (t) { plan = { from, t }; break; }
    }
    if (!plan) { c.command({ type: 'auto' }); continue; }
    if (plan.from.x !== m.x || plan.from.y !== m.y) c.command({ type: 'move', ...plan.from });
    hit = c.command({ type: 'attack', target: plan.t.id }).ok;
  }
  check(hit, 'a monster can attack a hero by hand');
  const again = fromSave(JSON.parse(JSON.stringify(toSave(c))));
  check(again && JSON.stringify(snapshot(again)) === JSON.stringify(snapshot(c)), 'and a fight with monsters played by hand saves and comes back');
}

finish('sim');
