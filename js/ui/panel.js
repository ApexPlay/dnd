// The text and buttons around the picture: the top bar, the panel below it, and the pop-ups.
// These only build HTML from the game; main.js listens for the taps (every button has a data-act).
import { CLASSES, MONSTERS, BUILDINGS, DUNGEONS, LEVEL_XP, RECRUIT_COST } from '../data.js';
import { heroStats } from '../sim/stats.js';
import { classIcon, foeIcon, icon } from './icons.js';

export const RESOURCE_NAMES = { gold: 'Gold', timber: 'Timber', iron: 'Iron' };
const FOE_COLOR = '#b5584a';
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const amount = (r, n) => `<span class="amt" title="${RESOURCE_NAMES[r]}">${icon(r)}${n}</span>`;
const paid = (r, n) => `<span title="${RESOURCE_NAMES[r]}">${n} ${icon(r)}</span>`;
const percent = (hp, max) => Math.max(0, Math.min(100, Math.round(100 * hp / max)));
const bar = (hp, max) => {
  const p = percent(hp, max);
  return `<div class="bar${p <= 25 ? ' low' : p <= 50 ? ' mid' : ''}"><i style="width:${p}%"></i></div>`;
};
const health = (hp, max) => `<div class="hp">${bar(hp, max)}<b>${hp}/${max}</b></div>`;
const damage = (atk, bonus) => `${atk.dice}${bonus ? `+${bonus}` : ''}`;
const weaponIcon = (cls, atk) => (cls === 'wizard' || cls === 'darkmage' ? 'staff' : atk.range > 1 ? 'bow' : 'sword');

export function topBar(camp) {
  const menu = `<button type="button" class="iconbtn" data-act="menu" aria-label="Menu">${icon('menu')}<span>Menu</span></button>`;
  if (camp.battle && camp.run) {
    const d = DUNGEONS[camp.run.dungeon];
    const room = `Room ${camp.run.room + 1} of ${d.rooms.length}`;
    const pips = d.rooms.map((_, i) => `<i class="${i < camp.run.room ? 'done' : i === camp.run.room ? 'now' : ''}"></i>`).join('');
    return `<div class="where"><b>${d.name}</b><span class="rooms" aria-label="${room}">${pips}</span><small>${room}</small></div>${menu}`;
  }
  const inc = camp.income();
  const stat = (kind, tip, inside) => `<button type="button" class="stat ${kind}" data-act="info" data-info="${tip}" title="${tip}" aria-label="${tip}">${inside}</button>`;
  const res = Object.entries(RESOURCE_NAMES).map(([r, name]) =>
    stat(r, `${name}: you have ${camp.res[r]}, and the town earns ${inc[r]} a day.`,
      `${icon(r)}<b>${camp.res[r]}</b>${inc[r] ? `<small>+${inc[r]}</small>` : ''}`)).join('');
  const day = 'A day passes when you rest or come back from a dungeon. The town pays out each day.';
  return `<div class="res">${res}${stat('day', day, `${icon('day')}<b>Day ${camp.day}</b>`)}</div>${menu}`;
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
  return `<dl class="details">
    <dt>${s.atk.name}</dt><dd>d20+${s.atk.bonus} to hit, ${damage(s.atk, s.dmgBonus)} damage, ${s.atk.range > 1 ? `range ${s.atk.range}` : 'melee'}.${s.atk.sneak ? ` Sneak attack +${s.atk.sneak} when an ally is next to the target.` : ''}</dd>
    <dt>${s.special.name} ×${s.special.uses}</dt><dd>${specialText(s.special, s.atk, s.dmgBonus)} Uses refill every room.</dd>
    <dt>Armour ${s.ac}</dt><dd>An attack has to total ${s.ac} or more to hit. A natural 20 always hits.</dd>
    <dt>Moves ${s.speed}</dt><dd>Squares each turn. Initiative +${s.init}.</dd>
  </dl>`;
}

