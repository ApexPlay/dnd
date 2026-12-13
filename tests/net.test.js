// Shared play: seats, and a leader and friends talking through a pretend relay.
// Run with:  node tests/net.test.js
import { check, finish, section } from './report.js';
import { lead, join, readCode, newCode, TIMES } from '../js/net/room.js';
import { makeSeats, mayCommand, turnSeat } from '../js/sim/seats.js';
import { Campaign, toSave, fromSave } from '../js/sim/campaign.js';

// a relay in memory: every subscriber to a topic gets what is published to it
const relays = new Map();
function connect(url, topic, { onReady, onMessage }) {
  const at = `${url} ${topic}`;
  if (!relays.has(at)) relays.set(at, new Set());
  relays.get(at).add(onMessage);
  setTimeout(onReady, 1);
  return {
    publish(to, message) { for (const hear of relays.get(`${url} ${to}`) || []) setTimeout(() => hear(message), 1); },
    close() { relays.get(at).delete(onMessage); },
  };
}
const until = async (ok) => { for (let i = 0; i < 400 && !ok(); i++) await new Promise((r) => setTimeout(r, 10)); return ok(); };

section('Seats');
{
  const seats = makeSeats(2, 2, 'Ann');
  check(seats.length === 5 && seats[0].type === 'leader' && seats[1].type === 'human' && seats[4].type === 'computer', 'leader, friends, then computers');
  let threw = false;
  try { makeSeats(3, 2); } catch (e) { threw = true; }
  check(threw, 'never more than five');
  const camp = new Campaign(3, 5);
  check(camp.heroes.length === 5 && camp.partySize === 5, 'five players get five heroes');
  check(new Campaign(3).heroes.length === 4, 'a solo game still starts with four');
  check(camp.command({ type: 'enter', dungeon: 'warren', party: camp.heroes.map((h) => h.id) }).ok, 'and all five can go in');
  for (let i = 0; i < 40 && camp.phase === 'battle' && !camp.battle.heroTurn; i++) camp.command({ type: 'auto' });
  const seat = turnSeat(camp, seats);
  check(seat >= 0 && mayCommand(camp, seats, seat, { type: 'end' }), 'the player whose hero is up may act');
  check(!mayCommand(camp, seats, (seat + 1) % 5, { type: 'end' }), 'and nobody else');
  check(!mayCommand(camp, seats, 1, { type: 'retreat' }) && mayCommand(camp, seats, 0, { type: 'retreat' }), 'only the leader retreats');
  const again = fromSave(JSON.parse(JSON.stringify(toSave(camp))));
  check(again && again.heroes.length === 5 && again.commands.length === camp.commands.length, 'a shared game saves and comes back');
}

section('Codes');
check(readCode(newCode()).length === 8, 'a code is 8 characters');
check(readCode('abcd-efgh') === 'ABCDEFGH' && readCode('hello') === '', 'typed codes are tidied, nonsense refused');

section('Meeting');
{
  TIMES.beat = 50;
  const seats = makeSeats(2, 0, 'Ann');
  const game = { started: false, save: null };
  const got = [];
  let changes = 0;
  const leader = await lead({ version: 1, seats, connect, state: () => game, onSeats: () => changes++, onCommand: (seat, c) => got.push([seat, c.type]), onFail() {} });
  const friend = async (name, player) => {
    const me = { seen: [], closed: '' };
    me.link = await join({
      version: 1, code: leader.code, name, player, connect,
      onState: (s) => { me.seat = s.seat; me.state = s; }, onSeats: (s) => { me.state = s; },
      onCommand: (n, c) => { if (c) me.seen.push(n); return true; }, onClose: (why) => { me.closed = why; },
    });
    return me;
  };
  const bob = await friend('Bob', 'BOB');
  check(await until(() => bob.seat === 1), 'the first friend takes the first seat');
  check(!seats.every((s) => s.type !== 'human' || s.here), 'one friend is still missing');
  const cat = await friend('Cat', 'CAT');
  check(await until(() => cat.seat === 2 && seats.every((s) => s.type !== 'human' || s.here)), 'now everyone is here');
  const dan = await friend('Dan', 'DAN');
  check(await until(() => dan.closed === 'full'), 'a full table turns others away');
  game.started = true;
  game.save = { commands: [] };
  leader.refresh();
  check(await until(() => bob.state.started), 'friends hear the game start');
  bob.link.send({ type: 'end' });
  check(await until(() => got.length === 1 && got[0][0] === 1), "a friend's move reaches the leader, from their seat");
  leader.pass(0, { type: 'end' });
  check(await until(() => bob.seen.length === 1 && cat.seen.length === 1), 'and is passed to everyone');
  cat.link.close();
  check(await until(() => !seats[2].here), 'leaving empties the seat');
  const back = await friend('Cat', 'CAT');
  check(await until(() => back.seat === 2 && back.state.started), 'and they can come back to it mid-game');
  leader.close();
  check(await until(() => bob.closed === 'ended' && back.closed === 'ended'), 'when the leader closes, friends are told');
  check(changes >= 3, 'the leader hears of comings and goings');
}
finish('net');
process.exit(0);
