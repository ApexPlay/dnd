// Ties the game to the screen: draws it, listens for taps, plays the computer's turns at a watchable
// pace, and saves after every move.
import { Campaign, toSave, fromSave, SAVE_VERSION } from './sim/campaign.js';
import { Stage } from './view/draw.js';
import { topBar, basePanel, battlePanel, orderStrip, dialog } from './ui/panel.js';
import { CLASSES, PARTY_SIZE } from './data.js';
import { dist } from './sim/grid.js';

const KEY = 'dnd-save';
const PACE = 520; // milliseconds between the computer's turns
const $ = (id) => document.getElementById(id);

let camp = null;
const ui = { tab: 'party', party: new Set(), site: null, hover: null, open: null, hire: null, spot: null, mode: 'move', auto: false, marks: [], last: 0, sig: '' };

function load() {
  try {
    const data = JSON.parse(localStorage.getItem(KEY));
    return data ? { camp: fromSave(data), found: true } : { camp: null, found: false };
  } catch (e) { return { camp: null, found: false }; }
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(toSave(camp))); } catch (e) { /* no storage: the game still plays */ }
}
function begin(c) {
  camp = c;
  ui.party = new Set(camp.heroes.slice(0, PARTY_SIZE).map((h) => h.id));
  ui.tab = 'party'; ui.site = null; ui.hover = null; ui.open = null; ui.hire = null; ui.mode = 'move'; ui.auto = false; ui.sig = '';
  stage.clear();
}

const stage = new Stage($('cv'));
// the canvas also changes size when the panel around it grows, not only when the window does
if (globalThis.ResizeObserver) new ResizeObserver(() => stage.resize()).observe($('cv'));
else addEventListener('resize', () => stage.resize());

let toastTimer = 0;
function toast(text) {
  const el = $('toast');
  el.textContent = text;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, Math.max(2200, text.length * 55));
}

/** Gives a command to the game, saving and showing what came of it. */
function act(cmd) {
  const wasBattle = camp.phase === 'battle';
  const r = camp.command(cmd);
  if (r.error) { toast(r.error); return r; }
  save();
  if (camp.phase !== 'battle') { ui.auto = false; ui.mode = 'move'; if (wasBattle) stage.clear(); }
  ui.last = performance.now();
  ui.sig = '';
  return r;
}

// --- what is lit up on the floor ------------------------------------------------------
function marks() {
  const b = camp.battle;
  const out = [];
  if (!b || !b.heroTurn || ui.auto) return out;
  const u = b.cur;
  const sp = u.special;
  if (ui.mode === 'special' && sp) {
    if (sp.kind === 'heal') for (const a of b.units) { if (a.team === 'hero' && dist(u, a) <= sp.range) out.push({ x: a.x, y: a.y, kind: 'ally' }); }
    else if (sp.kind === 'area') {
      for (let y = 0; y < 8; y++) for (let x = 0; x < 10; x++) if (dist(u, { x, y }) <= sp.range && !b.rocks.has(y * 10 + x)) out.push({ x, y, kind: 'cast' });
    } else for (const f of b.foesOf(u)) { if (dist(u, f) <= sp.range) out.push({ x: f.x, y: f.y, kind: 'hit' }); }
    return out;
  }
  const inRange = u.acted ? [] : b.foesOf(u).filter((f) => b.attackFor(u, f));
  if (ui.mode === 'attack') return inRange.map((f) => ({ x: f.x, y: f.y, kind: 'hit' }));
  // enemies you could strike after walking somewhere first
  if (!u.acted) {
    const spots = [...b.reachable(u).keys()].map((k) => ({ x: k % 10, y: Math.floor(k / 10) }));
    for (const f of b.foesOf(u)) if (!inRange.includes(f) && spots.some((s) => b.attackFor(u, f, s))) out.push({ x: f.x, y: f.y, kind: 'reach' });
  }
  for (const [key, cost] of b.reachable(u)) if (cost > 0) out.push({ x: key % 10, y: Math.floor(key / 10), kind: 'move' });
  if (!u.acted) for (const f of b.foesOf(u)) { if (b.attackFor(u, f)) out.push({ x: f.x, y: f.y, kind: 'hit' }); }
  return out;
}

