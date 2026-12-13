// Checks the definitions in js/data.js hang together. Run with:  node tests/data.test.js
import { check, finish, section } from './report.js';
import { CLASSES, MONSTERS, BUILDINGS, DUNGEONS, LEVEL_XP, START_BUILDINGS, START_PARTY, PARTY_SIZE } from '../js/data.js';
import { parse } from '../js/sim/dice.js';

const dice = (expr) => { try { parse(expr); return true; } catch (e) { return false; } };
const KINDS = ['selfheal', 'heal', 'area', 'attack', 'multi'];

section('Classes');
for (const [id, c] of Object.entries(CLASSES)) {
  check(c.hp > 0 && c.ac >= 10 && c.speed >= 3 && c.letter && c.color && c.name, `${id} has its basics`);
  check(dice(c.attack.dice) && c.attack.range >= 1 && Number.isInteger(c.attack.bonus), `${id} has an attack that rolls`);
  check(KINDS.includes(c.special.kind) && c.special.uses >= 1 && dice(c.special.dice || '1d1+0') && c.special.name && c.special.info, `${id} has a special move`);
  if (c.special.kind === 'area') check(c.special.radius >= 1 && c.special.range >= 1 && c.special.dc >= 5, `${id}'s area move has a radius, range and save`);
  if (c.attack.sneak) check(dice(c.attack.sneak), `${id}'s sneak attack rolls`);
}
check(START_PARTY.every((id) => CLASSES[id]) && START_PARTY.length <= PARTY_SIZE, 'the starting party is real and fits in a party');

section('Monsters');
for (const [id, m] of Object.entries(MONSTERS)) {
  check(m.hp > 0 && m.ac > 5 && m.speed >= 3 && m.xp > 0 && m.letter && m.name, `${id} has its basics`);
  check(dice(m.attack.dice) && m.attack.range >= 1, `${id} attacks`);
  if (m.ranged) check(dice(m.ranged.dice) && m.ranged.range > 1, `${id}'s ranged attack rolls`);
}

section('Town');
for (const [id, b] of Object.entries(BUILDINGS)) {
  check(b.max >= 1 && b.name && b.info && Object.keys(b.cost).every((r) => ['gold', 'timber', 'iron'].includes(r)), `${id} is well formed`);
  check(id in START_BUILDINGS, `${id} starts at some level`);
}

section('Dungeons');
for (const [id, d] of Object.entries(DUNGEONS)) {
  check(d.rooms.length >= 1 && d.rooms.every((r) => r.length >= 1 && r.length <= 8 && r.every((k) => MONSTERS[k])), `${id} has rooms of real monsters`);
  check(!d.needs || DUNGEONS[d.needs], `${id} opens after a dungeon that exists`);
  check(Object.keys(d.loot).every((r) => ['gold', 'timber', 'iron'].includes(r)), `${id} pays in real resources`);
}
check(LEVEL_XP.every((n, i) => i === 0 || n > LEVEL_XP[i - 1]), 'levels need more and more experience');
finish('data');
