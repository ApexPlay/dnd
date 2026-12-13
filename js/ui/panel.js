// The text and buttons around the picture: the top bar, the panel below it, and the pop-ups.
// These only build HTML from the game; main.js listens for the taps (every button has a data-act).
import { CLASSES, MONSTERS, BUILDINGS, DUNGEONS, LEVEL_XP, RECRUIT_COST } from '../data.js';
import { heroStats } from '../sim/stats.js';
import { classIcon } from './icons.js';

const ICON = { gold: '🪙', timber: '🪵', iron: '🔩' };
export const RESOURCE_NAMES = { gold: 'Gold', timber: 'Timber', iron: 'Iron' };
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const amount = (r, n) => `<span class="amt">${n}${ICON[r]}</span>`; // never split across two lines
const cost = (c) => Object.entries(c).map(([r, n]) => amount(r, n)).join(' ');

export function topBar(camp) {
  const inc = camp.income();
  const res = Object.entries(RESOURCE_NAMES).map(([r, name]) => {
    const tip = `${name}: you have ${camp.res[r]}, and the town earns ${inc[r]} a day.`;
    return `<button type="button" class="stat" data-act="info" data-info="${tip}" title="${tip}" aria-label="${tip}">
      ${ICON[r]} ${camp.res[r]} <small><span class="name">${name}</span>${inc[r] ? ` +${inc[r]}` : ''}</small></button>`;
  }).join('');
  const day = 'A day passes when you rest or come back from a dungeon. The town pays out each day.';
  return `<div class="res">${res}
      <button type="button" class="stat" data-act="info" data-info="${day}" title="${day}"><small>Day</small> ${camp.day}</button>
    </div>
    <button data-act="menu" type="button">Menu</button>`;
}

const squares = (n) => (n <= 1 ? 'next to you' : `up to ${n} squares away`);

/** What a special move does, in numbers. */
function specialText(sp, atk, bonus = 0) {
  switch (sp.kind) {
    case 'selfheal': return `Heals yourself ${sp.dice}.`;
    case 'heal': return `Heals one ally ${sp.dice}, ${squares(sp.range)}. Stands up a fallen hero.`;
    case 'area': return `${sp.dice} damage to every enemy within ${sp.radius} square of the one you pick (${sp.radius * 2 + 1}×${sp.radius * 2 + 1}), ${squares(sp.range)}. A save (DC ${sp.dc}) halves it.`;
    case 'attack': return `+${sp.bonus} to hit, ${sp.dice}${bonus ? `+${bonus}` : ''} damage, ${squares(sp.range)}. Rolls twice and keeps the better roll.`;
    case 'multi': return `${sp.shots} ${atk.name} shots at one enemy, ${squares(sp.range)}.`;
    default: return sp.info;
  }
}

/** The long form of a hero's numbers, for a card that has been opened up. */
function heroDetails(s) {
  const dmg = `${s.atk.dice}${s.dmgBonus ? `+${s.dmgBonus}` : ''}`;
  return `<dl class="details">
    <dt>${s.atk.name}</dt><dd>d20+${s.atk.bonus} to hit, ${dmg} damage, ${s.atk.range > 1 ? `range ${s.atk.range}` : 'melee'}.${s.atk.sneak ? ` Sneak attack +${s.atk.sneak} when an ally is next to the target.` : ''}</dd>
    <dt>${s.special.name} ×${s.special.uses}</dt><dd>${specialText(s.special, s.atk, s.dmgBonus)} Uses refill every room.</dd>
    <dt>Armour ${s.ac}</dt><dd>An attack has to total ${s.ac} or more to hit. A natural 20 always hits.</dd>
    <dt>Moves ${s.speed}</dt><dd>Squares each turn. Initiative +${s.init}.</dd>
  </dl>`;
}