const ownerTag = (ui, h) => {
  const owner = ui.view && ui.view.owner(h.id);
  return owner ? `<span class="tag">${esc(owner)}</span>` : '';
};

function heroCard(camp, h, ui) {
  const s = camp.stats(h);
  const cls = CLASSES[h.cls];
  const next = LEVEL_XP[h.level];
  const open = ui.open === h.id;
  return `<article class="hero${open ? ' open' : ''}" style="--c:${cls.color}">
    <div class="face" title="${cls.name}">${classIcon(h.cls)}<b class="lv" title="Level ${h.level}">${h.level}</b></div>
    <div class="info"><h3>${esc(h.name)}</h3> ${ownerTag(ui, h)}<p class="sub">${cls.name} · ${next ? `${h.xp}/${next} XP` : 'Top level'}</p>
      ${health(h.hp, s.maxHp)}</div>
    <button type="button" class="more" data-act="details" data-id="${h.id}" aria-expanded="${open}" aria-label="Details for ${esc(h.name)}">${icon('chevron')}</button>
    <p class="line"><span title="Armour">${icon('shield')}${s.ac}</span><span title="${s.atk.name}">${icon('sword')}+${s.atk.bonus} · ${damage(s.atk, s.dmgBonus)}</span><span title="Limited uses, refilled every room">${icon('spark')}${s.special.name} ×${s.special.uses}</span></p>
    ${open ? heroDetails(s) : ''}
  </article>`;
}

/** A look at a new hero before paying for them. */
function hirePreview(camp, id) {
  const cls = CLASSES[id];
  const s = heroStats({ cls: id, level: 1 }, camp.buildings);
  return `<article class="hire paper"><b>${cls.name}</b> <small>joins at level 1 · HP ${s.maxHp}</small>${heroDetails(s)}
    <div class="btnrow"><button type="button" class="primary" data-act="recruit" data-cls="${id}" ${camp.res.gold < RECRUIT_COST ? 'disabled' : ''}>Hire for ${paid('gold', RECRUIT_COST)}</button>
    <button type="button" data-act="preview" data-cls="">Cancel</button></div></article>`;
}

function partyTab(camp, ui) {
  const free = camp.rosterLimit - camp.heroes.length;
  const classes = Object.entries(CLASSES).map(([id, c]) =>
    `<button type="button" class="class${ui.hire === id ? ' on' : ''}" data-act="preview" data-cls="${id}" style="--c:${c.color}"><span class="face">${classIcon(id)}</span>${c.name}</button>`).join('');
  const hiring = free > 0
    ? `<h2>Hire a hero <small>${free} ${free === 1 ? 'room' : 'rooms'} free · ${RECRUIT_COST} gold each</small></h2>
      <div class="classes">${classes}</div>${ui.hire ? hirePreview(camp, ui.hire) : ''}`
    : `<p class="dim">The tavern is full (${camp.heroes.length} heroes). Upgrade it for more room.</p>`;
  return `<div class="cards">${camp.heroes.map((h) => heroCard(camp, h, ui)).join('')}</div><section class="hiring">${hiring}</section>`;
}

function townTab(camp) {
  const cards = Object.entries(BUILDINGS).map(([id, def]) => {
    const lv = camp.buildings[id];
    const maxed = lv >= def.max;
    const c = camp.costOf(id);
    const short = !maxed && !camp.canAfford(c);
    const pips = Array.from({ length: def.max }, (_, i) => `<i class="${i < lv ? 'on' : ''}"></i>`).join('');
    const action = maxed ? '<div class="maxed">Complete</div>'
      : `<button type="button" data-act="build" data-id="${id}" ${short ? 'disabled' : ''}><b>${lv ? 'Upgrade' : 'Build'}</b><span class="cost">${Object.entries(c).map(([r, n]) =>
        `<span class="${camp.res[r] < n ? 'no' : ''}" title="${RESOURCE_NAMES[r]}">${icon(r)}${n}</span>`).join('')}</span></button>`;
    return `<article class="build${maxed ? ' maxed' : ''}${short ? ' short' : ''}"><div class="pic">${icon(id)}</div>
      <div class="info"><h3>${def.name}</h3> <span class="pips" aria-label="Level ${lv} of ${def.max}">${pips}</span><p class="sub">${def.info}</p></div>
      ${action}</article>`;
  }).join('');
  return `<div class="cards">${cards}</div>`;
}

