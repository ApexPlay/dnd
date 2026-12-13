// A player that plays the whole game on its own, for the tests: builds up the town, rests when hurt and
// clears the dungeons in order. It shows the game can be finished and how hard it is.
import { Campaign } from '../js/sim/campaign.js';
import { DUNGEONS } from '../js/data.js';

export function play(seed) {
  const c = new Campaign(seed);
  const out = { defeats: 0, c };
  for (let guard = 0; guard < 600 && !(c.won && c.phase === 'base'); guard++) {
    if (c.phase === 'base') {
      for (const id of ['forge', 'temple', 'library', 'forge', 'sawmill', 'mine', 'tavern']) {
        if (c.buildings[id] < 3 && c.canAfford(c.costOf(id)) && c.res.gold > 70 && c.command({ type: 'build', id }).ok) break;
      }
      if (c.heroes.length < c.rosterLimit && c.res.gold > 140) c.command({ type: 'recruit', cls: 'ranger' });
      if (c.heroes.some((h) => h.hp < c.stats(h).maxHp * 0.7)) { c.command({ type: 'rest' }); continue; }
      const target = Object.keys(DUNGEONS).find((d) => !c.cleared[d]) || 'warren';
      const party = [...c.heroes].sort((a, b) => b.level - a.level).slice(0, 4).map((h) => h.id);
      c.command({ type: 'enter', dungeon: target, party });
    } else if (c.phase === 'battle') {
      for (let n = 0; c.phase === 'battle' && n < 800; n++) c.command({ type: 'auto' });
    } else if (c.phase === 'cleared') {
      const weak = c.heroes.filter((h) => c.run.party.includes(h.id)).some((h) => h.hp < c.stats(h).maxHp * 0.35);
      c.command({ type: weak ? 'leave' : 'continue' });
    } else if (c.phase === 'summary') {
      if (c.run.result === 'defeated') out.defeats++;
      c.command({ type: 'done' });
    }
  }
  return out;
}
