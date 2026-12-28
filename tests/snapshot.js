// The parts of a game that must come out the same when an old save is played back.
export function snapshot(c) {
  const b = c.battle;
  return JSON.parse(JSON.stringify({
    day: c.day, res: c.res, buildings: c.buildings, cleared: c.cleared, heroes: c.heroes, phase: c.phase,
    rng: c.rng.s,
    battle: b && { rng: b.rng.s, round: b.round, turn: b.turn, units: b.units.map((u) => [u.id, u.x, u.y, u.hp, u.down]) },
  }));
}