const heroCard = (camp, h, ui, pick) => {
  const s = camp.stats(h);
  const cls = CLASSES[h.cls];
  const next = LEVEL_XP[h.level];
  const xp = next ? `XP ${h.xp}/${next}` : 'Top level';
  const on = ui.party.has(h.id);
  const open = ui.open === h.id;
  return `<div class="card-item hero ${pick && on ? 'on' : ''}" ${pick ? `data-act="pick" data-id="${h.id}"` : ''}>
    <div class="badge" style="background:${cls.color}" title="${cls.name}">${classIcon(h.cls)}</div>
    <div class="info"><b>${esc(h.name)}</b> ${ui.view && ui.view.owner(h.id) ? `<span class="tag ready">${esc(ui.view.owner(h.id))}</span>` : ''} <small>${cls.name}, level ${h.level} · ${xp}</small>
      <div class="bar"><i style="width:${Math.round(100 * h.hp / s.maxHp)}%"></i></div>
      <div class="stats"><small>HP ${h.hp}/${s.maxHp} · Armour ${s.ac}</small>
        <small>Attack: ${s.atk.name} +${s.atk.bonus} (${s.atk.dice}${s.dmgBonus ? `+${s.dmgBonus}` : ''})</small>
        <span class="ability" title="Limited uses, refilled every room">${s.special.name} ×${s.special.uses}</span></div>
      ${open ? heroDetails(s) : ''}</div>
    <button type="button" class="more" data-act="details" data-id="${h.id}" aria-expanded="${open}" aria-label="Details for ${esc(h.name)}">${open ? '▲' : 'ⓘ'}</button>
    ${pick ? `<b class="tick">${on ? '✓' : ''}</b>` : ''}</div>`;
};

/** A look at a new hero before paying for them. */
function hirePreview(camp, id) {
  const cls = CLASSES[id];
  const s = heroStats({ cls: id, level: 1 }, camp.buildings);
  return `<div class="card-item on hire"><div class="badge" style="background:${cls.color}">${classIcon(id)}</div>
    <div class="info"><b>${cls.name}</b> <small>joins at level 1 · HP ${s.maxHp}</small>${heroDetails(s)}
      <div class="row"><button type="button" class="primary" data-act="recruit" data-cls="${id}" ${camp.res.gold < RECRUIT_COST ? 'disabled' : ''}>Hire for ${amount('gold', RECRUIT_COST)}</button>
      <button type="button" data-act="preview" data-cls="">Cancel</button></div></div></div>`;
}

function partyTab(camp, ui) {
  const room = camp.heroes.length < camp.rosterLimit;
  const recruit = room
    ? `<p class="dim">Room for ${camp.rosterLimit - camp.heroes.length} more at the tavern. Recruiting costs ${amount('gold', RECRUIT_COST)}. Pick a class to see it first.</p>
      <div class="recruits">${Object.entries(CLASSES).map(([id, c]) => `<button type="button" class="class ${ui.hire === id ? 'on' : ''}" data-act="preview" data-cls="${id}">${classIcon(id, c.color)} ${c.name}</button>`).join('')}</div>
      ${ui.hire ? hirePreview(camp, ui.hire) : ''}`
    : `<p class="dim">The tavern is full (${camp.heroes.length} heroes). Upgrade it for more room.</p>`;
  return camp.heroes.map((h) => heroCard(camp, h, ui, false)).join('') + recruit;
}

function townTab(camp) {
  return Object.entries(BUILDINGS).map(([id, def]) => {
    const lv = camp.buildings[id];
    const maxed = lv >= def.max;
    const c = camp.costOf(id);
    const pips = '●'.repeat(lv) + '○'.repeat(def.max - lv);
    return `<div class="card-item"><div class="info"><b>${def.name}</b> <span class="pips">${pips}</span><br><small>${def.info}</small></div>
      <button data-act="build" data-id="${id}" ${maxed || !camp.canAfford(c) ? 'disabled' : ''}>${maxed ? 'Done' : `${lv ? 'Upgrade' : 'Build'}<br><small>${cost(c)}</small>`}</button></div>`;
  }).join('') + `<p class="dim">Each day the town earns ${cost(Object.fromEntries(Object.entries(camp.income()).filter(([, n]) => n)))}.</p>`;
}

const READY = {
  ready: ['ready', 'Party ready'], low: ['low', 'Party under-levelled'], few: ['low', 'Bring more heroes'], hurt: ['low', 'Party is hurt: rest first'], none: ['low', 'No heroes picked'], locked: ['', 'Locked'],
};

