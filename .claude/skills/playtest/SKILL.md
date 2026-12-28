---
name: playtest
description: Play Dungeon Hearth in a real browser - screenshots at desktop, iPad and phone sizes, and a two-device shared game joined by code. Use to check any change you can see on screen or that touches shared play.
---

# Playtest in a browser

Needs Chrome and `playwright-core`, installed **outside** the repo once:

    npm install --prefix ../dnd-tools playwright-core

Then, from the repo root (run it in the background):

    node .claude/skills/playtest/play.mjs <folder-for-screenshots> [solo|coop|dm|all]

It serves the game itself on port 8123 and stops that server when done. `solo` takes screenshots of the map,
each tab and a battle at three sizes. `coop` opens a leader and a friend, checks that Start waits for the
friend, plays two of the friend's turns and checks both devices are in the same state. `coop` goes through the
public relay, so it needs internet. `dm` plays the Dungeon Master's side: both sides on one device, then a
friend as Dungeon Master (internet again). It exits 1 on a page error or if the two devices disagree.

**Look at the screenshots** before calling a visual change done: the script cannot tell whether something
looks wrong. Set `CHROME` to the browser's path if it is not in the usual place.