const READY = {
  ready: ['ready', 'Party ready'], low: ['low', 'Party under-levelled'], few: ['low', 'Bring more heroes'], hurt: ['low', 'Party is hurt: rest first'], none: ['low', 'No heroes picked'], locked: ['', 'Locked'],
};

function chip(camp, h, ui) {
  const s = camp.stats(h);
  const cls = CLASSES[h.cls];
  const on = ui.party.has(h.id);
  return `<button type="button" class="chip${on ? ' on' : ''}${h.hp < s.maxHp ? ' hurt' : ''}" data-act="pick" data-id="${h.id}" aria-pressed="${on}" style="--c:${cls.color}" title="${esc(h.name)}: ${cls.name}, HP ${h.hp}/${s.maxHp}">
    <span class="face">${classIcon(h.cls)}<b class="lv">${h.level}</b></span><span>${esc(h.name)}</span>${ownerTag(ui, h)}${bar(h.hp, s.maxHp)}</button>`;
}

function questCard(camp, ui, id, d) {
  const on = ui.site === id ? ' on' : '';
  if (!camp.unlocked(id)) {
    return `<article class="quest locked${on}" data-site="${id}">${icon('lock')} <span>${d.name}: clear the ${DUNGEONS[d.needs].name} first</span></article>`;
  }
  const cleared = !!camp.cleared[id];
  const [tone, text] = cleared ? ['ready', 'Cleared'] : READY[camp.readiness(id, ui.party)];
  const foes = [...new Set(d.rooms.flat())].map((k) => MONSTERS[k].name).join(', ');
  const loot = Object.entries(d.loot).map(([r, n]) => amount(r, cleared ? Math.floor(n / 2) : n)).join(' ');
  return `<article class="quest${cleared ? ' cleared' : ''}${on}" data-site="${id}"><h3>${d.name}</h3><span class="tag ${tone}">${text}</span>
    <p class="sub">Level ${d.level} · ${d.rooms.length} rooms · ${foes}</p>
    <p class="reward">Reward ${loot}</p>
    <button type="button" class="primary" data-act="enter" data-dungeon="${id}" ${ui.party.size ? '' : 'disabled'}>Enter</button></article>`;
}

function questTab(camp, ui) {
  const note = ui.view && !ui.view.leader ? 'The leader picks who goes and where.' : `${ui.party.size} of ${camp.partySize}`;
  // the place tapped on the map comes first, then what is open, then what is not
  const rank = (id) => (id === ui.site ? 0 : camp.unlocked(id) ? 1 : 2);
  const sites = Object.entries(DUNGEONS).sort(([a], [b]) => rank(a) - rank(b))
    .map(([id, d]) => questCard(camp, ui, id, d)).join('');
  return `<section class="picker"><h2>Your party <small>${note}</small></h2>
    <div class="chips">${camp.heroes.map((h) => chip(camp, h, ui)).join('')}</div></section><div class="cards">${sites}</div>`;
}

