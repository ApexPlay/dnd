// Plays the game in headless Chrome. See SKILL.md next to this file.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const [out, what = 'all'] = process.argv.slice(2);
if (!out) { console.error('usage: node play.mjs <screenshot folder> [solo|coop|dm|all]'); process.exit(2); }
mkdirSync(out, { recursive: true });

const require = createRequire(resolve(process.env.TOOLS || '../dnd-tools', 'package.json'));
const { chromium } = require('playwright-core');
const chrome = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].find((p) => p && existsSync(p));

const PORT = 8123;
const URL = `http://127.0.0.1:${PORT}/`;
const server = spawn(process.execPath, ['tools/serve.js'], { env: { ...process.env, PORT }, stdio: 'ignore' });
const errors = [];
const problems = [];
let browser;

async function open(width, height, hasTouch = false) {
  const context = await browser.newContext({ viewport: { width, height }, hasTouch });
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('dialog', (d) => d.accept());
  await page.goto(URL);
  return page;
}
const shot = (page, name) => page.screenshot({ path: `${out}/${name}.png` });
const tab = (page, name) => page.click(`[data-act=tab][data-tab=${name}]`);

async function solo() {
  for (const [name, width, height, touch] of [['desk', 1400, 850, false], ['ipad', 820, 1180, true], ['phone', 390, 844, true]]) {
    const p = await open(width, height, touch);
    await shot(p, `${name}-start`);
    await p.click('#new');
    for (const t of ['party', 'town', 'quests']) { await tab(p, t); await p.waitForTimeout(300); await shot(p, `${name}-${t}`); }
    await p.click('[data-act=enter][data-dungeon=warren]');
    await p.waitForFunction(() => window.dnd.camp.battle?.heroTurn, null, { timeout: 30000 });
    await p.waitForTimeout(1500);
    await shot(p, `${name}-battle`);
    await p.context().close();
  }
}

async function coop() {
  const leader = await open(1400, 850);
  await leader.fill('#name', 'Ann');
  await leader.selectOption('#humans', '1');
  await leader.selectOption('#computers', '1');
  await leader.click('#new');
  await leader.waitForSelector('#lobby:not([hidden])', { timeout: 20000 });
  if (!(await leader.isDisabled('#start'))) problems.push('Start was enabled before the friend joined');
  await shot(leader, 'coop-lobby');
  const friend = await open(390, 844, true);
  await friend.fill('#name', 'Bob');
  await friend.fill('#code', await leader.evaluate(() => window.dnd.session.code));
  await friend.click('#join');
  await leader.waitForSelector('#start:not([disabled])', { timeout: 30000 });
  await leader.click('#start');
  await friend.waitForSelector('#menu', { state: 'hidden', timeout: 30000 });
  await tab(leader, 'quests');
  await leader.click('[data-act=enter][data-dungeon=warren]');
  let turns = 0;
  for (let i = 0; i < 200 && turns < 2; i++) {
    if ((await leader.evaluate(() => window.dnd.camp.phase)) !== 'battle') break;
    if (await friend.locator('[data-act=end]').count()) {
      if (!turns) await shot(friend, 'coop-friend');
      await friend.click('[data-act=end]');
      turns++;
    } else if (await leader.locator('[data-act=end]').count()) await leader.click('[data-act=end]').catch(() => {});
    await leader.waitForTimeout(500);
  }
  if (!turns) problems.push('the friend never had a turn');
  const state = (p) => p.evaluate(() => { const c = window.dnd.camp; return `${c.commands.length} ${c.phase} ${c.battle?.log.at(-1)}`; });
  // the game keeps moving, so look until both agree
  let a = '', b = '';
  for (let i = 0; i < 20; i++) { [a, b] = await Promise.all([state(leader), state(friend)]); if (a === b) break; await leader.waitForTimeout(300); }
  if (a !== b) problems.push(`out of step: leader "${a}", friend "${b}"`);
  await shot(leader, 'coop-leader');
}

const read = (p, f) => p.evaluate(f);
const state = (p) => read(p, () => { const c = window.dnd.camp; return `${c.commands.length} ${c.phase} ${c.battle?.log.at(-1)}`; });
const monsterTurn = (p) => p.waitForFunction(() => window.dnd.camp.battle && !window.dnd.camp.battle.heroTurn, null, { timeout: 30000 });
const fits = async (p, name) => { if (await read(p, () => document.documentElement.scrollWidth > innerWidth)) problems.push(`${name}: sideways overflow`); };

/** Ends hero turns on `p` until a monster is up. */
async function toMonsters(p) {
  for (let i = 0; i < 12 && await read(p, () => window.dnd.camp.battle.heroTurn); i++) await p.click('[data-act=end]');
  await monsterTurn(p);
}

