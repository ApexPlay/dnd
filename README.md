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
- **Dungeon Master:** the computer runs the monsters, unless you choose a person on the start screen.
- Your progress saves itself on this device.

## Playing together

On the start screen choose how many friends and how many computer players join you (up to 5 players in all),
and who is the Dungeon Master, who plays the monsters: the computer, you, or the first friend to join. If that
friend drops out, the computer plays the monsters until they are back. With no friends and yourself as Dungeon
Master, you play both sides on one device. You lead (the town, resting, and which dungeon), and each player controls
their own heroes in fights. Friends type the 8 character code, or open your invite link. The game starts only
when every friend has joined. If someone drops out, the computer plays their heroes until they rejoin with the
same code. Keep the leader's page open: it holds the game, and can be resumed from the start screen.

The devices talk through a free public relay (the MQTT brokers of EMQX or HiveMQ), encrypted with a key made
from the code. It promises nothing, so a game depends on one of them being up.

## Running it

    npm start      # serves the game at http://localhost:8000
    npm test       # data, rules and a full computer-played campaign

## Project layout

- `js/data.js`: classes, monsters, town buildings and dungeons.
- `js/sim/`: the rules, with no browser in it, so the game replays the same way from a seed.
  `dice.js`, `stats.js`, `grid.js`, `battle.js` (one fight), `ai.js` (computer turns), `campaign.js` (town, days,
  dungeons, saves), `rng.js`.
- `js/net/`: shared play. `room.js` (the leader and friends), `mqtt.js` (the relay).
- `js/view/draw.js`: the island and the battle floor, drawn in code.
- `js/ui/panel.js`: the buttons and text around the picture. `js/main.js` ties it together.
- `tests/`: `data`, `rules` and `sim` tests, and `bot.js`, a player that plays a whole campaign.

## Publishing

GitHub Pages serves this repo straight from `main`. Push and it goes live in a minute or two.

## Ideas for next steps

- Head to head play.
- More classes, spells and items; random events on the map; harder dungeons after the first win.