export function basePanel(camp, ui) {
  const tabs = [['party', 'Heroes'], ['town', 'Town'], ['quests', 'Quests']];
  const body = ui.tab === 'town' ? townTab(camp) : ui.tab === 'quests' ? questTab(camp, ui) : partyTab(camp, ui);
  // how many places are open and not yet cleared, and whether the party is up to any of them
  const waiting = Object.keys(DUNGEONS).filter((id) => camp.unlocked(id) && !camp.cleared[id]);
  const ready = waiting.some((id) => camp.readiness(id, ui.party) === 'ready');
  const badge = waiting.length
    ? ` <span class="count ${ready ? '' : 'low'}" title="${ready ? 'A quest is waiting' : 'A quest is waiting, but your party is not up to it yet'}">${ready ? waiting.length : '!'}</span>` : '';
  const pays = Object.entries(camp.income()).filter(([, n]) => n).map(([r, n]) => paid(r, n)).join(' ');
  return `<nav class="tabs">${tabs.map(([id, name]) => `<button type="button" data-act="tab" data-tab="${id}" class="${ui.tab === id ? 'on' : ''}" aria-pressed="${ui.tab === id}">${name}${id === 'quests' ? badge : ''}</button>`).join('')}</nav>
    <div class="body">${body}</div>
    <div class="campbar"><div><b>Rest a day</b><small>Everyone heals ${camp.buildings.temple ? 'fully' : 'half'}${pays ? ` · town pays ${pays}` : ''}</small></div>
      <button type="button" data-act="rest" title="An action: a day passes, heroes heal and the town pays out">${icon('rest')}<span>Rest</span></button></div>`;
}

export function battlePanel(camp, ui) {
  const b = camp.battle;
  const u = b.cur;
  const v = ui.view;
  const hero = u.team === 'hero';
  const passing = !v && !!ui.dmHere; // one device plays both sides
  const mine = v ? v.turn >= 0 && v.turn === v.seat : hero || passing;
  const player = v ? v.seats[v.turn] : null; // none when the computer is playing the monsters
  const sp = u.special;
  const full = sp && sp.kind === 'selfheal' && u.hp >= u.maxHp; // nothing for Second Wind to mend
  const hint = !mine ? (player ? `Waiting for ${esc(player.name || 'a friend')}${player.dm ? ', the Dungeon Master' : ''}${player.type === 'human' && !player.here ? ' (away: the computer is playing)' : ''}…` : `${esc(u.name)} is acting…`)
    : ui.mode === 'attack' ? (hero ? `${esc(u.atk.name)}: tap an enemy with a red crosshair.` : 'Tap a hero with a red crosshair.')
    : ui.mode === 'special' ? `${esc(sp.name)}: ${sp.kind === 'area' ? 'tap a square' : sp.kind === 'heal' ? 'tap an ally' : 'tap an enemy'}.`
      : u.acted ? 'Move if you like, then end your turn.' : `Tap a dotted square to move, or a red ${hero ? 'enemy' : 'hero'} to attack. A dashed outline means move closer first.`;
  const left = mine
    ? `<div class="left"><span title="Moves left"><b>${u.movesLeft}</b>moves</span><span class="${u.acted ? 'used' : ''}" title="${u.acted ? 'Action used' : 'Action ready'}"><b>${u.acted ? 0 : 1}</b>action</span></div>` : '';
  const head = `<section class="turn" style="--c:${hero ? CLASSES[u.kind].color : FOE_COLOR}"><div class="face">${hero ? classIcon(u.kind) : foeIcon(u.kind)}</div>
    <div class="info"><h2>${esc(u.name)}</h2>${health(u.hp, u.maxHp)}</div>${left}</section>`;
  const turn = passing ? `<b>${hero ? 'Heroes’' : 'Dungeon Master’s'} turn.</b> ` : v && mine ? '<b>Your turn.</b> ' : '';
  const auto = passing ? '<button type="button" data-act="auto" title="The computer plays this turn">Auto</button>'
    : `<button type="button" data-act="auto" class="${ui.auto ? 'on' : ''}" aria-pressed="${ui.auto}">Auto</button>`;
  // monsters have no special move; the whelp alone has a second attack, used from a distance
  const special = sp
    ? `<button type="button" data-act="special" class="act${ui.mode === 'special' ? ' on' : ''}" ${u.acted || u.uses <= 0 || full ? 'disabled' : ''} title="${esc(full ? 'Already at full health.' : specialText(sp, u.atk, u.dmgBonus))}">${icon('spark')}<b>${sp.name}</b><small>${full && u.uses > 0 ? 'HP is full' : `${u.uses} left`}</small></button>` : '';
  const about = sp ? specialText(sp, u.atk, u.dmgBonus)
    : u.ranged ? `${u.ranged.name}: +${u.ranged.bonus} to hit, ${u.ranged.dice} damage, ${squares(u.ranged.range)}. Used when the target is not next to you.` : '';
  const acts = mine
    ? `<div class="acts${sp ? '' : ' two'}">
      <button type="button" data-act="attack" class="act${ui.mode === 'attack' ? ' on' : ''}" ${u.acted ? 'disabled' : ''}>${icon(weaponIcon(u.kind, u.atk))}<b>${u.ranged ? `${u.atk.name} or ${u.ranged.name}` : u.atk.name}</b><small>+${u.atk.bonus} · ${damage(u.atk, u.dmgBonus)}</small></button>
      ${special}
      <button type="button" data-act="dash" class="act" ${u.acted ? 'disabled' : ''}>${icon('dash')}<b>Dash</b><small>Move again</small></button></div>
      ${about ? `<p class="about">${esc(about)}</p>` : ''}` : '';
  const end = mine ? '<button type="button" data-act="end" class="primary">End turn</button>' : '';
  const log = b.log.slice(-30).map((l) => `<div>${esc(l)}</div>`).join('');
  const foes = b.units.filter((o) => o.team !== 'hero' && !o.down).length;
  return `${head}<p class="hint">${turn}${hint}</p>${acts}<div class="turnrow">${end}${auto}</div><div class="log">${log}</div>
    <div class="leave"><span class="round">Round ${b.round} · ${foes} ${foes === 1 ? 'foe' : 'foes'} left</span>${passing && !hero ? '' : `<button type="button" class="quiet" data-act="retreat">${icon('flag')}Retreat</button>`}</div>`;
}

