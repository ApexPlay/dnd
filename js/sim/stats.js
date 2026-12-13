// What a hero is worth: their class, their level and what the town has built.
import { CLASSES, LEVEL_XP, MAX_LEVEL } from '../data.js';

export const HP_PER_LEVEL = 5;

export function levelFor(xp) {
  let level = 1;
  while (level < MAX_LEVEL && xp >= LEVEL_XP[level]) level++;
  return level;
}

/** `buildings` is the town's levels, for example { forge: 2, library: 1 }. */
export function heroStats(hero, buildings = {}) {
  const cls = CLASSES[hero.cls];
  const forge = buildings.forge || 0;
  const library = buildings.library || 0;
  return {
    maxHp: cls.hp + HP_PER_LEVEL * (hero.level - 1),
    ac: cls.ac + (forge >= 2 ? 1 : 0) + (forge >= 3 ? 1 : 0),
    speed: cls.speed,
    init: cls.init,
    atk: { ...cls.attack, bonus: cls.attack.bonus + Math.floor((hero.level - 1) / 2) },
    dmgBonus: forge,
    special: { ...cls.special, uses: cls.special.uses + library },
  };
}
