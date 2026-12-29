// Ties the game to the screen: draws it, listens for taps, plays the computer's turns at a watchable
// pace, saves after every move, and runs the menu and waiting room for shared games.
import { Campaign, toSave, fromSave } from './sim/campaign.js';
import { makeSeats, mayCommand, turnSeat, seatOf, heroSeats, MAX_SEATS } from './sim/seats.js';
import { lead, join, readCode, newCode, NET_VERSION } from './net/room.js';
import { Stage } from './view/draw.js';
import { topBar, basePanel, battlePanel, orderStrip, dialog } from './ui/panel.js';
import { dist } from './sim/grid.js';

const KEY = 'dnd-save';
const SHARED = 'dnd-shared'; // a shared game this device leads
const JOINED = 'dnd-joined'; // the last game this device joined
const PACE = 520; // milliseconds between the computer's turns
const RESTED = 'dnd-rested'; // when the Rest button is ready again, and for which campaign
const REST_WAIT = 30000; // milliseconds
const LEADER_ONLY = ['rest', 'build', 'recruit', 'preview', 'enter', 'pick', 'continue', 'leave', 'done', 'retreat'];
const $ = (id) => document.getElementById(id);
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

let camp = null;
let session = null; // a game with more than one seat: { role, seats, seat, room, started, code }
// shown at the foot of the page; goes up with every release (see CLAUDE.md)
const RELEASE = '1.2';
let solo = false; // is there a campaign of one's own to carry on
let dmHere = false; // in a game of one's own, the monsters are played by hand on this device
let ended = { at: 0, count: -1 }; // the last 'end turn' a friend sent
const ui = { tab: 'party', party: new Set(), dungeon: null, site: null, hover: null, open: null, hire: null, spot: null, mode: 'move', auto: false, marks: [], last: 0, sig: '', view: null };

const read = (key) => { try { return JSON.parse(localStorage.getItem(key)); } catch (e) { return null; } };
const write = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* no storage: the game still plays */ } };
const fresh = (players) => new Campaign((Math.random() * 2 ** 32) >>> 0, players);