/** Heroes and monsters apart, each side in the order it acts. `who` is playing the current turn. */
export function orderStrip(camp, who) {
  const b = camp.battle;
  if (!b) return '';
  const chip = (id) => {
    const u = b.unit(id);
    const i = b.order.indexOf(id);
    const hero = u.team === 'hero';
    const about = esc(`${u.name}: ${u.down ? 'down' : `HP ${u.hp}/${u.maxHp}`}`);
    const label = hero ? esc(u.name.split(' ')[0]) : `${u.letter}${u.num || ''}`.toUpperCase();
    return `<button type="button" class="turnchip${i === b.turn && !b.over ? ' cur' : ''}${u.down ? ' off' : ''}${hero ? '' : ' foe'}" data-act="spot" data-id="${u.id}" title="${about}" aria-label="${about}" style="--c:${hero ? CLASSES[u.kind].color : FOE_COLOR}">${hero ? classIcon(u.kind) : foeIcon(u.kind)}<b>${label}</b><i class="hpbar"><i style="width:${u.down ? 0 : percent(u.hp, u.maxHp)}%"></i></i></button>`;
  };
  return [['hero', 'Heroes'], ['monster', 'Monsters']].map(([team, name]) => {
    const now = !b.over && b.cur.team === team;
    const label = now && who ? `${name} · ${esc(who)}` : name;
    return `<div class="side ${team === 'hero' ? 'heroes' : 'monsters'}${now ? ' now' : ''}" role="group" aria-label="${now && who ? `${name}, playing now: ${esc(who)}` : name}"><span aria-hidden="true">${label}</span><div>${b.order.filter((id) => b.unit(id).team === team).map(chip).join('')}</div></div>`;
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
    const loot = Object.entries(run.loot).filter(([, n]) => n).map(([r, n]) => amount(r, n)).join('') || '<span>No loot</span>';
    return `<h2>${title}</h2><div class="loot">${loot}</div>
      ${run.levelUps.length ? `<p class="lvl">${run.levelUps.map(esc).join('<br>')}</p>` : ''}
      ${camp.won && run.result === 'cleared' ? '<p><b>Every dungeon is cleared. You win!</b></p><p class="small">You can keep playing.</p>' : ''}
      <div class="col"><button class="primary" data-act="done">Back to town</button></div>`;
  }
  return '';
}
