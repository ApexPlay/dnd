// Dice. Every roll draws from the game's seeded random numbers, so a game replays the same way.
const DICE = /^(\d+)d(\d+)([+-]\d+)?$/;

export function parse(expr) {
  const m = DICE.exec(expr);
  if (!m) throw new Error(`not dice: ${expr}`);
  return { n: Number(m[1]), sides: Number(m[2]), add: m[3] ? Number(m[3]) : 0 };
}

/** One roll of a d20. */
export const d20 = (rng) => rng.int(1, 20);

/** Rolls the dice. A critical hit rolls the dice twice over; the flat bonus counts once. */
export function roll(rng, expr, { crit = false } = {}) {
  const { n, sides, add } = parse(expr);
  let total = add;
  for (let i = 0; i < (crit ? n * 2 : n); i++) total += rng.int(1, sides);
  return Math.max(1, total);
}

/** The usual result of the dice, for the computer players to weigh their choices. */
export function average(expr) {
  const { n, sides, add } = parse(expr);
  return n * (sides + 1) / 2 + add;
}