function load() {
  const data = read(KEY);
  const c = data && fromSave(data);
  return { camp: c || null, found: !!data, dm: !!(c && data.dm) };
}
function save() {
  if (!session) write(KEY, { ...toSave(camp), ...(dmHere && { dm: true }) });
  else if (session.role === 'leader' && session.started) write(SHARED, { save: toSave(camp), seats: session.seats, code: session.code });
}
function begin(c) {
  camp = c;
  ui.party = new Set(camp.heroes.slice(0, camp.partySize).map((h) => h.id));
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

// --- are you sure? ----------------------------------------------------------------------
let asked = null; // what to do on yes, and where the focus was

/** A yes-or-no question over the game; `onYes` runs only if they agree. */
function ask(title, text, yes, onYes) {
  asked = { onYes, from: document.activeElement };
  $('confirm-title').textContent = title;
  $('confirm-text').textContent = text;
  $('confirm-yes').textContent = yes;
  $('confirm').hidden = false;
  $('confirm-no').focus();
}

function answer(agreed) {
  if (!asked) return;
  const { onYes, from } = asked;
  asked = null;
  $('confirm').hidden = true;
  if (from && from.isConnected) from.focus();
  if (agreed) onYes();
}

$('confirm-no').addEventListener('click', () => answer(false));
$('confirm-yes').addEventListener('click', () => answer(true));
$('confirm').addEventListener('click', (e) => { if (e.target === $('confirm')) answer(false); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') answer(false); });

/** May this device act for the hero whose turn it is? */
function myTurn() {
  const b = camp?.battle;
  if (!b || b.over) return false;
  if (session) { const turn = turnSeat(camp, session.seats); return turn >= 0 && turn === session.seat; }
  return b.heroTurn || dmHere;
}

/** Carries out a command here and tidies up after it. */
function apply(cmd) {
  const wasBattle = camp.phase === 'battle';
  const was = camp.battle?.cur;
  const r = camp.command(cmd);
  if (r.error) return r;
  if (camp.battle?.cur !== was) ui.mode = 'move'; // a new turn starts by moving
  if (camp.phase !== 'battle') { ui.auto = false; ui.mode = 'move'; if (wasBattle) stage.clear(); }
  ui.last = performance.now();
  ui.sig = '';
  return r;
}

// The wait is kept by the clock, outside the campaign, so that saves replay as before. It is stored so
// that reloading the page does not skip it.
let rested = read(RESTED);
/** Milliseconds until this device may rest the party again. */
function restWait() {
  if (rested?.seed !== camp.seed) return 0;
  return Math.max(0, Math.min(REST_WAIT, rested.until - Date.now()));
}

/** Counts down on the Rest button, in place, so the panel is not redrawn under the player's finger. */
function showRestWait() {
  if (session && session.role === 'friend') return; // theirs is always off: resting is the leader's
  const button = $('panel').querySelector('[data-act="rest"]');
  if (!button) return;
  const left = Math.ceil(restWait() / 1000);
  const label = left ? `Rest in ${left}s` : 'Rest';
  const span = button.querySelector('span');
  if (span.textContent !== label) span.textContent = label;
  button.disabled = left > 0;
}

/** Gives a command to the game, saving and showing what came of it. A friend asks the leader. */
function act(cmd, quiet = false) {
  if (session && session.role === 'friend') {
    // the turn only changes when the leader answers, so a double tap must not end the next one too
    if (cmd.type === 'end') {
      if (ended.count === camp.commands.length && performance.now() - ended.at < 1500) return { ok: true };
      ended = { at: performance.now(), count: camp.commands.length };
    }
    ui.last = performance.now();
    session.room.send(cmd);
    return { ok: true };
  }
  if (cmd.type === 'rest' && restWait()) return { error: 'The party has only just rested.' };
  const n = camp.commands.length;
  const r = apply(cmd);
  if (r.error) { if (!quiet) toast(r.error); return r; }
  if (cmd.type === 'rest') {
    rested = { seed: camp.seed, until: Date.now() + REST_WAIT };
    write(RESTED, rested);
  }
  save();
  if (session && session.room) session.room.pass(n, cmd);
  return r;
}

// --- what is lit up on the floor ------------------------------------------------------
function marks() {
  const b = camp.battle;
  const out = [];
  if (!b || ui.auto || !myTurn()) return out;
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
  for (const f of inRange) out.push({ x: f.x, y: f.y, kind: 'hit' });
  return out;
}

// --- taps on the picture --------------------------------------------------------------
$('cv').addEventListener('pointerup', (e) => {
  if (!camp || !$('menu').hidden || !$('dialog').hidden || !$('confirm').hidden) return;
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
  if (camp.phase !== 'battle' || ui.auto || !myTurn()) return;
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
  if (alive && alive.team !== u.team) { if (act({ type: 'attack', target: alive.id }).ok) ui.mode = 'move'; }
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
      else if (ui.party.size < camp.partySize) ui.party.add(id);
      else toast(`A party is at most ${camp.partySize} heroes.`);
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
      ui.spot = id;
      toast(el.title);
      setTimeout(() => { if (ui.spot === id && !el.matches(':hover')) ui.spot = null; }, 1800);
      break;
    }
    case 'dash': ui.mode = 'move'; act({ type: 'dash' }); break;
    case 'end': ui.mode = 'move'; act({ type: 'end' }); break;
    case 'auto':
      ui.mode = 'move';
      // with one device playing both sides, Auto plays this one turn and no more
      if (!session && dmHere) act({ type: 'auto' });
      else { ui.auto = !ui.auto; ui.last = 0; }
      break;
    case 'retreat':
      ask('Retreat?', 'Retreat from this fight? You keep the loot so far.', 'Retreat', () => {
        if (camp && camp.phase === 'battle') act({ type: 'retreat' });
        ui.sig = '';
      });
      break;
    case 'continue': act({ type: 'continue' }); break;
    case 'leave': act({ type: 'leave' }); break;
    case 'done': act({ type: 'done' }); break;
    case 'menu': showMenu(); break;
    default: return;
  }
  ui.sig = '';
});

// --- the menu and the waiting room ----------------------------------------------------
function screen(name) {
  for (const id of ['home', 'lobby']) $(id).hidden = id !== name;
  $('menu').hidden = !name;
}

const note = (text) => { $('menunote').textContent = text; };

function showMenu() {
  const playing = session ? session.started : solo;
  $('resume').hidden = !playing;
  $('resume').textContent = session ? 'Back to the game' : 'Continue your campaign';
  $('leave').hidden = !session;
  $('setup').hidden = !!session;
  $('resumeShared').hidden = !!session || !read(SHARED);
  const last = read(JOINED);
  if (last && !$('code').value) $('code').value = last.code;
  if (last && !$('name').value) $('name').value = last.name;
  note('');
  screen('home');
}

function showLobby() {
  const s = session;
  const leader = s.role === 'leader';
  $('code-show').textContent = s.code.replace(/(.{4})/, '$1 ');
  $('seats').innerHTML = s.seats.map((seat, i) => {
    const waiting = seat.type === 'human' && !seat.here;
    const who = waiting ? 'Waiting for a friend…' : esc(seat.name || 'Leader');
    const tag = i === s.seat ? 'You' : { computer: 'Computer', leader: 'Leader' }[seat.type] || (seat.here ? 'Joined' : '');
    const tags = [tag, seat.dm && 'Dungeon Master'].filter(Boolean).map((t) => `<span class="tag">${t}</span>`).join(' ');
    return `<li class="${waiting ? 'dim' : ''}">${who} ${tags}</li>`;
  }).join('');
  const missing = s.seats.filter((seat) => seat.type === 'human' && !seat.here).length;
  $('start').hidden = !leader;
  $('start').disabled = missing > 0;
  $('copy').hidden = !leader;
  $('lobbynote').textContent = missing
    ? `The game starts once ${missing === 1 ? 'one more friend has' : `${missing} more friends have`} joined.`
    : leader ? 'Everyone is here. Start when you are ready.' : 'Everyone is here. Waiting for the leader to start.';
  screen('lobby');
}

function endSession(why) {
  if (session && session.room) session.room.close();
  session = null;
  const own = load();
  solo = !!own.camp;
  dmHere = own.dm;
  begin(own.camp || fresh());
  $('join').disabled = false;
  showMenu();
  if (why) note(why);
}

/** The leader takes a table of `seats`, and opens a room if any friends are coming. */
async function openRoom(seats, code, started) {
  const s = { role: 'leader', seats, seat: 0, room: null, started, code: code || '' };
  session = s;
  dmHere = false;
  if (!seats.some((seat) => seat.type === 'human')) return s;
  note('Opening a room…');
  $('new').disabled = true;
  try {
    s.room = await lead({
      version: NET_VERSION,
      seats,
      code: code || undefined,
      state: () => ({ started: s.started, save: s.started ? toSave(camp) : null }),
      onSeats: () => { if (session !== s) return; ui.sig = ''; if (s.started) save(); else showLobby(); },
      onCommand: (seat, cmd) => {
        if (session === s && s.started && mayCommand(camp, s.seats, seat, cmd)) act(cmd, true);
      },
      onFail: () => { if (session === s) toast('Lost the connection to the relay. Leave, then resume the shared game.'); },
    });
  } catch (e) {
    if (session === s) endSession('Could not open a room. Check your internet connection.');
    return null;
  } finally {
    $('new').disabled = false;
  }
  if (session !== s) { s.room.close(); return null; }
  s.code = s.room.code;
  note('');
  return s;
}

function newGame() {
  const humans = Number($('humans').value);
  const computers = Number($('computers').value);
  const dm = $('dm').value;
  if (1 + humans + computers > MAX_SEATS) { note(`At most ${MAX_SEATS} players, counting you.`); return; }
  if (dm === 'friend' && !humans) { note('Choose at least 1 friend to be the Dungeon Master.'); return; }
  if (!humans && !computers) {
    const start = () => {
      solo = true;
      dmHere = dm === 'me';
      begin(fresh());
      save();
      screen(null);
    };
    if (solo) ask('New campaign?', 'Start a new campaign? Your current one will be lost.', 'Start new', start);
    else start();
    return;
  }
  const open = async () => {
    const s = await openRoom(makeSeats(humans, computers, $('name').value.trim(), dm), '', false);
    if (!s) return;
    if (humans) showLobby();
    else startShared();
  };
  if (read(SHARED)) ask('New shared game?', 'Start a new shared game? The one you were leading will be lost.', 'Start new', open);
  else open();
}

function startShared() {
  const s = session;
  // not until every friend has joined
  if (!s || s.seats.some((seat) => seat.type === 'human' && !seat.here)) return;
  s.started = true;
  begin(fresh(heroSeats(s.seats).length));
  save();
  if (s.room) s.room.refresh();
  screen(null);
  if (s.seats[0].dm) toast(part(s));
}

/** What this device's player is in a shared game. */
function part(s) {
  if (s.seats[s.seat]?.dm) return 'You are the Dungeon Master: you play the monsters.';
  const players = heroSeats(s.seats);
  return `You are player ${players.indexOf(s.seat) + 1} of ${players.length}.`;
}

/** Says who will do what at the table being set up. */
function tableNote() {
  const humans = Number($('humans').value);
  const others = humans + Number($('computers').value);
  const dm = $('dm').value;
  const text = dm === 'computer' ? `${others ? 'You and the others share the heroes.' : 'You play all the heroes.'} The computer plays the monsters.`
    : dm === 'me' ? (others ? 'You play the monsters. The others play the heroes.' : 'You play both sides, or pass the device to a friend for the monsters’ turns.')
      : humans ? 'The first friend to join plays the monsters. Everyone else plays the heroes.' : 'Choose at least 1 friend.';
  $('tablenote').textContent = `${text} Up to ${MAX_SEATS} players, counting you.`;
}

async function resumeShared() {
  const kept = read(SHARED);
  const c = kept && fromSave(kept.save);
  if (!c) { note('That shared game can no longer be opened.'); return; }
  for (const seat of kept.seats) if (seat.type === 'human') seat.here = false;
  begin(c);
  const s = await openRoom(kept.seats, kept.code, true);
  if (!s) return;
  screen(null);
  if (s.room) toast(`Friends can rejoin with code ${s.code}. The computer plays for them until they do.`);
}

async function joinGame() {
  const code = readCode($('code').value);
  if (!code) { note('That is not a game code: it has 8 letters and numbers.'); return; }
  const name = $('name').value.trim();
  const last = read(JOINED);
  const player = last && last.code === code ? last.player : newCode();
  write(JOINED, { code, name, player });
  const s = { role: 'friend', seats: [], seat: -1, room: null, started: false, code };
  session = s;
  dmHere = false;
  note('Looking for the game…');
  $('join').disabled = true;
  const take = (state) => {
    if (session !== s) return;
    s.seats = state.seats;
    ui.sig = '';
    if (!state.started) { showLobby(); return; }
    if (s.started && camp.commands.length === state.save.commands.length) return;
    const c = fromSave(state.save);
    if (!c) { endSession('That game could not be opened. Reload to get the latest version.'); return; }
    const first = !s.started;
    s.started = true;
    begin(c);
    if (first) { screen(null); toast(part(s)); }
  };
  const why = {
    none: 'No game answered to that code. Check it, and that the leader is still waiting.',
    full: 'That game is full.',
    version: 'You and the leader have different versions. Reload the page on both devices.',
    network: 'The connection was lost. Join again with the same code to carry on.',
    ended: 'The leader closed the game.',
  };
  try {
    s.room = await join({
      version: NET_VERSION,
      code,
      name,
      player,
      onState: (state) => { s.seat = state.seat; note(''); take(state); },
      onSeats: take,
      onCommand: (n, cmd) => {
        if (session !== s || !s.started) return true;
        const have = camp.commands.length;
        if (n < have) return true;
        if (!cmd) return n === have;
        return n === have && !!apply(cmd).ok;
      },
      onClose: (reason) => { if (session === s) endSession(why[reason] || why.network); },
    });
    if (session !== s) s.room.close();
  } catch (e) {
    if (session === s) endSession(why.network);
  }
  $('join').disabled = false;
}

$('resume').addEventListener('click', () => screen(null));
$('new').addEventListener('click', newGame);
for (const id of ['humans', 'computers', 'dm']) $(id).addEventListener('change', tableNote);
$('join').addEventListener('click', joinGame);
$('resumeShared').addEventListener('click', resumeShared);
$('start').addEventListener('click', startShared);
$('leave').addEventListener('click', () => endSession(''));
$('cancel').addEventListener('click', () => endSession(''));
$('copy').addEventListener('click', async () => {
  const link = `${location.origin}${location.pathname}#join=${session.code}`;
  try { await navigator.clipboard.writeText(link); $('lobbynote').textContent = 'Invite link copied.'; }
  catch (e) { $('lobbynote').textContent = link; }
});

// --- the loop -------------------------------------------------------------------------
/** Who is at the table, for the text around the picture. Null in a game of one's own. */
function view() {
  if (!session) return null;
  const { seats, seat } = session;
  return {
    seat,
    seats,
    turn: turnSeat(camp, seats),
    leader: seat === 0,
    owner: (id) => {
      // before a trip, only the leader knows who is going
      if (!camp.run && (seat !== 0 || !ui.party.has(id))) return '';
      const players = heroSeats(seats);
      const at = camp.run ? seatOf(camp, id, seats) : players[[...ui.party].indexOf(id) % players.length];
      if (at === seat) return 'You';
      return seats[at].name || `Player ${at + 1}`;
    },
  };
}

function render() {
  const b = camp.battle;
  const mode = b ? 'battle' : 'base';
  if (document.body.dataset.mode !== mode) { // the layout differs, so the picture changes size
    document.body.dataset.mode = mode;
    stage.resize();
  }
  ui.view = view();
  ui.dmHere = !session && dmHere;
  const who = session ? session.seats.map((s) => `${s.name}:${s.here}`).join() : '';
  const sig = [camp.commands.length, camp.phase, ui.tab, ui.mode, ui.auto, ui.party.size, ui.site, b ? b.log.length : 0, who].join('|');
  if (sig === ui.sig) return;
  ui.sig = sig;
  $('top').innerHTML = topBar(camp);
  // the list keeps its place while it is redrawn, but a new tab or place starts at the top
  const same = ui.tab === ui.shownTab && (!ui.site || ui.site === ui.shownSite);
  const scrolled = same ? $('panel').querySelector('.body')?.scrollTop || 0 : 0;
  $('panel').innerHTML = camp.phase === 'battle' ? battlePanel(camp, ui) : basePanel(camp, ui);
  const list = $('panel').querySelector('.body');
  if (list) list.scrollTop = scrolled;
  ui.shownTab = ui.tab;
  ui.shownSite = ui.site;
  // a hire preview opens below the fold on small screens, so bring it into view once
  if (ui.hire && ui.hire !== ui.shownHire) $('panel').querySelector('.hire')?.scrollIntoView({ block: 'nearest' });
  ui.shownHire = ui.hire;
  renderOrder();
  const html = dialog(camp);
  $('dialog').hidden = !html;
  if (html) $('dialog').firstElementChild.innerHTML = html;
  if (ui.view && !ui.view.leader) { // the town and the trips are the leader's to run
    // a retreat is the one exception: see mayCommand
    const retreat = mayCommand(camp, session.seats, session.seat, { type: 'retreat' });
    for (const el of document.querySelectorAll('#panel [data-act], #dialog [data-act]')) if (LEADER_ONLY.includes(el.dataset.act) && !(retreat && el.dataset.act === 'retreat')) el.disabled = true;
  }
}

/** Who is playing the current turn, in a word. */
function playing() {
  const b = camp.battle;
  if (!session) return (b.heroTurn ? !ui.auto : dmHere) ? 'You' : 'Computer';
  const turn = turnSeat(camp, session.seats);
  const seat = session.seats[turn];
  if (turn === session.seat) return 'You';
  return !seat || seat.type === 'computer' || (seat.type === 'human' && !seat.here) ? 'Computer' : seat.name || 'Friend';
}

/** The turn order, scrolled sideways to whoever's turn has just come. */
function renderOrder() {
  const strip = $('order');
  const left = strip.scrollLeft;
  strip.innerHTML = camp.phase === 'battle' ? orderStrip(camp, playing()) : '';
  strip.scrollLeft = left;
  const cur = camp.phase === 'battle' ? camp.battle.cur.id : null;
  if (cur === ui.shownCur) return;
  ui.shownCur = cur;
  const chip = strip.querySelector('.turnchip.cur');
  if (!chip) return;
  const s = strip.getBoundingClientRect();
  const c = chip.getBoundingClientRect();
  if (c.left < s.left) strip.scrollLeft += c.left - s.left - 8;
  else if (c.right > s.right) strip.scrollLeft += c.right - s.right + 8;
}

function frame(now) {
  requestAnimationFrame(frame);
  if (!camp) return;
  // a game of one's own waits while the menu or a question is open; a shared one carries on
  const running = session ? session.started : $('menu').hidden && !asked;
  if (running && camp.phase === 'battle' && !camp.battle.over && now - ui.last > PACE) {
    const monster = !camp.battle.heroTurn;
    if (!session) {
      if (monster ? !dmHere : ui.auto) act({ type: 'auto' });
    } else {
      const turn = turnSeat(camp, session.seats);
      const seat = session.seats[turn];
      const mine = turn === session.seat && ui.auto;
      // the leader's device plays the computer players, anyone who has dropped out, and the monsters
      // when nobody at the table is the Dungeon Master (turn is -1 then)
      const standIn = session.role === 'leader' && (!seat || seat.type === 'computer' || (seat.type === 'human' && !seat.here));
      if (mine || standIn) act({ type: 'auto' }, true);
    }
  }
  ui.dungeon = camp.run ? camp.run.dungeon : null;
  if (camp.phase === 'battle') {
    ui.marks = marks();
    stage.drawBattle(camp.battle, ui, now);
  } else {
    stage.drawBase(camp, ui, now);
  }
  render();
  showRestWait();
}

const loaded = load();
solo = !!loaded.camp;
dmHere = loaded.dm;
tableNote();
begin(loaded.camp || fresh());
$('buildid').textContent = `Version ${RELEASE}`;
showMenu();
if (loaded.found && !loaded.camp) note('Your saved campaign is from an older version and can no longer be opened.');
const invited = readCode(location.hash.startsWith('#join=') ? location.hash : '');
if (invited) { $('code').value = invited; note('Type your name, then press Join.'); }
window.dnd = { get camp() { return camp; }, get session() { return session; }, ui, stage, act };
requestAnimationFrame(frame);
