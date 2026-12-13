// The text and buttons around the picture: the top bar, the panel below it, and the pop-ups.
// These only build HTML from the game; main.js listens for the taps (every button has a data-act).
import { CLASSES, MONSTERS, BUILDINGS, DUNGEONS, LEVEL_XP, RECRUIT_COST } from '../data.js';

const ICON = { gold: '🪙', timber: '🪵', iron: '🔩' };
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const cost = (c) => Object.entries(c).map(([r, n]) => `${n}${ICON[r]}`).join(' ');

export function topBar(camp) {
  const inc = camp.income();
  return `<div class="res">
      <span>${ICON.gold} ${camp.res.gold}</span><span>${ICON.timber} ${camp.res.timber}</span><span>${ICON.iron} ${camp.res.iron}</span>
      <span><small>Day</small> ${camp.day}</span>
    </div>
    <button data-act="menu" type="button">Menu</button>`
    + (camp.phase === 'base' ? `<span hidden>${inc.gold}</span>` : '');
}

const heroCard = (camp, h, ui, pick) => {
  const s = camp.stats(h);
  const next = LEVEL_XP[h.level];
  const xp = next ? `XP ${h.xp}/${next}` : 'Top level';
  const on = ui.party.has(h.id);
  return `<div class="card-item ${pick && on ? 'on' : ''}" ${pick ? `data-act="pick" data-id="${h.id}"` : ''}>
    <div class="badge" style="background:${CLASSES[h.cls].color}">${CLASSES[h.cls].letter}</div>
    <div class="info"><b>${esc(h.name)}</b> <small>${CLASSES[h.cls].name}, level ${h.level} · ${xp}</small>
      <div class="bar"><i style="width:${Math.round(100 * h.hp / s.maxHp)}%"></i></div>
      <small>HP ${h.hp}/${s.maxHp} · Armour ${s.ac} · ${s.atk.name} +${s.atk.bonus} (${s.atk.dice}${s.dmgBonus ? `+${s.dmgBonus}` : ''}) · ${s.special.name} ×${s.special.uses}</small></div>
    ${pick ? `<b>${on ? '✓' : ''}</b>` : ''}</div>`;
};

function partyTab(camp, ui) {
  const recruit = camp.heroes.length < camp.rosterLimit
    ? `<p class="dim">Room for ${camp.rosterLimit - camp.heroes.length} more at the tavern. Recruiting costs ${RECRUIT_COST} ${ICON.gold}.</p><div class="row">${Object.entries(CLASSES).map(([id, c]) => `<button data-act="recruit" data-cls="${id}" ${camp.res.gold < RECRUIT_COST ? 'disabled' : ''}>${c.name}</button>`).join('')}</div>`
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

function questTab(camp, ui) {
  const chips = camp.heroes.map((h) => heroCard(camp, h, ui, true)).join('');
  const sites = Object.entries(DUNGEONS).map(([id, d]) => {
    const open = camp.unlocked(id);
    const foes = [...new Set(d.rooms.flat())].map((k) => MONSTERS[k].name).join(', ');
    return `<div class="card-item ${open ? '' : 'locked'} ${ui.site === id ? 'on' : ''}"><div class="info"><b>${d.name}</b> ${camp.cleared[id] ? '<span class="lvl">cleared</span>' : ''}<br>
      <small>${open ? `${d.rooms.length} rooms · ${foes}` : `Clear the ${DUNGEONS[d.needs].name} first`}</small></div>
      <button data-act="enter" data-dungeon="${id}" class="primary" ${open && ui.party.size ? '' : 'disabled'}>Enter</button></div>`;
  }).join('');
  return `<p class="dim">Pick up to 4 heroes (${ui.party.size} chosen), then choose where to go.</p>${chips}${sites}`;
}

export function basePanel(camp, ui) {
  const tabs = [['party', 'Heroes'], ['town', 'Town'], ['quests', 'Quests']];
  const body = ui.tab === 'town' ? townTab(camp) : ui.tab === 'quests' ? questTab(camp, ui) : partyTab(camp, ui);
  return `<div class="tabs">${tabs.map(([id, name]) => `<button data-act="tab" data-tab="${id}" class="${ui.tab === id ? 'on' : ''}">${name}</button>`).join('')}
    <button class="rest" data-act="rest">Rest a day</button></div>${body}`;
}

export function battlePanel(camp, ui) {
  const b = camp.battle;
  const u = b.cur;
  const mine = u.team === 'hero';
  const sp = u.special;
  const hint = !mine ? `${esc(u.name)} is acting…`
    : ui.mode === 'special' ? `${esc(sp.name)}: ${sp.kind === 'area' ? 'tap a square' : sp.kind === 'heal' ? 'tap an ally' : 'tap an enemy'}.`
      : u.acted ? 'Move if you like, then end your turn.' : 'Tap a blue square to move, or an enemy to attack.';
  const who = `<b>${esc(u.name)}</b> <small>${esc(u.team === 'hero' ? CLASSES[u.kind].name : MONSTERS[u.kind].name)} · HP ${u.hp}/${u.maxHp} · Armour ${u.ac}${mine ? ` · Moves ${u.movesLeft} · ${u.acted ? 'Action used' : 'Action ready'}` : ''}</small>`;
  const buttons = mine
    ? `<div class="row">
        <button data-act="special" class="${ui.mode === 'special' ? 'on' : ''}" ${u.acted || u.uses <= 0 ? 'disabled' : ''} title="${esc(sp.info)}">${sp.name} (${u.uses})</button>
        <button data-act="dash" ${u.acted ? 'disabled' : ''}>Dash</button>
        <button data-act="end" class="primary">End turn</button>
        <button data-act="auto" class="${ui.auto ? 'on' : ''}">Auto</button>
        <button data-act="retreat" class="warn">Retreat</button></div>`
    : `<div class="row"><button data-act="auto" class="${ui.auto ? 'on' : ''}">Auto</button><button data-act="retreat" class="warn">Retreat</button></div>`;
  const log = b.log.slice(-4).map((l) => `<div>${esc(l)}</div>`).join('');
  return `<div>${who}</div><div class="hint">${hint}</div>${buttons}<div class="log">${log}</div>`;
}

export function orderStrip(camp) {
  const b = camp.battle;
  if (!b) return '';
  return b.order.map((id, i) => {
    const u = b.unit(id);
    const bg = u.team === 'hero' ? CLASSES[u.kind].color : '#a33b3b';
    return `<i class="${i === b.turn && !b.over ? 'cur' : ''} ${u.down ? 'off' : ''} ${u.team === 'monster' ? 'foe' : ''}" style="background:${bg}" title="${esc(u.name)}">${u.letter}</i>`;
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
