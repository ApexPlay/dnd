// Plays the game in headless Chrome. See SKILL.md next to this file.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const [out, what = 'all'] = process.argv.slice(2);
if (!out) { console.error('usage: node play.mjs <screenshot folder> [solo|coop|all]'); process.exit(2); }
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

try {
  browser = await chromium.launch(chrome ? { executablePath: chrome } : { channel: 'chrome' });
  if (what !== 'coop') await solo();
  if (what !== 'solo') await coop();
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