/** One device playing both sides. */
async function passAndPlay() {
  for (const [name, width, height, touch] of [['desk', 1400, 850, false], ['ipad', 820, 1180, true], ['phone', 390, 844, true]]) {
    const p = await open(width, height, touch);
    await p.selectOption('#dm', 'me');
    await shot(p, `${name}-dm-start`);
    await fits(p, `${name} start`);
    await p.click('#new');
    await tab(p, 'quests');
    await p.click('[data-act=enter][data-dungeon=warren]');
    // leave a special move aimed when the turn passes to a monster
    await p.waitForTimeout(500);
    if (await read(p, () => window.dnd.camp.battle.heroTurn)) {
      const special = p.locator('[data-act=special]:not([disabled])');
      if (await special.count()) await special.click();
    }
    await toMonsters(p);
    await p.waitForTimeout(1500);
    const count = await read(p, () => window.dnd.camp.commands.length);
    await p.waitForTimeout(1500);
    if (count !== await read(p, () => window.dnd.camp.commands.length)) problems.push(`${name}: the computer played a monster`);
    if (await p.locator('[data-act=special]').count()) problems.push(`${name}: a monster was offered a special move`);
    if (!await p.locator('[data-act=attack]').count()) problems.push(`${name}: no attack button on a monster turn`);
    if (await p.locator('[data-act=retreat]').count()) problems.push(`${name}: retreat offered on a monster turn`);
    await shot(p, `${name}-dm-monster`);
    await fits(p, `${name} monster turn`);
    const cur = await read(p, () => window.dnd.camp.battle.cur.id);
    await p.click('[data-act=end]');
    if (cur === await read(p, () => window.dnd.camp.battle.cur.id)) problems.push(`${name}: End did not pass the monster's turn`);
    await toMonsters(p);
    const before = await read(p, () => window.dnd.camp.commands.length);
    await p.click('[data-act=auto]');
    await p.waitForTimeout(2500);
    const after = await read(p, () => ({ n: window.dnd.camp.commands.length, hero: window.dnd.camp.battle?.heroTurn }));
    if (after.n !== before + 1) problems.push(`${name}: Auto played ${after.n - before} turns, not 1`);
    await p.reload();
    await p.click('#resume');
    await toMonsters(p);
    await p.waitForTimeout(1500);
    if (!await p.locator('[data-act=end]').count()) problems.push(`${name}: after a reload the monsters were no longer played by hand`);
    await p.context().close();
  }
}

/** A friend as the Dungeon Master. */
async function friendDm() {
  const leader = await open(1400, 850);
  await leader.fill('#name', 'Ann');
  await leader.selectOption('#humans', '1');
  await leader.selectOption('#dm', 'friend');
  await leader.click('#new');
  await leader.waitForSelector('#lobby:not([hidden])', { timeout: 20000 });
  const code = await read(leader, () => window.dnd.session.code);
  const friend = await open(390, 844, true);
  const enter = async (p) => { await p.fill('#name', 'Bob'); await p.fill('#code', code); await p.click('#join'); };
  await enter(friend);
  await leader.waitForSelector('#start:not([disabled])', { timeout: 30000 });
  await shot(leader, 'dm-lobby');
  await leader.click('#start');
  await friend.waitForSelector('#menu', { state: 'hidden', timeout: 30000 });
  await tab(leader, 'quests');
  await leader.click('[data-act=enter][data-dungeon=warren]');
  await friend.waitForFunction(() => window.dnd.camp.phase === 'battle', null, { timeout: 30000 });
  await toMonsters(leader);
  await friend.waitForSelector('[data-act=end]', { timeout: 30000 });
  if (await leader.locator('[data-act=end]').count()) problems.push('the leader could play the Dungeon Master’s monster');
  await shot(friend, 'dm-friend');
  await fits(friend, 'friend DM');
  await shot(leader, 'dm-leader-waiting');
  await friend.click('[data-act=end]');
  let a = '', b = '';
  for (let i = 0; i < 20; i++) { [a, b] = await Promise.all([state(leader), state(friend)]); if (a === b) break; await leader.waitForTimeout(300); }
  if (a !== b) problems.push(`out of step: leader "${a}", friend "${b}"`);
  // with the Dungeon Master gone, the computer plays the monsters
  await friend.context().close();
  await toMonsters(leader);
  const gone = await read(leader, () => window.dnd.camp.battle.cur.id);
  await leader.waitForFunction((id) => window.dnd.camp.battle?.cur.id !== id, gone, { timeout: 40000 })
    .catch(() => problems.push('nobody played the monsters after the Dungeon Master left'));
}

try {
  browser = await chromium.launch(chrome ? { executablePath: chrome } : { channel: 'chrome' });
  if (what === 'all' || what === 'solo') await solo();
  if (what === 'all' || what === 'coop') await coop();
  if (what === 'all' || what === 'dm') { await passAndPlay(); await friendDm(); }
} catch (e) {
  problems.push(e.message.split('\n')[0]);
} finally {
  await browser?.close();
  server.kill();
}
console.log(`page errors: ${errors.length ? errors.join(' | ') : 'none'}`);
console.log(`problems: ${problems.length ? problems.join(' | ') : 'none'}`);
console.log(`screenshots in ${out}`);
process.exitCode = errors.length || problems.length ? 1 : 0;
