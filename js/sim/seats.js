// Shared play: who plays which hero, and what each player may do. A seat is
// { type: 'leader' | 'human' | 'computer', name }. The leader is always the first seat.
// One seat may be marked `dm`: that person is the Dungeon Master, plays the monsters and has no
// hero. With no seat marked, the computer is the Dungeon Master.
export const MAX_SEATS = 5;
const TURN_COMMANDS = ['move', 'attack', 'special', 'dash', 'end', 'auto'];

/**
 * The seats for a new game: you, then the friends who will join, then the computers.
 * `dm` is who plays the monsters: 'computer', 'me' or 'friend' (the first to join).
 */
export function makeSeats(humans, computers, name = '', dm = 'computer') {
  const seats = [{ type: 'leader', name: name || 'Leader' }];
  for (let i = 0; i < humans; i++) seats.push({ type: 'human', name: '' });
  for (let i = 0; i < computers; i++) seats.push({ type: 'computer', name: `Computer ${i + 1}` });
  if (seats.length > MAX_SEATS) throw new Error(`At most ${MAX_SEATS} players.`);
  if (dm === 'me') seats[0].dm = true;
  if (dm === 'friend') {
    if (humans < 1) throw new Error('A friend has to join to be the Dungeon Master.');
    seats[1].dm = true;
  }
  return seats;
}

/** The seats that play heroes. */
export const heroSeats = (seats) => seats.flatMap((s, i) => (s.dm ? [] : [i]));

/** The party going into a dungeon is dealt out round the table. */
export function seatOf(camp, heroId, seats) {
  const at = camp.run ? camp.run.party.indexOf(heroId) : -1;
  const players = heroSeats(seats);
  return players[(at >= 0 ? at : camp.heroes.findIndex((h) => h.id === heroId)) % players.length];
}

/** The seat whose turn it is, or -1 if there is no fight or the computer is playing the monsters. */
export function turnSeat(camp, seats) {
  const b = camp.phase === 'battle' ? camp.battle : null;
  if (!b || b.over) return -1;
  return b.heroTurn ? seatOf(camp, b.cur.heroId, seats) : seats.findIndex((s) => s.dm);
}

/** May the player in `seat` give this command? The leader runs the town and the trips. */
export function mayCommand(camp, seats, seat, cmd) {
  if (TURN_COMMANDS.includes(cmd.type) && camp.phase === 'battle') return turnSeat(camp, seats) === seat;
  // with the leader running the monsters, anyone playing a hero may call a retreat too
  const s = seats[seat];
  if (cmd.type === 'retreat' && seats[0].dm && s && s.type !== 'computer' && !s.dm) return true;
  return seat === 0;
}
