---
name: add-content
description: Checklist of every place to change when adding or rebalancing a class, special move, monster, dungeon or town building in Dungeon Hearth.
---

# Adding to the game

Definitions live in `js/data.js`. Other places must agree with them:

| Adding | Also change |
| --- | --- |
| Class | `figure()` in `js/view/draw.js`, an icon in `js/ui/icons.js`, `START_PARTY` only if it should start |
| Special move kind | `special()` in `js/sim/battle.js`, `options()` in `js/sim/ai.js` (or computer players never use it), `specialText()` in `js/ui/panel.js`, `KINDS` in `tests/data.test.js`, `marks()` and the tap handler in `js/main.js` |
| Monster | `MONSTER_COLORS` and `figure()` in `js/view/draw.js` |
| Dungeon | `SITES` and a drawing in `drawBase()`, `siteAt` needs nothing; the win message assumes every dungeon must be cleared |
| Building | `START_BUILDINGS`, its effect in `js/sim/stats.js` or `campaign.js`, and the town drawing if it should show |

## Limits

- A room holds at most 8 monsters (`MONSTER_CELLS`), a party at most 6 (`HERO_CELLS`).
- Player-facing numbers in `specialText()` and `heroDetails()` must match what `js/sim/` actually does,
  including the forge's damage bonus.
- `js/sim/` must stay seeded and browser-free: `tests/rules.test.js` checks it.

## Saved games

A save is the seed and the commands, replayed. **Changing numbers, dice order or data that already exists
can make old saves fail to open or play out differently**, and shared games need both devices on the same
version. When that happens, raise `SAVE_VERSION` in `js/sim/campaign.js` and tell the user that saved
campaigns will be lost, before shipping.

Then run `npm test`, the `playtest` skill, and `ship`.