// --- taps on the picture --------------------------------------------------------------
$('cv').addEventListener('pointerup', (e) => {
  if (!$('menu').hidden || !$('dialog').hidden) return;
  const r = $('cv').getBoundingClientRect();
  const px = e.clientX - r.left, py = e.clientY - r.top;
  if (camp.phase === 'base') {
    const site = stage.siteAt(px, py);
    if (site === 'town') { ui.tab = 'town'; ui.site = null; }
    else if (site) { ui.tab = 'quests'; ui.site = site; }
    ui.sig = '';
    return;
  }
  const b = camp.battle;
  if (camp.phase !== 'battle' || !b.heroTurn || ui.auto) return;
  const t = stage.tileAt(px, py);
  if (!t) return;
  const u = b.cur;
  const alive = b.unitAt(t.x, t.y);
  const fallen = b.units.find((o) => o.down && o.team === 'hero' && o.x === t.x && o.y === t.y);
  if (ui.mode === 'special') {
    const kind = u.special.kind;
    const arg = kind === 'area' ? { x: t.x, y: t.y } : { target: (kind === 'heal' ? alive || fallen : alive)?.id };
    if (arg.target === undefined && kind !== 'area') { toast('Pick a target.'); return; }
    if (act({ type: 'special', arg }).ok) ui.mode = 'move';
    return;
  }
  if (b.rocks.has(t.y * 10 + t.x)) { toast('Rock: nobody can walk through it. It does not block shots or spells.'); return; }
  if (alive && alive.team === 'monster') { if (act({ type: 'attack', target: alive.id }).ok) ui.mode = 'move'; }
  else if (ui.mode === 'attack') toast('Pick an enemy.');
  else if (!alive) act({ type: 'move', x: t.x, y: t.y });
});

// --- the mouse over the island --------------------------------------------------------
function hover(e) {
  const r = $('cv').getBoundingClientRect();
  const over = camp && camp.phase === 'base' && e && e.pointerType === 'mouse';
  ui.hover = over ? stage.siteAt(e.clientX - r.left, e.clientY - r.top) : null;
  $('cv').style.cursor = ui.hover ? 'pointer' : '';
}
$('cv').addEventListener('pointermove', hover);
$('cv').addEventListener('pointerleave', () => hover(null));

// --- the mouse over a fight: rocks say what they are, and the turn order points out who is who
$('cv').addEventListener('pointermove', (e) => {
  if (!camp || camp.phase !== 'battle') return;
  const r = $('cv').getBoundingClientRect();
  const t = e.pointerType === 'mouse' && stage.tileAt(e.clientX - r.left, e.clientY - r.top);
  $('cv').title = t && camp.battle.rocks.has(t.y * 10 + t.x) ? 'Rock: blocks movement, not shots' : '';
});
$('order').addEventListener('pointerover', (e) => {
  const el = e.target.closest('[data-id]');
  if (el && e.pointerType === 'mouse') ui.spot = Number(el.dataset.id);
});
$('order').addEventListener('pointerout', (e) => { if (e.pointerType === 'mouse') ui.spot = null; });

