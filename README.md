# Dungeon Hearth

A turn-based party adventure with a town to build, played in any web browser (made for the iPad
and phone, nothing to install). Lead a party of heroes into three dungeons, fight turn by turn with
d20 rolls, and spend the loot on a town that makes your heroes stronger.

**Play:** https://apexplay.github.io/dnd/

## How to play

- **Heroes:** a fighter, wizard, cleric and rogue to start; a ranger can join at the tavern. Pick up to 4 for each trip.
- **Fights:** everyone rolls initiative, then acts in order. On your turn, move (tap a blue square), then take one
  action: attack (tap an enemy), a special move, or dash. Attacks roll a d20 plus a bonus against the target's
  armour; a 20 is a critical hit. Press **Auto** to let the computer play your heroes.
- **Town:** each day it earns gold, timber and iron. Build a forge (damage and armour), temple (full healing on
  rest), library (more special moves and experience), sawmill, mine, and a bigger tavern (more heroes).
- **Dungeons:** the Goblin Warren, then the Crypt of Bones, then the Dragon's Lair. Clear all three to win.
- Your progress saves itself on this device.

## Running it

    npm start      # serves the game at http://localhost:8000
    npm test       # data, rules and a full computer-played campaign

## Project layout

- `js/data.js`: classes, monsters, town buildings and dungeons.
- `js/sim/`: the rules, with no browser in it, so the game replays the same way from a seed.
  `dice.js`, `stats.js`, `grid.js`, `battle.js` (one fight), `ai.js` (computer turns), `campaign.js` (town, days,
  dungeons, saves), `rng.js`.
- `js/view/draw.js`: the island and the battle floor, drawn in code.
- `js/ui/panel.js`: the buttons and text around the picture. `js/main.js` ties it together.
- `tests/`: `data`, `rules` and `sim` tests, and `bot.js`, a player that plays a whole campaign.

## Publishing

GitHub Pages serves this repo straight from `main`. Push and it goes live in a minute or two.

## Ideas for next steps

- Shared play for up to 5 players over the same relay Settlement Explorer uses, co-op or head to head,
  with computer players in any empty seat.
- More classes, spells and items; random events on the map; harder dungeons after the first win.
