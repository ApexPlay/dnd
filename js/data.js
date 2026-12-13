// Everything the game is made of: classes, monsters, town buildings and dungeons.
// Dice are written as '2d6+3'. Ranges and speeds are in squares; a square counts the
// same in every direction, diagonals included.

export const CLASSES = {
  fighter: {
    name: 'Fighter', letter: 'F', color: '#c0584b', hp: 16, ac: 16, speed: 4, init: 1,
    attack: { name: 'Longsword', bonus: 5, dice: '1d8+3', range: 1 },
    special: { id: 'secondwind', name: 'Second Wind', kind: 'selfheal', uses: 1, dice: '1d10+3', info: 'Heal yourself' },
  },
  wizard: {
    name: 'Wizard', letter: 'W', color: '#6b6bd1', hp: 9, ac: 12, speed: 4, init: 2,
    attack: { name: 'Firebolt', bonus: 5, dice: '1d8+1', range: 5 },
    special: { id: 'fireball', name: 'Fireball', kind: 'area', uses: 2, dice: '3d6', radius: 1, range: 5, dc: 12, info: 'Burns every enemy in a small area. A save halves it' },
  },
  cleric: {
    name: 'Cleric', letter: 'C', color: '#e0c25a', hp: 12, ac: 15, speed: 4, init: 0,
    attack: { name: 'Mace', bonus: 4, dice: '1d6+2', range: 1 },
    special: { id: 'heal', name: 'Healing Word', kind: 'heal', uses: 3, dice: '2d6+3', range: 4, info: 'Heal an ally, and stand up a fallen one' },
  },
  rogue: {
    name: 'Rogue', letter: 'R', color: '#4a8f6a', hp: 10, ac: 14, speed: 5, init: 3,
    attack: { name: 'Dagger', bonus: 5, dice: '1d4+3', range: 1, sneak: '2d6' },
    special: { id: 'assassinate', name: 'Assassinate', kind: 'attack', uses: 2, dice: '2d4+3', bonus: 5, range: 1, advantage: true, info: 'A strike rolled twice, keeping the better roll' },
  },
  ranger: {
    name: 'Ranger', letter: 'N', color: '#7bb04f', hp: 12, ac: 14, speed: 4, init: 2,
    attack: { name: 'Longbow', bonus: 5, dice: '1d8+3', range: 6 },
    special: { id: 'twinshot', name: 'Twin Shot', kind: 'multi', uses: 2, shots: 2, range: 6, info: 'Two arrows at the same target' },
  },
};

export const MONSTERS = {
  goblin: { name: 'Goblin', letter: 'g', hp: 7, ac: 13, speed: 4, init: 2, xp: 10, attack: { name: 'Scimitar', bonus: 4, dice: '1d6+1', range: 1 } },
  archer: { name: 'Goblin Archer', letter: 'a', hp: 7, ac: 12, speed: 4, init: 2, xp: 12, keepDistance: true, attack: { name: 'Shortbow', bonus: 4, dice: '1d6+1', range: 5 } },
  wolf: { name: 'Wolf', letter: 'w', hp: 11, ac: 12, speed: 6, init: 2, xp: 12, attack: { name: 'Bite', bonus: 4, dice: '2d4+2', range: 1 } },
  skeleton: { name: 'Skeleton', letter: 's', hp: 13, ac: 13, speed: 4, init: 0, xp: 15, attack: { name: 'Rusty Blade', bonus: 4, dice: '1d6+2', range: 1 } },
  orc: { name: 'Orc', letter: 'o', hp: 15, ac: 13, speed: 4, init: 1, xp: 25, attack: { name: 'Greataxe', bonus: 5, dice: '1d12+3', range: 1 } },
  darkmage: { name: 'Dark Mage', letter: 'm', hp: 14, ac: 11, speed: 4, init: 2, xp: 30, keepDistance: true, attack: { name: 'Shadow Bolt', bonus: 5, dice: '1d10+2', range: 5 } },
  ogre: { name: 'Ogre', letter: 'O', hp: 34, ac: 11, speed: 4, init: 0, xp: 60, boss: true, attack: { name: 'Club', bonus: 6, dice: '2d8+4', range: 1 } },
  whelp: {
    name: 'Dragon Whelp', letter: 'D', hp: 42, ac: 15, speed: 5, init: 1, xp: 100, boss: true,
    attack: { name: 'Bite', bonus: 6, dice: '2d6+3', range: 1 },
    ranged: { name: 'Fire Breath', bonus: 6, dice: '2d6', range: 4 },
  },
};

export const BUILDINGS = {
  tavern: { name: 'Tavern', max: 3, cost: { gold: 30, timber: 10 }, info: '+5 gold a day. Each level makes room for one more hero.' },
  forge: { name: 'Forge', max: 3, cost: { gold: 40, iron: 8 }, info: '+1 damage per level for every hero, and +1 armour at levels 2 and 3.' },
  temple: { name: 'Temple', max: 1, cost: { gold: 40, timber: 10 }, info: 'Resting fully heals the party.' },
  library: { name: 'Library', max: 3, cost: { gold: 35, timber: 8 }, info: '+1 use of every special move per level, and 10% more experience.' },
  sawmill: { name: 'Sawmill', max: 3, cost: { gold: 20 }, info: '+2 timber a day per level.' },
  mine: { name: 'Mine', max: 3, cost: { gold: 25, timber: 10 }, info: '+2 iron a day per level.' },
};
export const START_BUILDINGS = { tavern: 1, forge: 0, temple: 0, library: 0, sawmill: 0, mine: 0 };

export const DUNGEONS = {
  warren: {
    name: 'Goblin Warren', needs: null, level: 1,
    rooms: [['goblin', 'goblin', 'goblin'], ['goblin', 'goblin', 'archer', 'goblin'], ['archer', 'goblin', 'goblin', 'orc']],
    loot: { gold: 40, timber: 6 },
  },
  crypt: {
    name: 'Crypt of Bones', needs: 'warren', level: 3,
    rooms: [['skeleton', 'skeleton', 'skeleton', 'skeleton'], ['skeleton', 'skeleton', 'skeleton', 'darkmage'], ['skeleton', 'darkmage', 'skeleton', 'ogre', 'darkmage']],
    loot: { gold: 90, timber: 4, iron: 8 },
  },
  lair: {
    name: "Dragon's Lair", needs: 'crypt', level: 5,
    rooms: [['wolf', 'wolf', 'orc', 'orc', 'orc'], ['orc', 'orc', 'darkmage', 'darkmage', 'wolf'], ['whelp', 'orc', 'orc', 'darkmage']],
    loot: { gold: 180, iron: 14 },
  },
};

export const START_PARTY = ['fighter', 'wizard', 'cleric', 'rogue'];
export const NAMES = ['Aldric', 'Brenna', 'Corin', 'Dara', 'Eamon', 'Fiora', 'Garrick', 'Hilda', 'Ivor', 'Jessa', 'Kael', 'Lyra', 'Marek', 'Nessa', 'Orin', 'Petra'];
export const LEVEL_XP = [0, 30, 90, 190, 340]; // experience needed for levels 1 to 5
export const MAX_LEVEL = LEVEL_XP.length;
export const RECRUIT_COST = 40;
export const PARTY_SIZE = 4;
