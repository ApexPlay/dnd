// Waits until the Pages deployment of HEAD has finished, then checks the live files match.
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const API = 'https://api.github.com/repos/ApexPlay/dnd';
const SITE = 'https://apexplay.github.io/dnd/';
const git = (args) => execSync(`git ${args}`, { encoding: 'utf8' }).trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const head = git('rev-parse HEAD');

let result = '';
for (let i = 0; i < 30 && !result; i++) {
  const res = await fetch(`${API}/actions/runs?head_sha=${head}`);
  if (!res.ok) { console.log(`GitHub answered ${res.status}`); }
  else {
    const run = (await res.json()).workflow_runs.find((r) => r.name.startsWith('pages'));
    if (run && run.status === 'completed') result = run.conclusion;
  }
  if (!result) await sleep(20000);
}
console.log(`deployment of ${head.slice(0, 7)}: ${result || 'not finished after 10 minutes'}`);

// line endings differ between a Windows checkout and the site
const flat = (s) => s.replace(/\r\n/g, '\n');
const files = git('ls-files index.html css js manifest.json').split('\n');
let stale = [];
for (let i = 0; i < 6; i++) {
  stale = [];
  for (const f of files) {
    const res = await fetch(`${SITE}${f}?v=${Date.now()}`);
    if (!res.ok || flat(await res.text()) !== flat(readFileSync(f, 'utf8'))) stale.push(f);
  }
  if (!stale.length) break;
  await sleep(20000);
}
console.log(stale.length ? `NOT live: ${stale.join(', ')}` : `live: all ${files.length} files match`);
process.exitCode = result === 'success' && !stale.length ? 0 : 1;