function questTab(camp, ui) {
  const chips = camp.heroes.map((h) => heroCard(camp, h, ui, true)).join('');
  // the place tapped on the map comes first
  const sites = Object.entries(DUNGEONS).sort(([a], [b]) => (b === ui.site) - (a === ui.site)).map(([id, d]) => {
    const open = camp.unlocked(id);
    const foes = [...new Set(d.rooms.flat())].map((k) => MONSTERS[k].name).join(', ');
    const [tone, text] = READY[camp.readiness(id, ui.party)];
    const loot = Object.entries(d.loot).map(([r, n]) => amount(r, camp.cleared[id] ? Math.floor(n / 2) : n)).join(' ');
    return `<div class="card-item ${open ? '' : 'locked'} ${ui.site === id ? 'on' : ''}"><div class="info"><b>${d.name}</b> ${camp.cleared[id] ? '<span class="lvl">cleared</span>' : ''}<br>
      <span class="tag">Lv ${d.level}+ recommended</span> <span class="tag ${tone}">${text}</span><br>
      <small>${open ? `${d.rooms.length} rooms · ${foes} · bonus ${loot}` : `🔒 Clear the ${DUNGEONS[d.needs].name} to unlock`}</small></div>
      <button data-act="enter" data-dungeon="${id}" class="primary" ${open && ui.party.size ? '' : 'disabled'}>Enter</button></div>`;
  }).join('');
  return `${sites}<p class="dim">${ui.view && !ui.view.leader ? 'The leader picks who goes and where.' : `Your party: pick up to ${camp.partySize} heroes (${ui.party.size} chosen).`}</p>${chips}`;
}

export function basePanel(camp, ui) {
  const tabs = [['party', 'Heroes'], ['town', 'Town'], ['quests', 'Quests']];
  const body = ui.tab === 'town' ? townTab(camp) : ui.tab === 'quests' ? questTab(camp, ui) : partyTab(camp, ui);
  // how many places are open and not yet cleared, and whether the party is up to any of them
  const waiting = Object.keys(DUNGEONS).filter((id) => camp.unlocked(id) && !camp.cleared[id]);
  const ready = waiting.some((id) => camp.readiness(id, ui.party) === 'ready');
  const badge = waiting.length
    ? ` <span class="count ${ready ? '' : 'low'}" title="${ready ? 'A quest is waiting' : 'A quest is waiting, but your party is not up to it yet'}">${ready ? waiting.length : '!'}</span>` : '';
  return `<div class="tabs"><div class="views">${tabs.map(([id, name]) => `<button data-act="tab" data-tab="${id}" class="${ui.tab === id ? 'on' : ''}">${name}${id === 'quests' ? badge : ''}</button>`).join('')}</div>
    <button type="button" class="rest" data-act="rest" title="An action: a day passes, heroes heal and the town pays out">⏳ Rest a day</button></div>${body}`;
}

