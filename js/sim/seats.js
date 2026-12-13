// Shared play: who plays which hero, and what each player may do. A seat is
// { type: 'leader' | 'human' | 'computer', name }. The leader is always the first seat.
export const MAX_SEATS = 5;
const TURN_COMMANDS = ['move', 'attack', 'special', 'dash', 'end', 'auto'];

/** The seats for a new game: you, then the friends who will join, then the computers. */
export function makeSeats(humans, computers, name = '') {
  const seats = [{ type: 'leader', name: name || 'Leader' }];
  for (let i = 0; i < humans; i++) seats.push({ type: 'human', name: '' });
  for (let i = 0; i < computers; i++) seats.push({ type: 'computer', name: `Computer ${i + 1}` });
  if (seats.length > MAX_SEATS) throw new Error(`At most ${MAX_SEATS} players.`);
  return seats;
}

/** The party going into a dungeon is dealt out round the table. */
export function seatOf(camp, heroId, seats) {
  const at = camp.run ? camp.run.party.indexOf(heroId) : -1;
  return (at >= 0 ? at : camp.heroes.findIndex((h) => h.id === heroId)) % seats.length;
}

/** The seat whose hero is up, or -1 if it is no hero's turn. */
export function turnSeat(camp, seats) {
  const b = camp.phase === 'battle' ? camp.battle : null;
  return b && b.heroTurn ? seatOf(camp, b.cur.heroId, seats) : -1;
}

/** May the player in `seat` give this command? The leader runs the town and the trips. */
export function mayCommand(camp, seats, seat, cmd) {
  if (TURN_COMMANDS.includes(cmd.type) && camp.phase === 'battle') return turnSeat(camp, seats) === seat;
  return seat === 0;
}