// --- taps on buttons ------------------------------------------------------------------
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const d = el.dataset;
  const b = camp && camp.battle;
  switch (d.act) {
    case 'tab': ui.tab = d.tab; ui.site = null; ui.hire = null; break;
    case 'info': toast(d.info); break;
    case 'details': ui.open = ui.open === Number(d.id) ? null : Number(d.id); break;
    case 'preview': ui.hire = d.cls || null; break;
    case 'pick': {
      const id = Number(d.id);
      if (ui.party.has(id)) ui.party.delete(id);
      else if (ui.party.size < PARTY_SIZE) ui.party.add(id);
      else toast(`A party is at most ${PARTY_SIZE} heroes.`);
      break;
    }
    case 'build': act({ type: 'build', id: d.id }); break;
    case 'recruit': if (act({ type: 'recruit', cls: d.cls }).ok) ui.hire = null; break;
    case 'rest': act({ type: 'rest' }); break;
    case 'enter': act({ type: 'enter', dungeon: d.dungeon, party: [...ui.party] }); break;
    case 'special': {
      const kind = b.cur.special.kind;
      if (kind === 'selfheal') act({ type: 'special', arg: {} });
      else ui.mode = ui.mode === 'special' ? 'move' : 'special';
      break;
    }
    case 'attack': {
      const u = b.cur;
      if (ui.mode === 'attack') ui.mode = 'move';
      else if (b.foesOf(u).some((f) => b.attackFor(u, f))) ui.mode = 'attack';
      else toast('No enemy in range. Move closer first.');
      break;
    }
    case 'spot': { // a tap on the turn order: show who that is for a moment
      const id = Number(d.id);
      const u = b.unit(id);
      ui.spot = id;
      toast(el.title);
      setTimeout(() => { if (ui.spot === id && !el.matches(':hover')) ui.spot = null; }, 1800);
      if (!u) ui.spot = null;
      break;
    }
    case 'dash': ui.mode = 'move'; act({ type: 'dash' }); break;
    case 'end': ui.mode = 'move'; act({ type: 'end' }); break;
    case 'auto': ui.auto = !ui.auto; ui.last = 0; break;
    case 'retreat': if (confirm('Retreat from this fight? You keep the loot so far.')) act({ type: 'retreat' }); break;
    case 'continue': act({ type: 'continue' }); break;
    case 'leave': act({ type: 'leave' }); break;
    case 'done': act({ type: 'done' }); break;
    case 'menu': $('menu').hidden = false; $('resume').hidden = false; break;
    default: return;
  }
  ui.sig = '';
});

$('resume').addEventListener('click', () => { $('menu').hidden = true; });
$('new').addEventListener('click', () => {
  if (camp && camp.commands.length && !confirm('Start a new campaign? Your current one will be lost.')) return;
  begin(new Campaign((Math.random() * 2 ** 32) >>> 0));
  save();
  $('menu').hidden = true;
});

// --- the loop -------------------------------------------------------------------------
function render() {
  const b = camp.battle;
  const sig = [camp.commands.length, camp.phase, ui.tab, ui.mode, ui.auto, ui.party.size, ui.site, b ? b.log.length : 0].join('|');
  if (sig === ui.sig) return;
  ui.sig = sig;
  $('top').innerHTML = topBar(camp);
  $('panel').innerHTML = camp.phase === 'battle' ? battlePanel(camp, ui) : basePanel(camp, ui);
  // a hire preview opens below the fold on small screens, so bring it into view once
  if (ui.hire && ui.hire !== ui.shownHire) $('panel').querySelector('.hire')?.scrollIntoView({ block: 'nearest' });
  ui.shownHire = ui.hire;
  $('order').innerHTML = camp.phase === 'battle' ? orderStrip(camp) : '';
  const html = dialog(camp);
  $('dialog').hidden = !html;
  if (html) $('dialog').firstElementChild.innerHTML = html;
}

function frame(now) {
  requestAnimationFrame(frame);
  if (!camp) return;
  if (camp.phase === 'battle' && !camp.battle.over && $('menu').hidden) {
    const b = camp.battle;
    if ((b.cur.team === 'monster' || ui.auto) && now - ui.last > PACE) act({ type: 'auto' });
  }
  if (camp.phase === 'battle') {
    ui.marks = marks();
    stage.drawBattle(camp.battle, ui, now);
  } else {
    stage.drawBase(camp, ui, now);
  }
  render();
}

const loaded = load();
begin(loaded.camp || new Campaign((Math.random() * 2 ** 32) >>> 0));
$('buildid').textContent = `Version ${SAVE_VERSION}`;
$('resume').hidden = !loaded.camp;
if (loaded.found && !loaded.camp) $('menunote').textContent = 'Your saved campaign is from an older version and can no longer be opened.';
if (!loaded.camp) save();
window.dnd = { get camp() { return camp; }, ui, stage, act };
requestAnimationFrame(frame);