export function battlePanel(camp, ui) {
  const b = camp.battle;
  const u = b.cur;
  const v = ui.view;
  const mine = u.team === 'hero' && (!v || v.turn === v.seat);
  const player = v && u.team === 'hero' ? v.seats[v.turn] : null;
  const sp = u.special;
  const hint = !mine ? (player ? `Waiting for ${esc(player.name || 'a friend')}${player.type === 'human' && !player.here ? ' (away: the computer is playing)' : ''}…` : `${esc(u.name)} is acting…`)
    : ui.mode === 'attack' ? `${esc(u.atk.name)}: tap an enemy with a red crosshair.`
    : ui.mode === 'special' ? `${esc(sp.name)}: ${sp.kind === 'area' ? 'tap a square' : sp.kind === 'heal' ? 'tap an ally' : 'tap an enemy'}.`
      : u.acted ? 'Move if you like, then end your turn.' : 'Tap a blue square to move, or a red enemy to attack. A dashed outline means move closer first.';
  const who = `<b>${esc(u.name)}</b> <small>${esc(u.team === 'hero' ? CLASSES[u.kind].name : MONSTERS[u.kind].name)} · HP ${u.hp}/${u.maxHp} · Armour ${u.ac}${mine ? ` · Moves ${u.movesLeft} · ${u.acted ? 'Action used' : 'Action ready'}` : ''}</small>`;
  const dmg = mine ? `${u.atk.dice}${u.dmgBonus ? `+${u.dmgBonus}` : ''}` : '';
  const controls = `<button type="button" data-act="auto" class="${ui.auto ? 'on' : ''}">Auto</button><button type="button" data-act="retreat" class="warn">Retreat</button>`;
  const buttons = mine
    ? `<div class="group"><small>${u.acted ? 'Action used' : 'Action (pick one)'}</small><div class="row">
        <button type="button" data-act="attack" class="weapon ${ui.mode === 'attack' ? 'on' : ''}" ${u.acted ? 'disabled' : ''}>⚔ ${u.atk.name} <small>+${u.atk.bonus} (${dmg})</small></button>
        <button type="button" data-act="special" class="${ui.mode === 'special' ? 'on' : ''}" ${u.acted || u.uses <= 0 ? 'disabled' : ''} title="${esc(specialText(sp, u.atk, u.dmgBonus))}">${sp.name} (${u.uses})</button>
        <button type="button" data-act="dash" ${u.acted ? 'disabled' : ''}>Dash</button></div></div>
      <div class="group turn"><div class="row"><button type="button" data-act="end" class="primary">End turn</button>${controls}</div></div>`
    : `<div class="group turn"><div class="row">${controls}</div></div>`;
  const about = mine && sp ? `<small class="about"><b>${esc(sp.name)}:</b> ${esc(specialText(sp, u.atk, u.dmgBonus))}</small>` : '';
  const log = b.log.slice(-4).map((l) => `<div>${esc(l)}</div>`).join('');
  const turn = v && mine ? '<b>Your turn.</b> ' : '';
  return `<div>${who}</div><div class="hint">${turn}${hint}</div>${buttons}${about}<div class="log">${log}</div>`;
}

export function orderStrip(camp) {
  const b = camp.battle;
  if (!b) return '';
  return b.order.map((id, i) => {
    const u = b.unit(id);
    const bg = u.team === 'hero' ? CLASSES[u.kind].color : '#a33b3b';
    const about = `${u.name}: ${u.down ? 'down' : `HP ${u.hp}/${u.maxHp}`}`;
    return `<i class="${i === b.turn && !b.over ? 'cur' : ''} ${u.down ? 'off' : ''} ${u.team === 'monster' ? 'foe' : ''}" style="background:${bg}" data-act="spot" data-id="${u.id}" title="${esc(about)}">${u.team === 'hero' ? classIcon(u.kind) : `${u.letter}${u.num || ''}`}</i>`;
  }).join('');
}

export function dialog(camp) {
  const run = camp.run;
  if (camp.phase === 'cleared') {
    const hurt = camp.heroes.filter((h) => run.party.includes(h.id)).map((h) => `${esc(h.name)} ${h.hp}/${camp.stats(h).maxHp}`).join(' · ');
    return `<h2>Room cleared!</h2><p>Everyone earns experience.</p>
      ${run.levelUps.length ? `<p class="lvl">${run.levelUps.map(esc).join('<br>')}</p>` : ''}
      <p class="small">${hurt}</p>
      <div class="col"><button class="primary" data-act="continue">Press on to room ${run.room + 1}</button><button data-act="leave">Leave with the loot so far</button></div>`;
  }
  if (camp.phase === 'summary') {
    const title = run.result === 'cleared' ? `${DUNGEONS[run.dungeon].name} cleared!` : run.result === 'defeated' ? 'Beaten back' : 'You withdrew';
    const loot = Object.entries(run.loot).filter(([, n]) => n).map(([r, n]) => `<span>${ICON[r]} ${n}</span>`).join('') || '<span>No loot</span>';
    return `<h2>${title}</h2><div class="loot">${loot}</div>
      ${run.levelUps.length ? `<p class="lvl">${run.levelUps.map(esc).join('<br>')}</p>` : ''}
      ${camp.won && run.result === 'cleared' ? '<p><b>Every dungeon is cleared. You win!</b></p><p class="small">You can keep playing.</p>' : ''}
      <div class="col"><button class="primary" data-act="done">Back to town</button></div>`;
  }
  return '';
}
