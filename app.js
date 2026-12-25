/* global Engine, FoodMatch, FOODS, Ideas */
const E = Engine;
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const today = () => iso(new Date());
const yesterday = () => E.shift(today(), -1);
const nice = s => new Date(s + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

let justCleared = ''; // the quest just ticked, so only its own mark animates
const state = { profile: null, days: {}, tab: 'today', date: today(), log: today(), result: null, ideas: null, seed: 0, graph: 'weight' };
let MATCH = FoodMatch.make(FOODS);
// what to call the person's sport on a button
const game = () => ({ football: 'Football', tennis: 'Tennis', martial: 'Practice', other: 'Sport' })[state.profile?.sport] || E.SPORTS[state.profile?.sport]?.[0] || 'Sport';
const plays = () => !!state.profile?.sport && state.profile.sport !== 'none';

// ---------- storage: everything stays in this browser, on this phone ----------
const local = {
  read() { try { return JSON.parse(localStorage.getItem('a90') || '{}'); } catch { return null; } },
  write(path, v) {
    const all = local.read();
    if (!all) return toast('Your saved data could not be read, so nothing was changed. Close the app and open it again.', true);
    all[path] = v;
    try { localStorage.setItem('a90', JSON.stringify(all)); } catch { toast('Not saved. This phone is out of storage for the app.', true); }
  },
};
const save = (path, value) => local.write(path, JSON.parse(JSON.stringify(value)));
// any change to a day can earn or take back a cheat meal
const saveDay = date => { E.settle(state.profile, state.days, date); save(`days/${date}`, state.days[date]); };
const saveProfile = () => save('profile/me', state.profile);
const day = (date = state.date) => state.days[date] || (state.days[date] = {});

async function load() {
  const all = local.read();
  if (!all) throw new Error('unreadable');
  state.profile = all['profile/me'] || null;
  state.days = {};
  for (const [path, v] of Object.entries(all)) if (path.startsWith('days/')) state.days[path.slice(5)] = v;
  ready();
  await window.Season?.load();
}
// after the profile is read or changed: the start date and the person's own foods
function ready() {
  if (!state.profile) return;
  E.setStart(state.profile.start || today());
  MATCH = FoodMatch.make(FOODS);
  (state.profile.meals || []).forEach(m => MATCH.add(ownFood(m)));
}
const ownFood = m => ({ name: m.name, also: [], label: '1 serving', g: 100, kcal: m.kcal, protein: m.protein, units: {}, tags: [], own: true });
const hourOn = (stamp, date) => { const t = new Date(stamp); return iso(t) === date ? t.getHours() + t.getMinutes() / 60 : -1; };
const nowHour = () => hourOn(Date.now(), today());

// ---------- derived ----------
const weights = () => E.weights(state.days);
const weightOn = date => E.weightOn(state.profile, state.days, date);
const targetsFor = date => E.targetsOn(state.profile, state.days, date);
const questsFor = date => E.questsOn(state.profile, state.days, date);
const xpFor = date => E.xpOn(state.profile, state.days, date);
const rankNow = () => E.progress(state.profile, state.days, today()).rank;
const totalXp = () => E.progress(state.profile, state.days, today()).xp;
function streak() {
  let n = 0;
  const d = new Date(today() + 'T12:00:00');
  if (xpFor(iso(d)) < 50) d.setDate(d.getDate() - 1); // today still in progress
  while (state.days[iso(d)] && (xpFor(iso(d)) >= 50 || state.days[iso(d)].shield)) { n++; d.setDate(d.getDate() - 1); }
  return n;
}

// ---------- rewards ----------
const cheatDates = () => Object.keys(state.days).filter(d => state.days[d].cheat);
const badges = () => E.progress(state.profile, state.days, today()).badges;
const cheatsLeft = list => list.filter(b => b.earned && b.reward === 'cheat').length - cheatDates().length;
function rewardsWindow() {
  const list = badges(), left = Math.max(0, cheatsLeft(list)), d = day(today()), t = targetsFor(today());
  const claimed = state.profile.claimed || {}, loot = state.profile.loot || {}, locked = E.penaltyDue(state.profile, state.days, today());
  const row = b => {
    let act = '';
    if (b.reward === 'loot') {
      act = `<input data-loot="${b.id}" id="loot-${b.id}" value="${esc(loot[b.id] || '')}" maxlength="80" placeholder="What will you buy yourself?" aria-label="Reward for ${b.name}">`;
      if (b.earned) act += claimed[b.id] ? `<p class="small soft">Claimed ${nice(claimed[b.id])}. <button class="link" data-unclaim="${b.id}">Undo</button></p>` : locked ? '<p class="small soft">Locked until the penalty quest is done.</p>' : `<button class="primary" data-claim="${b.id}">I bought it</button>`;
    }
    return `<li class="badge ${b.earned ? 'earned' : ''}"><p><b>${b.name}</b> <span class="small soft">${b.reward === 'cheat' ? '+1 cheat day' : 'treat'}</span></p>
      <p class="small soft">${b.how} · <span class="num">${b.earned ? 'Unlocked' : `${b.have}/${b.need}`}</span></p>${act}</li>`;
  };
  const near = [...list.filter(b => b.earned && b.reward === 'loot' && !claimed[b.id]), ...list.filter(b => !b.earned).slice(0, 3)], rest = list.filter(b => !near.includes(b));
  return win('Rewards', `<p><span class="big num">${left}</span> <span class="soft">cheat day${left === 1 ? '' : 's'} banked</span></p>
    ${d.cheat ? '<p class="small">Today is your cheat day. <button class="link" data-act="uncheat">Undo</button></p>'
      : left && !t.travelling && !locked ? '<div class="row"><button class="primary" data-act="cheat">Use a cheat day today</button></div>' : ''}
    <p class="small soft">A cheat day lifts today to maintenance calories, so you can have the thing without undoing the week.${t.travelling ? ' You are already at maintenance while travelling.' : ''}</p>
    <ul class="badges">${near.map(row).join('')}</ul>
    ${rest.length ? `<details id="badges"><summary>All other rewards (${rest.length})</summary><ul>${rest.map(row).join('')}</ul></details>` : ''}`, 'rewards');
}

// ---------- food: read from the list in foods.js, and asked about whenever the list does not know it ----------
const total = k => state.result.items.reduce((a, x) => a + x[k], 0);
function lookup(text) {
  const { items, unknown } = MATCH.parse(text);
  state.result = { query: text.slice(0, 200), items, asks: unknown.map((name, i) => ({ id: `${Date.now()}${i}`, name })) };
  if (!items.length && !unknown.length) { state.result = null; return toast('Type a food first, like "2 eggs and toast".'); }
  render(); $('#result').scrollIntoView({ block: 'start' });
}
const amountOf = x => `${Math.round(x.times * 100) / 100 === 1 ? '' : `${Math.round(x.times * 100) / 100} × `}${x.label}`;
function resize(x, by) {
  const step = x.times + by * 0.5 < 0.5 ? 0.25 : 0.5, times = Math.min(20, Math.max(0.25, Math.round((x.times + by * step) / step) * step));
  Object.assign(x, { times, kcal: Math.round(x.food.kcal * times), protein: Math.round(x.food.protein * times) });
}
// foods typed by hand are kept, so the same words work next time
function remember(typed, kcal, protein) {
  const name = MATCH.nameFor(typed);
  if (!name) return;
  const p = state.profile, same = m => m.name.toLowerCase() === name.toLowerCase();
  p.meals = [{ name, kcal, protein }, ...(p.meals || []).filter(m => !same(m))].slice(0, 200);
  saveProfile(); ready();
}
// one mistyped weight would bend the trend for weeks, so a big jump is asked about
const oddWeight = (w, date) => {
  const usual = E.weightOn(state.profile, state.days, date);
  return w !== null && Math.abs(w - usual) > usual * 0.07 && !confirm(`${w} lb is far from your usual ${usual} lb. Is it right?`);
};
// advice on what to do next, from what has been logged today
function advice() {
  const e = E.eatenOn(state.days, today());
  return e.kcal ? E.nudge(targetsFor(today()), e, nowHour(), Ideas.banned(state.profile)) : '';
}
function addMeal(r) {
  const date = r.date || state.log, d = day(date), id = `${Date.now()}`, at = hourOn(+id, date);
  const meal = { id, ...(at >= 0 ? { at } : {}), name: r.query.slice(0, 80), kcal: r.items.reduce((a, x) => a + x.kcal, 0), protein: Math.round(r.items.reduce((a, x) => a + x.protein, 0)) };
  d.meals = [...(d.meals || []), meal];
  saveDay(date);
  toast(date === today() ? advice() : `Added to ${nice(date)}.`);
}

// ---------- views ----------
// The top picture changes every day, and a tap on it shows the next one. All public domain, tinted by the page's own colors; "field" was drawn for the app.
const ART = ['peak', 'field', 'wave', 'bolt', 'bones', 'crow', 'moon'];
const picked = () => { try { const x = JSON.parse(localStorage.getItem('a90art') || '{}'); return x.date === today() ? +x.by || 0 : 0; } catch { return 0; } };
let artBy = null;
const artNow = () => { artBy ??= picked(); const n = ART.length; return ART[(((E.day(today()) + artBy) % n) + n) % n]; };
const cover = () => {
  const name = artNow(), url = `art/${name}.jpg`;
  if (cover.url !== url) document.body.style.setProperty('--pic', `url(${cover.url = url})`);
  return `<div class="art ${name}"></div>`;
};
const splash = title => `<header class="splash"><h1>${title}</h1></header>`;
// each panel gets the color and icon of its job, from its title: red to fight, gold to eat and win, violet to look back, teal for the rest
const JOBS = [
  [/^(penalty|skip)/i, 'red', 'M12 3l9.5 17h-19zM12 10v4M12 17v.01'],
  [/^boss/i, 'red', 'M5 4l14 14M19 4L5 18M4 15l5 5M20 15l-5 5'],
  [/^special/i, 'violet', 'M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z'],
  [/^(sealed chest|relics)/i, 'gold', 'M4 10a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v9H4zM4 12h16M12 10.5v4'],
  [/groceries|my foods/i, 'gold', 'M3 5h3l2 11h10l2-8H7M10 20v.01M17 20v.01'],
  [/bonus|rewards/i, 'gold', 'M7 4h10v5a5 5 0 0 1-10 0zM7 6H4c0 3 1 4 3 4M17 6h3c0 3-1 4-3 4M12 14v4M8 20h8'],
  [/^calories/i, 'gold', 'M4 18a9 9 0 1 1 16 0M12 15l4-6'],
  [/^what did you eat/i, 'gold', 'M4 20l1-5L16 4l4 4L9 19zM14 6l4 4'],
  [/again/i, 'gold', 'M4 12a8 8 0 0 1 14-5l2 2M20 4v5h-5M20 12a8 8 0 0 1-14 5l-2-2M4 20v-5h5'],
  [/logged/i, 'gold', 'M4 6l1.5 1.5L8 5M4 12l1.5 1.5L8 11M4 18l1.5 1.5L8 17M12 6h8M12 12h8M12 18h8'],
  [/ideas/i, 'gold', 'M9 18h6M10 21h4M8.5 15a6 6 0 1 1 7 0v.5h-7z'],
  [/guide/i, 'gold', 'M12 6c-2-1.5-5-2-8-2v14c3 0 6 .5 8 2 2-1.5 5-2 8-2V4c-3 0-6 .5-8 2zM12 6v14'],
  [/\b(eat|ate)\b|portion|food|macros/i, 'gold', 'M6 3v6a3 3 0 0 0 6 0V3M9 3v18M18 3c-2 2-3 5-3 9h3v9'],
  [/graphs|90 days|waist|review|scans/i, 'violet', 'M3 4v16h18M7 15l4-5 3 3 6-7'],
  [/research|report/i, 'violet', 'M4 5h16v11H10l-5 4v-4H4z'],
  [/training|split|sport|gym/i, 'teal', 'M3 10v4M6 7v10M18 7v10M21 10v4M6 12h12'],
  [/weigh/i, 'teal', 'M4 5h16v15H4zM8 9a6 6 0 0 1 8 0l-3 3h-2z'],
  [/day|travel/i, 'teal', 'M4 5h16v15H4zM8 3v4M16 3v4M4 10h16'],
  [/./, 'teal', 'M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM9 9h6M9 13h6'],
];
const aura = level => {
  const k = 0.74 + level * 0.065;
  return `<svg viewBox="0 0 120 140" aria-hidden="true"><filter id="fray" x="-40%" y="-40%" width="180%" height="180%"><feTurbulence type="fractalNoise" baseFrequency=".06 .03" numOctaves="3" seed="3"/><feDisplacementMap in="SourceGraphic" scale="26"/></filter>
  <g transform="translate(60 130) scale(${k}) translate(-60 -130)" filter="url(#fray)">
  <g class="f"><path fill="oklch(52% .17 33)" d="M60 0C70 34 96 36 92 66C106 58 108 44 106 36C128 76 112 134 60 134S-6 82 20 42C20 64 32 72 38 72C26 38 54 28 60 0Z"/></g>
  <g class="f"><path fill="oklch(15% .012 220)" d="M60 30C66 56 88 62 86 88C94 84 96 76 96 70C110 100 96 132 60 132S16 104 32 74C34 90 40 96 46 96C38 72 58 60 60 30Z"/></g></g></svg>`;
};
const icon = path => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`;
const win = (title, body, id) => {
  const [, ink, path] = JOBS.find(([re]) => re.test(title));
  return `<section class="win ${ink}" ${id ? `id="${id}"` : ''}><h2>${icon(path)}${title}</h2>${body}</section>`;
};
const dayTypes = (date, now, list) => `<div class="seg" role="group" aria-label="Kind of day">${list.map(([k, label]) => `<button data-type="${k}" ${date ? `data-date="${date}"` : ''} class="${now === k ? 'on' : ''}" aria-pressed="${now === k}">${label}</button>`).join('')}</div>`;
// what is left of the day's calories and protein, the two numbers everything else hangs on
function fuel(date) {
  const t = targetsFor(date), e = E.eatenOn(state.days, date), left = t.kcal - e.kcal, need = t.protein - e.protein, pct = (a, b) => Math.min(100, Math.round(a / b * 100));
  return `<div class="fuel num"><div class="${left < 0 ? 'over' : ''}"><p><span class="big">${Math.abs(left)}</span> <span class="soft">${left < 0 ? 'over' : 'left'}</span></p>
      <div class="bar ${left < 0 ? 'over' : ''}"><i style="width:${pct(e.kcal, t.kcal)}%"></i></div><p class="small soft">${e.kcal} of ${t.kcal} cal</p></div>
    <div style="--c:var(--ink)"><p><span class="mid">${need > 0 ? `${need} g` : 'Done'}</span>${need > 0 ? ' <span class="soft">left</span>' : ''}</p>
      <div class="bar"><i style="width:${pct(e.protein, t.protein)}%"></i></div><p class="small soft">${e.protein} of ${t.protein} protein</p></div></div>`;
}
// protein catch-up on Today: one tap counts a food this person already eats; every option fits the calories left
const catchUpList = () => E.catchUp(state.profile, state.days, today(), nowHour(), targetsFor(today()));
function catchUpBlock() {
  const c = catchUpList();
  if (!c.list.length) return '';
  return `<div style="margin-top:12px"><p class="small" style="margin:0"><b>Protein catch-up:</b> ${c.short} g to go. Each of these fits the ${c.left} calories you have left.</p><ul>${c.list.map((m, i) => `<li class="line"><span class="label">${esc(m.name)}<br><span class="small soft num">${m.kcal} cal · ${m.protein} g protein${m.kitchen ? ' · in your kitchen' : ''}</span></span><button data-catchup="${i}" aria-label="Count ${esc(m.name)}">Ate it</button></li>`).join('')}</ul></div>`;
}
const exercises = w => { const p = state.profile, own = w !== 'Sport day' || p.sport !== 'soccer' ? E.PROGRAM[w] : [];
  return `<ul class="small">${E.moves(w, p).map((x, i) => `<li class="move"><span>${esc(x)}</span>${own[i] && !/^(Travel|Sport|Recovery)/.test(w) && E.options(own[i], p).length > 1 ? `<button class="link" data-swapmove="${i}" data-w="${esc(w)}" aria-label="Swap ${esc(x)}">Swap</button>` : ''}</li>`).join('')}</ul>`; };

// ---------- Today: one screen. The hero, the next move, today's events, six quests. Detail lives in sheets. ----------
const TILES = {
  weigh: ['Weigh in', 'M4 5h16v15H4zM8 9a6 6 0 0 1 8 0l-3 3h-2z'], trained: ['Train', 'M3 10v4M6 7v10M18 7v10M21 10v4M6 12h12'],
  ate: ['Calories', 'M4 18a9 9 0 1 1 16 0M12 15l4-6'], protein: ['Protein', 'M6 3v6a3 3 0 0 0 6 0V3M9 3v18M18 3c-2 2-3 5-3 9h3v9'],
  veg: ['Vegetables', 'M12 21V9M12 12C7 12 5 9 5 4c5 0 7 3 7 8zM12 15c0-4 2-7 7-7 0 5-2 7-7 7z'],
  creatine: ['Creatine', 'M7 8h10v13H7zM8 4h8v4H8zM10 13h4'], sleep: ['Sleep 7 h', 'M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z'],
};
function tile(q, t, date) {
  const name = q.id === 'trained' ? (t.type === 'rest' ? '8,000 steps' : t.type === 'soccer' ? game() : 'Train') : q.id === 'ate' ? (t.cheat ? 'Cheat day' : `${t.gain ? 'About' : 'Under'} ${t.kcal.toLocaleString('en-US')}`) : q.id === 'protein' ? `${t.protein} g protein` : TILES[q.id][0];
  const sheet = q.id === 'weigh' || q.id === 'sleep' ? 'weigh' : q.id === 'trained' && t.type === 'soccer' && window.Season ? 'match' : '', fixed = q.auto && !sheet;
  return `<button class="tile ${q.done ? 'done' : ''} ${justCleared === q.id ? 'fresh' : ''}" ${sheet ? `data-sheet="${sheet}" ${date === today() ? '' : `data-on="${date}"`}` : fixed ? 'disabled' : `data-quest="${q.id}" data-date="${date}" aria-pressed="${q.done}"`} aria-label="${esc(q.label)}, ${q.done ? 'cleared' : `${q.xp} XP`}">
    ${icon(TILES[q.id][1])}<span><b>${name}</b><small>${q.done ? 'Cleared' : `+${q.xp} XP`}</small></span><svg class="slash" viewBox="0 0 60 40" aria-hidden="true"><polygon points="2,34 58,3 54,11"/><polygon points="14,38 60,16 56,22"/></svg></button>`;
}
// everything extra that is on today, soonest thing to act on first
function eventCards(d, chest) {
  const b = E.bossOn(state.profile, state.days, today()), s = E.specialOn(state.profile, state.days, today()), g = E.eventOn(state.profile, state.days, today()), h = E.horizon(state.profile, state.days, today()), now = nowHour(), out = [];
  if (b) out.push(['boss', 'red', b.glyph, b.name, b.beaten ? 'Beaten' : `${b.left} more XP today beats it`, b.beaten, b.beaten ? 0 : b.left / b.hp]);
  if (s) out.push(['special', 'violet', s.glyph, s.name, s.done ? 'Cleared' : `Today only, +${s.xp} XP`, s.done]);
  if (g) { const open = d.bonus || E.gateOpen(g, now), shut = !d.bonus && g.timed && now >= g.from + E.GATE_HOURS;
    out.push(['bonus', 'gold', '門', open ? g.name : 'Bonus gate', d.bonus ? 'Cleared' : shut ? 'Closed for today' : !open ? `Opens at ${E.clock(g.from)}` : g.timed ? `Closes at ${E.clock(g.from + E.GATE_HOURS)}` : g.meal ? 'Prize: a cheat meal' : `+${g.xp} XP`, !!d.bonus || shut]); }
  if (chest) out.push(['chest', 'gold', chest.open && chest.item ? chest.item.glyph : '箱', chest.open && chest.item ? chest.item.name : 'Sealed chest', chest.open ? 'Opened' : chest.ready ? 'Ready to open' : `${chest.need} more quest${chest.need === 1 ? '' : 's'}`, chest.open]);
  out.push(...(window.Season?.cards() || []), ...(window.Share?.cards() || []));
  out.sort((x, y) => x[5] - y[5]);
  if (h) out.push(['', 'teal', h.glyph, h.boss ? 'A boss is coming' : h.name, h.days === 1 ? 'Tomorrow' : `In ${h.days} days`, false]);
  if (!out.length) return '';
  return `<section aria-label="Today’s events"><div class="deck ${out.length === 1 ? 'one' : ''}" id="deck">${out.map(([sheet, ink, glyph, name, sub, done, hp]) => { const tag = sheet ? 'button' : 'div';
    return `<${tag} class="card ${ink} ${done ? 'done' : ''}" ${sheet ? `data-sheet="${sheet}"` : ''}><span class="mark" lang="ja" aria-hidden="true">${glyph}</span><span><b>${name}</b><small>${sub}</small></span>${hp ? `<i class="hp" style="width:${Math.round(hp * 100)}%"></i>` : ''}</${tag}>`; }).join('')}</div></section>`;
}
// the one thing worth doing now, with the button that does it
function nextUp(d, t, w, list, chest) {
  const g = E.eventOn(state.profile, state.days, today()), s = E.specialOn(state.profile, state.days, today()), e = E.eatenOn(state.days, today()), now = nowHour(), open = id => !list.find(q => q.id === id).done, short = t.protein - e.protein;
  const go = (title, sub, button) => `<section class="next"><div><h2>${title}</h2><p class="small">${sub}</p></div>${button}</section>`;
  if (E.penaltyDue(state.profile, state.days, today())) return '';
  if (chest?.ready && !chest.open) return go('The seal broke', 'Your chest is ready.', '<button class="primary" data-act="chest">Open it</button>');
  if (g?.timed && !d.bonus && E.gateOpen(g, now)) return go('A gate is open', `It closes at ${E.clock(g.from + E.GATE_HOURS)}.`, '<button class="primary" data-sheet="bonus">Enter</button>');
  if (window.Share?.ready()) return go('Send your friends your week', 'You checked in, so your picture is ready.', '<div class="stack"><button class="primary" data-sheet="share">Share</button><button class="link" data-share="skip">Not this week</button></div>');
  if (open('weigh') && now < 12) return go('Step on the scale', 'Ten seconds, before you eat.', '<button class="primary" data-sheet="weigh">Weigh in</button>');
  if (!e.list.length && now >= 11 && !t.ramadan) return go('Log your first meal', `${t.kcal.toLocaleString('en-US')} calories to work with today.`, '<button class="primary" data-tab="food" data-jump="meal">Log food</button>');
  if (s && !s.done && now >= 17) return go(s.name, 'Tonight only.', '<button class="primary" data-sheet="special">See it</button>');
  if (open('trained')) return go(t.type === 'rest' ? 'Get your steps in' : t.type === 'soccer' ? `${game()} day` : `Train: ${esc(w)}`, t.type === 'rest' ? '8,000 steps or a long walk.' : t.type === 'soccer' ? 'Log it when you are done.' : 'Tap to see the plan, then mark it done.', `<button class="primary" data-sheet="${t.type === 'soccer' && window.Season ? 'match' : 'training'}">Open</button>`);
  if (open('protein') && short > 0) return go(`${short} g of protein to go`, 'Your next meal can clear this.', '<button class="primary" data-tab="food" data-jump="meal">Log food</button>');
  if (open('creatine')) return go('Take your creatine', '3 to 5 g, any time today.', '<button class="primary" data-quest="creatine">Took it</button>');
  if (open('veg') && now >= 14) return go('Eat your vegetables', '3 servings of vegetables or fruit today.', '<button class="primary" data-quest="veg">Did it</button>');
  if (open('ate') && now >= 19) return go('Done eating?', t.gain ? 'If you got close to your number, clear it.' : 'If you stayed under your limit, clear it.', '<button class="primary" data-quest="ate">Yes</button>');
  if (list.every(q => q.done)) return go('Everything is cleared', 'Nothing left to prove today. Rest.', '');
  return go('You are on track', open('sleep') ? 'What is left: stay in range and sleep 7 hours.' : 'Finish the day in range.', '');
}
function viewToday() {
  const d = day(today()); state.date = today();
  const t = targetsFor(today()), { xp, rank: r } = E.progress(state.profile, state.days, today()), n = E.dayNumber(today()), w = E.workout(today(), state.profile, state.days), tip = advice(), runs = streak(), list = questsFor(today());
  const chest = E.chestOn(state.profile, state.days, today()), done = list.filter(q => q.done).length;
  const trip = E.trip(today(), state.profile);
  return `<header class="hero">${cover()}<button class="flip" data-flip aria-label="Show the next picture"></button>
    <div class="top"><h1 class="day num">${n < 1 ? 'Day 0' : !E.running(today(), state.profile) ? 'Clear' : `Day ${n}`}</h1><p class="run num"><b>${runs}</b><span class="small">day streak</span>${window.Share && n > 0 ? `<button class="send" data-sheet="share" aria-label="Share your progress">${icon('M12 15V3M8 7l4-4 4 4M5 12v8h14v-8')}Share</button>` : ''}</p></div>
    <section class="standing" aria-label="Rank"><div class="aura" aria-hidden="true">${aura(r.level)}<b>${r.letter}</b></div><div><h2>${r.title}</h2><p class="num">${r.letter} rank, ${xp.toLocaleString('en-US')} XP</p><div class="bar"><i style="width:${Math.max(2, Math.round(r.pct * 100))}%"></i></div><p class="small num">${r.final ? `The final gate: ${r.lb} lb to go` : r.next ? `${r.next.toLocaleString('en-US')} XP to the next rank` : 'The highest rank there is'}</p></div></section></header>
  ${d.cheat ? '<p class="banner">Cheat day. Eat the thing you wanted, hit your protein, train as planned.</p>'
    : cheatsLeft(badges()) > 0 && !t.travelling && !E.penaltyDue(state.profile, state.days, today()) ? '<div class="banner thin">You have a cheat day banked. <button class="link" data-tab="progress" data-jump="rewards">See rewards</button></div>' : ''}
  ${window.Season?.shieldBanner() || ''}
  ${n < 1 ? `<p class="banner">The run starts ${nice(E.START)}. Do the warm-up: weigh in today.</p>` : ''}
  ${trip ? `<p class="banner thin">Travel: ${esc(trip.name)}. Eat at maintenance, hit protein, do the calisthenics on your lift days.</p>` : ''}
  ${t.ramadan ? '<p class="banner thin">Ramadan: big protein at suhoor, dates and water then a full plate at iftar, lift 1-2 hours after.</p>' : ''}
  ${lateCard()}
  ${E.penaltyDue(state.profile, state.days, today()) || d.penance ? win('Penalty quest', `<ul><li class="line quest ${d.penance ? 'done' : ''}"><button class="check" aria-pressed="${!!d.penance}" aria-label="Penalty quest done" data-quest="penance"></button><span class="label">${esc(E.penaltyQuest(state.profile, today(), state.days))}</span></li></ul>
    <p class="small soft">${d.penance ? 'Debt paid.' : `Yesterday fell short. Clear this today or lose ${E.PENALTY_XP} XP. Cheat days and treats stay locked until then.`}</p>${d.penance || nowHour() < 5 ? '' : '<button class="link" data-sheet="late">Did more than you logged? Check off yesterday</button>'}`) : ''}
  ${eventCards(d, chest)}
  <section class="tiles" aria-label="Today’s quests">${list.map(q => tile(q, t, today())).join('')}</section>
  ${nextUp(d, t, w, list, chest)}
  <section class="win gold vitals">${fuel(today())}
    <div class="row"><button class="primary wide" data-tab="food" data-jump="meal">Log food</button><button data-tab="food" data-jump="ideas">Meal ideas</button></div>
    ${tip ? `<p class="small" style="margin-top:12px">${esc(tip)}</p>` : ''}
    <button class="go" data-sheet="fuel"><span>Macros${catchUpList().list.length ? ' and protein catch-up' : ' and how this is set'}</span>${icon('M9 5l7 7-7 7')}</button></section>
  <section class="win rows">
    <button class="go" data-sheet="training"><span><b>${esc(w)}</b><small>Today’s training, moves and day type</small></span>${icon('M9 5l7 7-7 7')}</button>
    <button class="go" data-sheet="weigh"><span><b>${d.weight ? `${esc(d.weight)} lb` : 'Weight and sleep'}</b><small>${d.weight || d.sleep ? `${d.sleep ? `${sleepText(d.sleep)} sleep. ` : ''}Tap to change` : 'Not recorded yet'}</small></span>${icon('M9 5l7 7-7 7')}</button>
    ${lateOpen() ? `<button class="go" data-sheet="late"><span><b>Yesterday: ${lateDone()} of 6 cleared</b><small>Check off or log what you missed</small></span>${icon('M9 5l7 7-7 7')}</button>` : ''}</section>`;
}
// ---------- yesterday: a day often ends after midnight, so it stays open to check off until the next one is over ----------
const lateOpen = () => E.running(yesterday(), state.profile);
const lateDone = () => questsFor(yesterday()).filter(q => q.done).length;
// up front only while it is still last night
function lateCard() {
  if (!lateOpen() || nowHour() >= 5 || lateDone() === 6) return '';
  return `<section class="next"><div><h2>Still finishing ${nice(yesterday()).split(',')[0]}?</h2><p class="small">${lateDone()} of 6 cleared. It all counts on that day.</p></div><button class="primary" data-sheet="late">Check off</button></section>`;
}
function lateWindow() {
  if (!lateOpen()) return '';
  const on = yesterday(), d = state.days[on] || {}, p = state.profile, list = questsFor(on), t = targetsFor(on);
  const s = E.specialOn(p, state.days, on), g = E.eventOn(p, state.days, on), c = E.chestOn(p, state.days, on), b = E.bossOn(p, state.days, on);
  const line = (id, done, text) => `<li class="line quest ${done ? 'done' : ''}"><button class="check" aria-pressed="${!!done}" aria-label="${esc(text)}" data-quest="${id}" data-date="${on}"></button><span class="label">${esc(text)}</span></li>`;
  // a timed gate had to be cleared inside its two hours, so only an untimed one can be ticked late
  const extra = [E.penaltyDue(p, state.days, on) || d.penance ? line('penance', d.penance, `Penalty quest: ${E.penaltyQuest(p, on, state.days)}`) : '',
    s ? line('special', s.done, `${s.name}: ${s.task} (+${s.xp} XP)`) : '', g && (d.bonus || !g.timed) ? line('bonus', d.bonus, `${g.name}: ${g.task} (+${g.xp} XP)`) : ''].join('');
  return win(`Yesterday, ${nice(on)}`, `<p class="small soft num">${lateDone()} of 6 cleared, ${xpFor(on)} XP. Anything you tap here counts on that day.</p>
    <div class="tiles">${list.map(q => tile(q, t, on)).join('')}</div>
    ${b ? `<p class="small" style="margin-top:12px">${b.name}: ${b.beaten ? 'beaten.' : `${b.left} more XP from that day beats it.`}</p>` : ''}
    ${extra ? `<ul style="margin-top:8px">${extra}</ul>` : ''}
    ${c?.ready && !c.open ? `<div class="row"><button class="primary wide" data-act="chest" data-date="${on}">Open that day’s chest</button></div>` : ''}
    <div style="margin-top:16px">${fuel(on)}</div>
    <div class="row"><button class="wide" data-tab="food" data-jump="meal" data-on="${on}">Log food for that day</button></div>`);
}
// ---------- sheets: slide up over Today, one job each ----------
const SHEETS = {
  late: () => lateWindow(), weigh: () => weighWindow(), boss: () => bossWindow(), special: () => specialWindow(), bonus: () => bonusWindow(day(today())),
  chest: () => { const c = E.chestOn(state.profile, state.days, today()); return c ? chestWindow(c) : ''; },
  fuel() { const t = targetsFor(today());
    return win('Calories today', `${fuel(today())}${catchUpBlock()}<p class="num" style="margin-top:14px">${t.protein} g protein · ${t.carbs} g carbs · ${t.fat} g fat</p>
      <p class="small soft">Set for ${weightOn(today())} lb, your trend weight. ${burnNote(t)}</p><div class="row"><button data-copy="${t.kcal}">Copy calories</button></div>`); },
  training() { const w = E.workout(today(), state.profile, state.days), t = targetsFor(today()), q = questsFor(today()).find(x => x.id === 'trained');
    return win('Training', `<h3>${esc(w)}</h3>${exercises(w)}${/Upper|Lower|Full/.test(w) ? `<p class="small soft">Leave 1-3 reps in the tank; last set can go to the limit. Hit the top of the rep range on every set, then add weight next time; otherwise add a rep. Lazy day? Minimum: ${E.MINIMUM.join(', ')}.</p>` : ''}
      <p class="small" style="margin-top:14px"><b>What kind of day is it?</b></p>${dayTypes('', t.type, [['lift', 'Gym'], ['soccer', game()], ['double', 'Both'], ['rest', 'Rest']])}
      <div class="row"><button class="${q.done ? '' : 'primary'} wide" data-quest="trained" aria-pressed="${q.done}">${q.done ? 'Done. Tap to undo' : 'Mark it done'}</button>${window.Season && /soccer|double/.test(t.type) ? `<button data-sheet="match">Log ${game().toLowerCase()}</button>` : ''}</div>`); },
};
let sheetShown = '', sheetFrom = null;
function drawSheet() {
  const el = $('#sheet'), body = state.sheet && state.profile && (state.tab === 'today' || state.sheet === 'share') ? SHEETS[state.sheet]() : '';
  if (!body) { if (sheetShown) { el.hidden = true; el.innerHTML = ''; document.body.classList.remove('held'); const back = sheetFrom && document.querySelector(`#view [data-sheet="${sheetFrom}"]`); back?.focus({ preventScroll: true }); } state.sheet = ''; sheetShown = ''; return; }
  const fresh = sheetShown !== state.sheet, top = el.querySelector('.leaf')?.scrollTop || 0;
  el.hidden = false; document.body.classList.add('held');
  el.innerHTML = `<div class="leaf ${fresh ? 'rise' : ''}" role="dialog" aria-modal="true" aria-label="Details"><button class="shut" data-sheet="" aria-label="Close">${icon('M6 6l12 12M18 6L6 18')}</button>${body}</div>`;
  if (fresh) { sheetFrom = state.sheet; el.querySelector('.shut').focus({ preventScroll: true }); } else el.querySelector('.leaf').scrollTop = top;
  sheetShown = state.sheet;
}
// sleep stays stored as decimal hours (quests and graphs read it); only the form is h + min
const hm = h => { const t = Math.round(h * 60); return [Math.floor(t / 60), t % 60]; };
const sleepText = h => { const [a, b] = hm(h); return b ? `${a} h ${b} min` : `${a} h`; };
function weighWindow() {
  const x = state.days[state.log] || {};
  return win('Weigh in', `${dayPicker()}
    <div class="row" style="margin-top:0"><input id="w" type="number" inputmode="decimal" step="0.1" placeholder="Weight (lb)" aria-label="Weight in pounds" value="${esc(x.weight || '')}">
    <input id="sh" type="number" inputmode="numeric" step="1" placeholder="Sleep h" aria-label="Hours slept" value="${x.sleep ? hm(x.sleep)[0] : ''}">
    <input id="sm" style="flex:.6;min-width:70px" type="number" inputmode="numeric" step="1" placeholder="min" aria-label="Minutes slept" value="${x.sleep ? hm(x.sleep)[1] : ''}">
    <button class="primary" data-act="vitals" style="flex:1 0 100%">Save</button></div>`);
}

// each line: what it says, then the kinds of food in it, so a diet leaves lines out
const EAT = [['Chicken and turkey', 'meat'], ['Fish and seafood', 'fish'], ['Eggs', 'egg'], ['Plain Greek yogurt, cottage cheese', 'dairy'], ['Tofu, tempeh, edamame', 'soy'], ['Beans and lentils'], ['Whole grains, potatoes, fruit (most around training)'], ['Vegetables with at least two meals'], ['Water, black coffee, diet drinks']];
const LIMIT = ['Red and processed meat', 'Fried food and takeout: pick grilled, sauce on the side', 'Oil, butter, dressing: healthy or not, they add up fast', 'Bread, pasta, sweets: fine inside your calories', 'Eating out more than a few times a week'];
const AVOID = ['Drinking calories: soda, sweet coffee drinks, juice', 'Skipping meals then raiding the kitchen at night', 'Grazing from the bag', '"I already blew it" days: just hit the next meal'];
// Staples follow the food groups linked to good health in umbrella reviews.
const GROCERIES = [
  ['Protein', [['Chicken or turkey', 'meat'], ['Salmon or canned tuna', 'fish'], ['Eggs', 'egg'], ['Plain Greek yogurt, cottage cheese', 'dairy'], ['Tofu', 'soy'], ['Protein powder']]],
  ['Beans and legumes', [['Lentils, chickpeas, black beans']]],
  ['Whole grains', [['Oats, brown rice, quinoa'], ['Whole wheat bread or wraps', 'gluten']]],
  ['Fruit', [['Berries (frozen is fine), bananas, apples, dates']]],
  ['Vegetables', [['Spinach, broccoli, peppers, carrots, tomatoes, cucumbers, frozen mixes']]],
  ['Healthy fats', [['Olive oil (measure it), avocado, chia or pumpkin seeds']]],
];
const YOGURT = ['Base: 1 cup plain nonfat Greek yogurt, about 130 cal, 23 g protein', 'Add half a cup of berries: about 40 cal', 'Half a banana: about 50 cal', '2 tbsp granola: about 70 cal', '1 tbsp honey: about 60 cal', '1 tbsp chia seeds: about 60 cal'];
const fits = list => { const no = Ideas.banned(state.profile); return list.filter(x => !x[1] || !no.includes(x[1])).map(x => x[0]); };
const bullets = items => `<ul>${items.map(x => `<li class="line"><span class="label">${x}</span></li>`).join('')}</ul>`;
function bossWindow() {
  const b = E.bossOn(state.profile, state.days, today());
  if (!b) return '';
  return win('Boss day', `<div class="foe"><span class="glyph" lang="ja" aria-hidden="true">${b.glyph}</span><div><h3>${b.name}</h3><p class="small soft">${b.beaten ? 'Beaten. That part of you is quieter now.' : b.taunt}</p></div></div>
    <div class="bar hp"><i style="width:${Math.round(b.left / b.hp * 100)}%"></i></div>
    <p class="small num" style="margin-top:8px">${b.beaten ? `+${b.xp} XP earned.` : `Earn ${b.left} more XP from today’s quests to beat it. Prize: +${b.xp} XP.`}</p>
    ${b.beaten ? '' : '<p class="small soft">If you fall short today, there is no penalty.</p>'}`);
}
function specialWindow() {
  const s = E.specialOn(state.profile, state.days, today());
  if (!s) return '';
  return win('Special event', `<div class="foe"><span class="glyph" lang="ja" aria-hidden="true">${s.glyph}</span><div><h3>${s.name}</h3><p class="small soft">Today only</p></div></div>
    <ul><li class="line quest ${s.done ? 'done' : ''}"><button class="check" aria-pressed="${s.done}" aria-label="Special event done" data-quest="special"></button><span class="label">${esc(s.task)}</span></li></ul>
    ${/photo/i.test(s.task) && window.Season ? '<div class="row"><button data-tab="progress" data-jump="photos">Open my photos</button></div>' : ''}<p class="small soft">Prize: +${s.xp} XP. Skipping it costs nothing.</p>`);
}
function chestWindow(c) {
  if (c.open) return win('Sealed chest', c.item ? `<div class="foe"><span class="glyph r${c.item.level}" lang="ja" aria-hidden="true">${c.item.glyph}</span><div><h3>${c.item.name}</h3><p class="small soft">${c.item.rarity} relic. ${c.item.story}</p></div></div>
    <button class="link" data-tab="progress" data-jump="relics">See your relics</button>` : c.recharge ? `<p>${c.recharge.name} has its power back. +${c.xp} XP.</p>` : `<p>Opened. +${c.xp} XP.</p>`);
  return win('Sealed chest', c.ready ? '<h3>The seal broke</h3><p class="small soft">There is something inside.</p><div class="row"><button class="primary wide" data-act="chest">Open it</button></div>'
    : `<h3>${c.need} more quest${c.need === 1 ? '' : 's'} to break the seal</h3><p class="small soft">Any of today’s quests count. You can still open it tomorrow, under Yesterday.</p>`);
}
function horizonLine() {
  const h = E.horizon(state.profile, state.days, today());
  return h ? `<p class="banner"><span class="brush" lang="ja" aria-hidden="true">${h.glyph}</span> ${h.days === 1 ? 'Tomorrow' : `In ${h.days} days`}: ${h.boss ? 'a boss is coming' : h.name}.</p>` : '';
}
function relicsWindow() {
  const own = E.relics(state.days), has = Object.fromEntries(own.map(r => [r.id, r])), fights = E.fights(state.profile, state.days, today()), foes = fights.filter(b => b.beaten), late = E.dayNumber(today()) > E.DAYS;
  return win('Relics', `<p><span class="big num">${own.length}</span> <span class="soft">of ${E.RELICS.length} found</span></p>
    <ul class="shelf">${E.RELICS.map(([id, glyph, name, lv]) => (has[id] ? `<li><button data-relic="${id}" class="glyph r${lv} ${state.relic === id ? 'picked' : ''} ${E.POWERS[id] && E.charges(state.days, id) > 0 ? 'charged' : ''}" lang="ja" aria-label="${name}${E.POWERS[id] ? ', has a power' : ''}">${glyph}</button></li>` : `<li><span class="glyph none" aria-label="Not found yet">?</span></li>`)).join('')}</ul>
    ${has[state.relic] ? window.Season?.relicCard(has[state.relic]) || '' : ''}
    <p class="small soft">${own.length ? 'Tap a relic to read it. A gold dot means it has a power ready. ' : ''}Chests appear on some days and open after 3 quests.</p>
    <p class="small" style="margin-top:8px">Bosses beaten: <span class="num">${foes.length}${late ? '' : ` of ${E.BOSSES.length}`}</span>${foes.length ? `. ${foes.map(b => b.name).join(', ')}` : ''}</p>`, 'relics');
}
function bonusWindow(d) {
  const b = E.eventOn(state.profile, state.days, today());
  if (!b) return '';
  const done = !!d.bonus, prize = b.meal ? (d.meal ? 'Cheat meal unlocked for today.' : done ? 'Now finish your training to unlock the cheat meal.' : `Prize: a carb-heavy cheat meal today, plus ${b.xp} XP. Needs this and your training.`) : `Prize: +${b.xp} XP.`;
  if (b.timed && !done) {
    const now = nowHour(), closes = E.clock(b.from + E.GATE_HOURS);
    if (now < b.from) return win('Bonus gate', `<h3>Opens at ${E.clock(b.from)}</h3><p class="small soft">You will have 2 hours. The task is a surprise until then.</p>`);
    if (!E.gateOpen(b, now)) return win('Bonus gate', `<h3>Gate closed</h3><p class="small soft">It shut at ${closes}. No penalty; another will open.</p>`);
  }
  return win('Bonus event', `<h3>${esc(b.name)}</h3><ul><li class="line quest ${done ? 'done' : ''}"><button class="check" aria-pressed="${done}" aria-label="Bonus event done" data-quest="bonus"></button><span class="label">${esc(b.task)}</span></li></ul>
    <p class="small soft">${prize} ${b.timed && !done ? `Closes at ${E.clock(b.from + E.GATE_HOURS)}. ` : ''}Skipping it costs nothing.</p>${done ? '' : window.Season?.swapButton() || ''}`);
}
// one day back or forward, for food or a weigh-in that was missed
const dayPicker = () => `<div class="step"><button data-step="-1" aria-label="Day before">${icon('M15 5l-7 7 7 7')}</button><b>${state.log === today() ? 'Today' : nice(state.log)}</b>${state.log < today() ? `<button data-step="1" aria-label="Day after">${icon('M9 5l7 7-7 7')}</button>` : ''}</div>`;
// the limit is a formula until there are enough logs to measure the person
const burnNote = t => (t.learned ? `Your own logs say you burn ${Math.abs(t.learned)} calories a day ${t.learned > 0 ? 'more' : 'less'} than the formula, so your limit uses that.`
  : 'This uses a formula for now. Weigh in most mornings and log everything you eat, and after about 3 to 4 weeks it adjusts to what you really burn.');
function limitWindow() {
  const t = targetsFor(state.log), e = E.eatenOn(state.days, state.log), now = state.log === today();
  return win(now ? 'Calories today' : 'Calories that day', `${dayPicker()}${now && nowHour() < 5 && lateOpen() ? `<p class="small" style="margin-bottom:8px">Past midnight. <button class="link" data-step="-1">Log for ${nice(yesterday()).split(',')[0]} instead</button></p>` : ''}${fuel(state.log)}
    ${e.kcal && now ? `<p class="note">${esc(advice())}</p>` : ''}
    ${t.meal ? '<p class="small soft">Cheat meal day: make it carb-heavy (rice, pasta, bagels, fruit). The extra is balanced gently over the next few days.</p>' : ''}
    ${t.payback ? `<p class="small soft">${t.payback} calories lower today to balance your cheat meal. Keep protein the same and do not skip meals.</p>` : ''}`);
}
// how much of a logged food was eaten: changes its calories and protein, never removes it
const PART = { 0.5: ['½', 'Half'], 0.75: ['¾', 'Three quarters'], 1: ['1', 'Whole'], 1.5: ['1½', 'One and a half'] };
const portionPick = (m, i) => `<div class="seg" role="group" aria-label="How much of ${esc(m.name)} you ate" style="grid-template-columns:repeat(4,1fr);margin-top:6px;max-width:260px">${E.PORTIONS.map(f => `<button data-portion="${f}" data-meal="${i}" class="${(m.portion || 1) === f ? 'on' : ''}" aria-pressed="${(m.portion || 1) === f}" aria-label="${PART[f][1]} portion" style="min-height:40px">${PART[f][0]}</button>`).join('')}</div>`;
function loggedWindow() {
  const e = E.eatenOn(state.days, state.log);
  return win('What you logged', `${e.list.length ? `<ul>${e.list.map((m, i) => `<li class="line"><span class="label">${esc(m.name)}<br><span class="small soft num">${m.portion ? `${PART[m.portion]?.[0] || m.portion} portion · ` : ''}${m.kcal} cal · ${m.protein} g protein</span>${portionPick(m, i)}</span><button class="link" data-unmeal="${i}" aria-label="Remove ${esc(m.name)}">Remove</button></li>`).join('')}</ul>` : '<p class="small soft">Nothing yet. Log what you eat and it counts down above.</p>'}
    <div class="row"><button class="wide" data-act="shake">Add a protein shake<br><span class="small soft">1 scoop in water, about 120 cal, 24 g</span></button></div>
    <details id="label"><summary>Type the numbers from a label</summary><div class="row" style="margin-top:0"><input id="m-name" placeholder="Food" aria-label="Food name" maxlength="80"></div>
      <div class="row"><input id="m-kcal" type="number" inputmode="numeric" placeholder="Calories" aria-label="Calories"><input id="m-protein" type="number" inputmode="numeric" placeholder="Protein" aria-label="Protein in grams"><button data-act="typed">Add</button></div></details>
    <p class="small soft" style="margin-top:8px">${burnNote(targetsFor(state.log))}</p>`);
}
const KINDS = { b: 'Breakfast', m: 'Meal', s: 'Snack' };
function ideasNow() {
  const t = targetsFor(today()), e = E.eatenOn(state.days, today()), h = nowHour(), left = t.kcal - e.kcal;
  const kind = state.kind || (!t.ramadan && h >= 4 && h < 10.5 ? 'b' : left < 350 ? 's' : 'm'); // by the clock, until one is picked
  return { kind, left, list: Ideas.pick(FOODS, state.profile, { kind, left: Math.max(left, 0), short: t.protein - e.protein, seed: E.day(today()) * 100 + state.seed }) };
}
function ideasWindow() {
  const { kind, left, list } = ideasNow(), dairy = !Ideas.banned(state.profile).includes('dairy');
  return win('Meal ideas', `<div class="seg three" style="margin-top:0" role="group" aria-label="Kind of meal">${Object.entries(KINDS).map(([k, n]) => `<button data-kind="${k}" class="${k === kind ? 'on' : ''}" aria-pressed="${k === kind}">${n}</button>`).join('')}</div>
    ${list.length ? `<ul>${list.map((m, i) => `<li class="line"><span class="label">${esc(m.name)}<br><span class="small soft num">${m.size === 1 ? '' : `${m.size} × `}${esc(m.label)} · ${m.kcal} cal · ${m.protein} g protein</span></span><button data-idea="${i}" aria-label="Count ${esc(m.name)}">Ate it</button></li>`).join('')}</ul><div class="row"><button class="wide" data-act="more">Show me others</button></div>`
      : `<p class="small soft" style="margin-top:12px">${left < 100 ? 'You are at your calories for today. Water or tea from here.' : 'Nothing on the list fits. Check your diet choices under You.'}</p>`}
    <p class="small soft" style="margin-top:8px">Picked to fit your ${Math.max(0, left)} calories left${state.profile.diet?.length ? `, ${state.profile.diet.map(d => Ideas.DIETS[d]?.[0].toLowerCase()).join(', ')}` : ''}. With an allergy, check every label yourself.</p>
    ${dairy ? `<details id="bowl"><summary>Build a yogurt bowl</summary>${bullets(YOGURT)}<p class="small soft">Toppings can double the bowl, so measure them.</p></details>` : ''}`, 'ideas');
}
// foods from "a normal day" in the questionnaire, ready to tap, plus everything typed in by hand
function usuals() {
  const { items, unknown } = MATCH.parse(state.profile.foods || ''), own = (state.profile.meals || []).map(m => MATCH.line(ownFood(m), 100));
  return { items: [...own, ...items.filter(x => !x.food.own)], unknown };
}
function myFoodsWindow() {
  const { items, unknown } = usuals();
  if (!items.length && !unknown.length) return '';
  const row = (x, i) => `<li class="line"><span class="label">${esc(x.name)}<br><span class="small soft num">${esc(amountOf(x))} · ${x.kcal} cal · ${x.protein} g protein${x.food.own ? ` · <button class="link" data-forget="${esc(x.name)}" style="min-height:0;padding:0">Forget</button>` : ''}</span></span><button data-usual="${i}" aria-label="Count ${esc(x.name)}">Ate it</button></li>`;
  return win('My foods', `<ul>${items.slice(0, 6).map(row).join('')}</ul>${items.length > 6 ? `<details id="my-more"><summary>All my foods (${items.length})</summary><ul>${items.slice(6).map((x, i) => row(x, i + 6)).join('')}</ul></details>` : ''}
    ${unknown.length ? `<p class="small" style="margin-top:10px">I do not know these yet. Tap one to add its calories:</p><div class="chips" style="margin-top:8px">${unknown.map(x => `<button data-teach="${esc(x)}">${esc(x)}</button>`).join('')}</div>` : ''}`);
}
const againList = () => E.again(state.days, state.log, state.log === today() ? nowHour() : null, 40);
function againWindow() {
  const list = againList();
  if (!list.length) return '';
  const when = m => `${m.last === E.shift(today(), -1) ? 'yesterday' : nice(m.last)}${m.at === undefined ? '' : ` around ${E.clock(Math.round(m.at) % 24)}`}`;
  const intro = `<p class="small soft">Things you had lately, best match for ${state.log === today() ? 'this time of day' : nice(state.log)} first. One tap counts it.</p>`;
  const row = (m, i) => `<li class="line"><span class="label">${esc(m.name)}<br><span class="small soft num">${m.kcal} cal · ${m.protein} g protein · ${when(m)}</span></span><button data-again="${i}" aria-label="Count ${esc(m.name)} again">Ate it</button></li>`;
  return win('Eat it again', `${intro}<ul>${list.slice(0, 5).map(row).join('')}</ul>
    ${list.length > 5 ? `<details id="again-more"><summary>More from the last 2 weeks (${list.length - 5})</summary><ul>${list.slice(5).map((m, i) => row(m, i + 5)).join('')}</ul></details>` : ''}`);
}
function groceryWindow() {
  const all = state.profile.pantry || [], list = all.filter(x => x.want), have = all.filter(x => x.have);
  const again = all.filter(x => x.bought && !x.want && !x.have).sort((a, b) => b.bought - a.bought).slice(0, 10);
  const btn = (op, x, label, cls = 'link') => `<button class="${cls}" data-stock="${op}" data-name="${esc(x.name)}" aria-label="${label}: ${esc(x.name)}">${label}</button>`;
  const sections = [...new Set(list.map(x => x.section || 'Your items'))];
  return win('Groceries', `<p class="small soft">Check things off as you buy them. Your meal ideas use what is in your kitchen first.</p>
    <div class="row"><input id="g-names" placeholder="eggs, rice, salmon" aria-label="Groceries, separated by commas" maxlength="300"></div>
    <div class="row"><button class="primary" data-act="need">Add to my list</button><button data-act="got">I already have it</button></div>
    ${sections.map(name => `<h3 style="margin-top:16px">${esc(name)}</h3><ul>${list.filter(x => (x.section || 'Your items') === name).map(x => `<li class="line"><button class="check" data-stock="got" data-name="${esc(x.name)}" aria-label="Got ${esc(x.name)}"></button><span class="label">${esc(x.name)}${x.amount ? `<br><span class="small soft">${esc(x.amount)}</span>` : ''}</span>${btn('drop', x, 'Remove')}</li>`).join('')}</ul>`).join('')}
    <div class="row"><button data-act="groceries">${list.length ? 'Make a new list for the week' : 'Build my list for the week'}</button></div>
    ${again.length ? `<p class="small" style="margin-top:14px"><b>Buy again?</b></p><div class="chips">${again.map(x => `<button data-stock="need" data-name="${esc(x.name)}" aria-label="Add ${esc(x.name)} to my list">${esc(x.name)}</button>`).join('')}</div>` : ''}
    <details id="kitchen"><summary>In your kitchen (${have.length})</summary>${have.length ? `<ul>${have.map(x => `<li class="line"><span class="label">${esc(x.name)}<br><span class="small soft">Since ${nice(x.have)}</span></span>${btn('out', x, 'Used up')}</li>`).join('')}</ul>` : '<p class="small soft">Nothing yet. Check off your list, or type what you have above.</p>'}</details>
    <details id="staples"><summary>Staples to always have</summary>${bullets(GROCERIES.map(([a, b]) => `<b>${a}:</b> ${fits(b).join(', ')}`))}</details>`);
}
// changes one or more groceries, by button or by typing
function stock(op, names) {
  if (!names.length) return toast('Type at least one food first.');
  E.stock(state.profile, op, names.map(name => ({ name })), today());
  saveProfile(); render();
  toast({ need: 'On your list.', got: 'In your kitchen. Meal ideas will use it.', out: 'Used up. You can add it back under Buy again.', drop: 'Removed.' }[op]);
}
const typedNames = () => { const box = $('#g-names'), list = box.value.split(',').map(x => x.trim()).filter(Boolean); box.value = ''; return list; };
function buildList() {
  const p = state.profile, { items, meals } = Ideas.groceries(FOODS, p, targetsFor(today()).kcal, ++state.seed);
  if (!items.length) return toast('Nothing on the list fits your diet choices. Check them under You.');
  for (const x of p.pantry || []) if (!x.mine) { delete x.want; } // old suggestions make way
  E.stock(p, 'list', items.filter(i => !(p.pantry || []).some(x => x.passed && !x.bought && !x.asked && x.name === i.name)), today());
  p.listFor = meals;
  saveProfile(); render();
  toast(`A week of: ${meals.slice(0, 4).join(', ')} and more.`);
}

// what has been typed so far, matched while typing; a tap finishes the word
const lastBit = text => { const part = text.split(/,|\n/).pop(), end = part.split(/\band\b|\bwith\b|&|\+/i).pop(); return part !== end && end.trim() && MATCH.search(part).length ? part : end; };
function hints() {
  const box = $('#hints'), text = $('#meal')?.value || '', bit = lastBit(text);
  if (!box) return;
  const list = bit.trim().length > 1 ? MATCH.search(bit) : [];
  box.innerHTML = list.map(f => `<button data-hint="${esc(f.name)}">${esc(f.name)} <span class="soft num">${f.kcal}</span></button>`).join('');
}
function takeHint(name) {
  const box = $('#meal'), bit = lastBit(box.value), lead = bit.match(/^\s*((?:(?:\d+(?:[./]\d+)?|a|an|one|two|three|four|five|six|half|some|dozen|couple|few|of)\s+)*(?:\d*\s*(?:g|oz|cups?|slices?|pieces?|bowls?|scoops?|tbsp|tsp|lbs?)\s+(?:of\s+)?)?)/i)[0];
  box.value = `${box.value.slice(0, box.value.length - bit.length)}${lead || (box.value.length > bit.length ? ' ' : '')}${name}`;
  hints(); box.focus();
}
function resultWindow() {
  const r = state.result;
  if (!r) return '';
  return win(r.asks.length ? 'Your turn: I am not sure' : 'Is this right?', `${r.asks.map(a => `<div class="ask"><p><b>${esc(a.name)}</b></p><p class="small">${a.own ? 'Type the calories for all of it.' : 'I am not sure about this one, so type the calories. Check the label, the menu or the restaurant’s site. If it is more than one food, put a comma between them and try again.'}</p>
      <div class="row" style="margin-top:6px"><input id="ask-k-${a.id}" type="number" inputmode="numeric" placeholder="Calories" aria-label="Calories in ${esc(a.name)}"><input id="ask-p-${a.id}" type="number" inputmode="numeric" placeholder="Protein" aria-label="Protein in ${esc(a.name)}, in grams"><button class="link" data-unask="${a.id}">Leave out</button></div></div>`).join('')}
    ${r.items.length ? `<p style="margin-top:${r.asks.length ? 14 : 0}px"><span class="big num">${total('kcal')}</span> <span class="soft num">cal · ${Math.round(total('protein'))} g protein</span></p>
    <ul>${r.items.map((x, i) => `<li class="line"><span class="label">${esc(x.name)}<br><span class="small soft num">${esc(amountOf(x))}<br>${x.kcal} cal · ${Math.round(x.protein)} g protein</span>${x.unsure ? `<br><span class="small warn">${esc(x.unsure)}. Check it.</span>` : ''}<br><button class="link small" data-own="${i}">Type my own</button><button class="link small" data-drop-item="${i}" aria-label="Remove ${esc(x.name)}">Remove</button></span>
      <span class="amount"><button data-size="-1" data-item="${i}" aria-label="Less ${esc(x.name)}">−</button><button data-size="1" data-item="${i}" aria-label="More ${esc(x.name)}">+</button></span></li>`).join('')}</ul>` : ''}
    <div class="row"><button class="primary wide" data-act="ate">I ate this, count it</button><button data-act="clear">Cancel</button></div>
    <p class="small soft" style="margin-top:8px">These are estimates for typical portions, so they can be off, most of all for restaurant food. A label beats this.</p>`, 'result');
}
function viewFood() {
  return `${splash('Food')}${limitWindow()}${win('What did you eat?', `<label style="margin-top:0">${state.log === today() ? 'Say it like you would to a friend. The mic on your keyboard works too.' : `This counts on ${nice(state.log)}.`}<textarea id="meal" rows="2" maxlength="400" placeholder="2 eggs, 2 slices of toast and a banana"></textarea></label>
    <div class="chips" id="hints" aria-label="Foods that match" style="margin-top:8px"></div>
    <div class="row"><button class="primary wide" data-act="lookup">Get calories</button></div>`)}
  ${resultWindow()}
  ${againWindow()}${myFoodsWindow()}${loggedWindow()}${ideasWindow()}${groceryWindow()}
  ${win('Food guide', `<details id="guide-eat"><summary>Eat this</summary>${bullets(fits(EAT))}</details><details id="guide-easy"><summary>Go easy</summary>${bullets(LIMIT)}</details><details id="guide-avoid"><summary>Avoid</summary>${bullets(AVOID)}</details>
    ${state.profile.avoid ? `<p class="small soft">You said you will not eat: ${esc(state.profile.avoid)}. Meal ideas leave it out.</p>` : ''}`)}`;
}

function viewPlan() {
  const week = Array.from({ length: 7 }, (_, i) => {
    const date = E.shift(today(), i), t = targetsFor(date), w = E.workout(date, state.profile, state.days), mine = state.days[date]?.type;
    // say why a usual gym day is free
    const why = mine ? 'You set this day' : t.type === 'rest' && E.dayType(date, state.profile) === 'lift' ? 'Free: your extra gym day this week covers it' : '';
    const pick = [['lift', 'Gym'], ['soccer', game()], ['rest', 'Rest'], ...(mine ? [['auto', 'Back to the plan']] : [])];
    return `<li class="wk ${i ? '' : 'now'}"><p class="wk-top"><b>${esc(w)}</b><span class="small soft">${i ? nice(date) : 'Today'}</span></p>
      <p class="small soft num">${t.kcal} cal · ${t.protein} g protein</p>${why ? `<p class="small soft">${why}</p>` : ''}
      <div class="wk-more"><details id="moves-${date}"><summary>Moves</summary>${exercises(w)}</details>
      <details id="day-${date}"><summary>Change this day</summary>${dayTypes(date, t.type, pick)}</details></div></li>`;
  }).join('');
  return `${splash('Plan')}${win('Next 7 days', `<p class="small soft">Something came up? Change a day and the rest of the plan and your calories adjust.</p><ul>${week}</ul>`)}
  ${win('Weekly review', (() => { const r = E.review(state.profile, state.days, today(), null, today()); return `<p>${esc(r.facts)}</p><p style="margin-top:10px"><b>One fix:</b> ${esc(r.fix)}</p><p class="small soft" style="margin-top:10px">From your last 7 days. Calories also adjust on their own from your weigh-ins and food log.</p>`; })())}
  ${win('The science', `<p>Why you eat these macros, why this gym split, and what your body is doing right now.</p>
    <div class="row"><button data-tab="science">See the science</button></div>`)}`;
}

// Tap or drag across the weight chart to read any weigh-in; the nearest dot is picked so a thumb is enough.
let weighPts = [], weighAt = -1;
function chart(rows) {
  if (rows.length < 2) return '<p class="soft">Weigh in twice and your trend line appears here.</p>';
  const W = 520, H = 220, xs = rows.map(r => E.day(r.date)), ys = rows.flatMap(r => [r.lb, r.trend]);
  const x0 = xs[0], x1 = xs[xs.length - 1], lo = Math.min(...ys) - 1, hi = Math.max(...ys) + 1;
  const X = d => 34 + (d - x0) / (x1 - x0 || 1) * (W - 46), Y = v => 12 + (hi - v) / (hi - lo) * (H - 40);
  weighAt = -1; weighPts = rows.map(r => ({ x: X(E.day(r.date)), y: Y(r.lb), ty: Y(r.trend), date: r.date, lb: r.lb, trend: r.trend }));
  return `<p class="num pt-read" id="pt-read" aria-live="polite" style="min-height:1.5em;font-weight:700">Tap a dot to see that weigh-in</p>
    <svg class="chart wt" viewBox="0 0 ${W} ${H}" role="img" aria-label="Weight from ${rows[0].lb} to ${rows[rows.length - 1].lb} pounds. Tap to read a day." style="touch-action:pan-y;cursor:pointer">
    ${[lo + 1, (lo + hi) / 2, hi - 1].map(v => `<line x1="34" x2="${W - 12}" y1="${Y(v)}" y2="${Y(v)}" stroke="oklch(100% 0 0/.12)"/><text x="4" y="${Y(v) + 4}">${Math.round(v)}</text>`).join('')}
    <line id="pt-guide" x1="0" x2="0" y1="12" y2="${H - 28}" stroke="var(--soft)" stroke-dasharray="3 4" visibility="hidden"/>
    ${weighPts.map(q => `<circle cx="${q.x}" cy="${q.y}" r="3" fill="var(--sys)"/>`).join('')}
    <polyline fill="none" stroke="var(--ember)" stroke-width="3" stroke-linejoin="round" points="${weighPts.map(q => `${q.x},${q.ty}`).join(' ')}"/>
    <circle id="pt-trend" r="5" fill="var(--ember)" stroke="var(--void)" stroke-width="2" visibility="hidden"/>
    <circle id="pt-dot" r="7" fill="var(--sys)" stroke="var(--gold)" stroke-width="3" visibility="hidden"/>
    <rect x="0" y="0" width="${W}" height="${H}" fill="transparent"/>
    <text x="34" y="${H - 8}">${nice(rows[0].date)}</text><text x="${W - 12}" y="${H - 8}" text-anchor="end">${nice(rows[rows.length - 1].date)}</text></svg>
    <div class="row" style="margin-top:6px"><button class="wide" data-pt="-1" aria-label="Earlier weigh-in">‹ Earlier</button><button class="wide" data-pt="1" aria-label="Later weigh-in">Later ›</button></div>`;
}

function pickWeigh(i) {
  const svg = document.querySelector('svg.chart.wt'), out = document.getElementById('pt-read');
  if (!svg || !out || !weighPts.length) return;
  weighAt = Math.max(0, Math.min(weighPts.length - 1, i));
  const q = weighPts[weighAt], dot = svg.querySelector('#pt-dot'), tr = svg.querySelector('#pt-trend'), g = svg.querySelector('#pt-guide');
  dot.setAttribute('cx', q.x); dot.setAttribute('cy', q.y); tr.setAttribute('cx', q.x); tr.setAttribute('cy', q.ty);
  g.setAttribute('x1', q.x); g.setAttribute('x2', q.x);
  [dot, tr, g].forEach(el => el.setAttribute('visibility', 'visible'));
  out.textContent = `${nice(q.date)} · ${(Math.round(q.lb * 10) / 10).toFixed(1)} lb (trend ${q.trend.toFixed(1)})`;
}
function weighFromPointer(e) {
  const svg = e.target.closest?.('svg.chart.wt');
  if (!svg || !weighPts.length) return;
  const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
  const x = pt.matrixTransform(svg.getScreenCTM().inverse()).x;
  let best = 0;
  weighPts.forEach((q, i) => { if (Math.abs(q.x - x) < Math.abs(weighPts[best].x - x)) best = i; });
  pickWeigh(best);
}
document.addEventListener('pointerdown', e => { if (e.target.closest?.('svg.chart.wt')) { weighFromPointer(e); e.target.closest('svg').dataset.drag = '1'; } });
document.addEventListener('pointermove', e => { const svg = e.target.closest?.('svg.chart.wt'); if (svg?.dataset.drag) weighFromPointer(e); });
document.addEventListener('pointerup', () => document.querySelectorAll('svg.chart.wt[data-drag]').forEach(s => delete s.dataset.drag));
document.addEventListener('click', e => { const b = e.target.closest?.('[data-pt]'); if (b) pickWeigh(weighAt < 0 ? weighPts.length - 1 : weighAt + +b.dataset.pt); });

// One graph at a time. Bars are what happened, the orange line is what it is measured against.
const BAR = 'var(--teal)', LINE = 'var(--ember)';
const GRAPHS = { weight: 'Weight', calories: 'Calories', protein: 'Protein', sleep: 'Sleep', xp: 'XP', waist: 'Waist' };
function plot({ bars = [], line = [], unit, barName, lineName, zero = true }) {
  const all = [...bars, ...line];
  if (!all.length) return '';
  const W = 520, H = 220, xs = all.map(x => E.day(x.date)), x0 = Math.min(...xs), x1 = Math.max(...xs);
  const vs = all.map(x => x.v), lo = zero ? 0 : Math.min(...vs) - 1, step = Math.max(...vs) > 500 ? 500 : Math.max(...vs) > 50 ? 20 : 2, hi = zero ? Math.ceil(Math.max(...vs) * 1.05 / step) * step || step : Math.max(...vs) + 1;
  const bw = Math.max(3, Math.min(22, (W - 60) / (x1 - x0 + 1) - 2));
  const X = date => 46 + bw / 2 + (x1 === x0 ? 0.5 : (E.day(date) - x0) / (x1 - x0)) * (W - 58 - bw), Y = v => 12 + (hi - v) / (hi - lo) * (H - 40);
  const tip = (x, name) => `<title>${nice(x.date)}: ${Math.round(x.v * 10) / 10} ${unit} ${name}</title>`;
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${[barName, lineName].filter(Boolean).join(' and ')} by day">
    ${[lo, (lo + hi) / 2, hi].map(v => `<line x1="46" x2="${W - 12}" y1="${Y(v)}" y2="${Y(v)}" stroke="oklch(100% 0 0/.12)"/><text x="4" y="${Y(v) + 4}">${Math.round(v)}</text>`).join('')}
    ${bars.map(x => `<rect x="${X(x.date) - bw / 2}" y="${Y(x.v)}" width="${bw}" height="${Math.max(0, Y(lo) - Y(x.v))}" rx="2" fill="${BAR}">${tip(x, barName)}</rect>`).join('')}
    ${line.length > 1 ? `<polyline fill="none" stroke="${LINE}" stroke-width="2.5" stroke-linejoin="round" points="${line.map(x => `${X(x.date)},${Y(x.v)}`).join(' ')}"/>` : ''}
    ${line.map(x => `<circle cx="${X(x.date)}" cy="${Y(x.v)}" r="${line.length > 20 ? 2 : 4}" fill="${LINE}">${tip(x, lineName)}</circle>`).join('')}
    <text x="46" y="${H - 8}">${nice(all.reduce((a, x) => (x.date < a ? x.date : a), all[0].date))}</text>${x1 > x0 ? `<text x="${W - 12}" y="${H - 8}" text-anchor="end">${nice(all.reduce((a, x) => (x.date > a ? x.date : a), all[0].date))}</text>` : ''}</svg>`;
}
function graph(kind) {
  const t = today(), from = t < E.START ? t : [E.START, E.shift(t, 1 - E.DAYS)].sort().pop(); // the latest 90 days
  const dates = Array.from({ length: Math.min(E.DAYS, E.day(t) - E.day(from) + 1) }, (_, i) => E.shift(from, i));
  const pick = f => dates.map(date => ({ date, v: f(date) })).filter(x => x.v > 0);
  const eaten = date => (state.days[date] ? E.eatenOn(state.days, date) : { kcal: 0, protein: 0 });
  const key = (colour, name) => `<span style="display:inline-flex;align-items:center;gap:6px;margin-right:14px"><i style="width:12px;height:12px;background:${colour}"></i>${name}</span>`;
  const show = (spec, note) => {
    const rows = dates.map(date => [spec.bars?.find(x => x.date === date), spec.line?.find(x => x.date === date), date]).filter(r => r[0] || r[1]).reverse();
    return `${plot(spec)}<p class="small" style="margin-top:8px">${spec.bars ? key(BAR, spec.barName) : ''}${spec.line ? key(LINE, spec.lineName) : ''}</p>${note ? `<p class="small soft">${note}</p>` : ''}
      ${rows.length ? `<details><summary>Show the numbers</summary><ul>${rows.map(([b, l, date]) => `<li class="line small num"><span class="label">${nice(date)}</span><span>${[b && `${Math.round(b.v * 10) / 10} ${spec.unit}`, l && `${spec.lineName.toLowerCase()} ${Math.round(l.v * 10) / 10}`].filter(Boolean).join(' · ')}</span></li>`).join('')}</ul></details>` : '<p class="soft">Nothing logged yet.</p>'}`;
  };
  if (kind === 'calories') return show({ bars: pick(d => eaten(d).kcal), line: pick(d => targetsFor(d).kcal), unit: 'cal', barName: 'Eaten', lineName: 'Limit' }, 'The limit comes down as your weight trend does. Food shows only for days you logged.');
  if (kind === 'protein') return show({ bars: pick(d => eaten(d).protein), line: pick(d => targetsFor(d).protein), unit: 'g', barName: 'Eaten', lineName: 'Target' }, 'Shows only food you told the app about.');
  if (kind === 'sleep') return show({ bars: pick(d => +state.days[d]?.sleep || 0), line: pick(() => 7), unit: 'h', barName: 'Slept', lineName: 'Goal' });
  if (kind === 'xp') return show({ bars: pick(d => (state.days[d] ? xpFor(d) : 0)), line: pick(() => 50), unit: 'XP', barName: 'Earned', lineName: 'Penalty below' });
  const waist = pick(d => +state.days[d]?.waist || 0);
  return waist.length ? show({ line: waist, unit: 'in', lineName: 'Waist', zero: false }) : '<p class="soft">Save a waist measurement below and it graphs here.</p>';
}
function viewProgress() {
  const rows = E.trend(weights()), last = rows[rows.length - 1], first = rows[0], d = day(today());
  const pages = Math.max(1, Math.ceil(E.dayNumber(today()) / E.DAYS)), page = Math.min(pages, state.page || pages), begin = (page - 1) * E.DAYS;
  const cells = Array.from({ length: E.DAYS }, (_, i) => {
    const k = E.shift(E.START, begin + i), xp = state.days[k] ? xpFor(k) : 0;
    return `<i data-l="${xp >= 100 ? 4 : xp >= 80 ? 3 : xp >= 50 ? 2 : xp > 0 ? 1 : 0}" class="${k === today() ? 'now' : ''}" title="${nice(k)}: ${xp} XP"></i>`;
  }).join('');
  const weightGraph = `${last ? `<p class="num"><span class="big">${last.trend.toFixed(1)}</span> lb trend${rows.length > 1 ? `, ${(last.trend - first.trend).toFixed(1)} since ${nice(first.date)}` : ''}</p>` : ''}
    <div style="margin-top:10px">${chart(rows)}</div><p class="small soft" style="margin-top:8px">The line is your trend; it sets your calorie limit. Single days swing 2-4 lb from water and salt.</p>`;
  return `${splash('Progress')}${win('Graphs', `<div class="seg three" style="margin:0 0 14px" role="group" aria-label="Pick a graph">${Object.entries(GRAPHS).map(([k, name]) => `<button data-graph="${k}" class="${state.graph === k ? 'on' : ''}" aria-pressed="${state.graph === k}">${name}</button>`).join('')}</div>
    ${state.graph === 'weight' ? weightGraph : graph(state.graph)}`)}
  ${E.dayNumber(today()) > 0 ? window.Share?.section() || '' : ''}
  ${window.Season?.sections() || ''}
  ${win(page === 1 ? 'The 90 days' : `Days ${begin + 1} to ${begin + E.DAYS}`, `${pages > 1 ? `<div class="seg" style="margin:0 0 12px" role="group" aria-label="Pick a stretch of days">${Array.from({ length: pages }, (_, i) => `<button data-page="${i + 1}" class="${page === i + 1 ? 'on' : ''}" aria-pressed="${page === i + 1}">${i * E.DAYS + 1} to ${(i + 1) * E.DAYS}</button>`).join('')}</div>` : ''}<div class="grid90">${cells}</div><p class="small soft" style="margin-top:10px">Gold ring: all six quests. White: 80+ XP. Red: 50+. Dark red: something done.</p>`)}
  ${rewardsWindow()}
  ${relicsWindow()}
  ${win('Waist', `<label style="margin-top:0">At the navel, in inches, every 2 weeks<input id="waist" type="number" inputmode="decimal" step="0.25" value="${esc(d.waist || '')}"></label>
    <div class="row"><button data-act="waist">Save waist</button></div>
    <ul>${Object.keys(state.days).sort().filter(k => state.days[k].waist).map(k => `<li class="line num small">${nice(k)}: ${esc(state.days[k].waist)} in</li>`).join('')}</ul>`)}`;
}

// ---------- questionnaire ----------
const FIELDS = [
  ['About you'],
  ['sex', 'Sex (used for the calorie formula)', ['male', 'female']],
  ['age', 'Age', 'number', 13, 90],
  ['heightIn', 'Height', 'height'],
  ['weightLb', 'Current weight (lb)', 'number', 80, 450],
  ['goalLb', 'Goal weight (lb). Higher than now means building up', 'number', 80, 450],
  ['pace', 'Pace, if you are losing', [['standard', 'Standard: about 0.7% a week'], ['gentle', 'Gentle: about 0.5% a week, more food']]],
  ['medical', 'Any of these: pregnant or breastfeeding, eating disorder history, diabetes, heart, kidney or thyroid condition, or medication that affects weight?', [['', 'No'], ['yes', 'Yes (no calorie cut; ask your doctor first)']]],
  ['Your week'],
  ['start', 'Day 1 of your 90 days', 'date'],
  ['job', 'Outside the gym you mostly', [['desk', 'Sit'], ['mixed', 'Sit and stand'], ['feet', 'Stay on your feet']]],
  ['liftDays', 'Which days can you realistically train?', 'days'],
  ['equipment', 'Where you train', ['full gym', 'apartment or small gym', 'dumbbells at home', 'no equipment']],
  ['experience', 'Training experience', ['under 6 months', '6 months to 2 years', 'over 2 years']],
  ['sport', 'Do you play a sport?', [['none', 'No'], ...Object.entries(E.SPORTS).map(([k, v]) => [k, v[0]])]],
  ['soccerDays', 'Sport days (skip if none)', 'days'],
  ['soccerMin', 'Minutes each time', 'number', 10, 300],
  ['sleep', 'Usual hours of sleep', 'number', 3, 14],
  ['Food'],
  ['diet', 'Anything you leave out?', 'diet'],
  ['avoid', 'Other foods you will not eat, with commas', 'text'],
  ['foods', 'What do you eat on a normal day? With commas, so they are one tap to log.', 'text'],
  ['creatine', 'Do you take creatine?', [['', 'No'], ['yes', 'Yes']]],
  ['ramadan', 'Do you fast for Ramadan?', [['', 'No'], ['yes', 'Yes']]],
  ['Your head'],
  ['injuries', 'Injuries or pain to work around', 'text'],
  ['why', 'What should day 90 feel like?', 'text'],
];
const YESNO = ['ramadan', 'medical', 'creatine'];
const DEFAULTS = { sex: 'male', pace: 'standard', job: 'desk', liftDays: [1, 2, 4, 5], sport: 'none', soccerDays: [], soccerMin: 60, sleep: 7, equipment: 'full gym', diet: [] };
function viewYou() {
  const p = { ...DEFAULTS, start: today(), ...state.profile };
  const val = k => (YESNO.includes(k) ? (p[k] ? 'yes' : '') : p[k] ?? '');
  const field = ([key, label, type, min, max]) => {
    if (type === 'days') return `<fieldset style="border:0;margin-top:14px"><legend class="small" style="font-weight:700">${label}</legend><div class="chips days" style="margin-top:6px">${DOW.map((n, i) => `<label><input type="checkbox" name="${key}" value="${i}" ${p[key]?.includes(i) ? 'checked' : ''}>${n}</label>`).join('')}</div></fieldset>`;
    if (type === 'diet') return `<fieldset style="border:0;margin-top:14px"><legend class="small" style="font-weight:700">${label}</legend><div class="chips days" style="margin-top:6px">${Object.entries(Ideas.DIETS).map(([k, [n]]) => `<label><input type="checkbox" name="${key}" value="${k}" ${p[key]?.includes(k) ? 'checked' : ''}>${n}</label>`).join('')}</div></fieldset>`;
    if (type === 'date') return `<label>${label}<input name="${key}" type="date" required min="${[E.shift(today(), -400), val(key)].sort()[0]}" max="${E.shift(today(), 365)}" value="${esc(val(key))}"></label>`;
    if (type === 'height') return `<fieldset style="border:0;margin-top:14px"><legend class="small" style="font-weight:700">${label}</legend><div class="row" style="margin-top:6px"><input name="ft" type="number" inputmode="numeric" min="4" max="7" required placeholder="Feet" aria-label="Height, feet" value="${p[key] ? Math.floor(p[key] / 12) : ''}"><input name="in" type="number" inputmode="decimal" min="0" max="11.9" step="any" required placeholder="Inches" aria-label="Height, inches" value="${p[key] ? Math.round(p[key] % 12 * 10) / 10 : ''}"></div></fieldset>`;
    if (Array.isArray(type)) return `<label>${label}<select name="${key}">${type.map(o => { const [v, t] = Array.isArray(o) ? o : [o, o]; return `<option value="${v}" ${val(key) === v ? 'selected' : ''}>${t}</option>`; }).join('')}</select></label>`;
    if (type === 'text') return `<label>${label}<textarea name="${key}" rows="2">${esc(val(key))}</textarea></label>`;
    return `<label>${label}<input name="${key}" type="number" inputmode="decimal" min="${min}" max="${max}" step="any" required value="${esc(val(key))}"></label>`;
  };
  const t = state.profile && targetsFor(today());
  // a heading starts each group; all open the first time, folded after that
  const groups = FIELDS.reduce((all, f) => (f[1] ? all[all.length - 1].push(f) : all.push([f[0]]), all), []);
  const form = groups.map(([name, ...fields], i) => `<details class="win group" id="you-${i}" ${state.profile ? '' : 'open'}><summary>${name}</summary>${fields.map(field).join('')}</details>`).join('');
  return `${state.profile ? splash('You') : `<header class="hero tall">${cover()}<h1 class="day">Arise</h1><p class="rankline">90 days, built around you. Answer honestly and you get your plan.</p></header>${window.Install?.card() || ''}`}
  ${t ? `<div class="banner"><p class="num">Today: ${t.kcal} cal, ${t.protein} g protein. You burn about ${t.tdee} on an average day.</p>${t.noCut ? `<p class="small soft">No calorie cut: ${t.gain ? 'you are building up, so you eat a little above what you burn.' : 'your answers call for eating at maintenance while you build muscle.'}</p>` : ''}</div>` : ''}
  <form id="profile" novalidate ${!state.profile && window.Install?.first() ? 'hidden' : ''}>${form}<div class="row"><button class="primary wide">${state.profile ? 'Save changes' : 'Start my run'}</button></div>${state.profile ? '' : '<div class="row"><label class="pick"><input class="sr" type="file" id="restore" accept="application/json,.json">I have a backup</label></div>'}</form>
  ${state.profile ? `${win('Travel', `<ul>${(state.profile.trips || E.DEFAULT_TRIPS).map((x, i) => `<li class="line"><span class="label">${esc(x.name)}<br><span class="small soft">${nice(x.from)} to ${nice(x.to)}</span></span><button class="link" data-untrip="${i}" aria-label="Remove ${esc(x.name)}">Remove</button></li>`).join('') || '<li class="soft">No trips.</li>'}</ul>
    <label>Trip name<input id="t-name"></label><div class="row" style="margin-top:0;flex-wrap:nowrap"><label class="wide">Leave<input id="t-from" type="date"></label><label class="wide">Return<input id="t-to" type="date"></label></div>
    <div class="row"><button data-act="trip">Add trip</button></div>`)}
  ${win('Why these numbers', '<div class="row" style="margin-top:0"><button data-tab="science">See the science</button></div>')}
  ${win('Your data', `<p class="small soft">Everything stays on this phone. Nobody else can see it, and there is no copy anywhere, so save a backup now and then.</p>
    <div class="row"><button data-act="backup">Save a backup</button><label class="pick"><input class="sr" type="file" id="restore" accept="application/json,.json">Load a backup</label></div>`)}` : ''}`;
}

const ICONS = {
  today: ['Today', 'M12 3c2 4 6 5 6 10a6 6 0 0 1-12 0c0-3 2-4 3-6 1 2 2 2 3 1 1-2 0-3 0-5z'],
  food: ['Food', 'M5 3v7a3 3 0 0 0 6 0V3M8 3v18M17 3c-2 2-3 5-3 9h4v9M18 3v9'],
  plan: ['Plan', 'M5 4h14v17H5zM9 2v4M15 2v4M8 11h8M8 16h5'],
  progress: ['Progress', 'M3 4v16h18M7 15l4-5 3 3 6-7'],
  you: ['You', 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c1-4 4-6 8-6s7 2 8 6'],
};
const VIEWS = { today: viewToday, food: viewFood, plan: viewPlan, progress: viewProgress, you: viewYou };

let dirty = false; // answers changed but not saved yet
function render() {
  const tab = state.profile ? state.tab : 'you';
  // keep what is half-typed across a redraw of the same screen
  const typed = [...document.querySelectorAll('#view input[id]:not([type=file]),#view textarea[id],#sheet input[id]')].map(el => [el.id, el.value, el.defaultValue]);
  const same = $('#view').dataset.tab === tab;
  // a redraw must not shut what is being read
  const open = same ? [...document.querySelectorAll('#view details[id][open]')].map(el => el.id) : [];
  const slid = $('#deck')?.scrollLeft || 0;
  const caret = document.activeElement?.id === 'meal';
  const form = same && dirty && $('#profile');
  $('#view').innerHTML = VIEWS[tab]();
  if (form && $('#profile')) { form.hidden = $('#profile').hidden; $('#profile').replaceWith(form); }
  if (slid && $('#deck')) $('#deck').scrollLeft = slid;
  justCleared = '';
  drawSheet();
  if (tab === 'food' || tab === 'progress') jumpBar();
  for (const id of open) { const el = document.getElementById(id); if (el) el.open = true; }
  $('#view').dataset.tab = tab;
  if (same) for (const [id, v, was] of typed) { const el = $('#' + id); if (el && v !== was && el.defaultValue === was) el.value = v; }
  if (caret) $('#meal')?.focus({ preventScroll: true });
  hints();
  $('#nav').hidden = !state.profile;
  const lit = tab === 'science' ? 'plan' : tab;
  $('#nav').innerHTML = Object.entries(ICONS).map(([k, [label, path]]) => `<button data-tab="${k}" class="${k === lit ? 'on' : ''}" ${k === lit ? 'aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>${label}</button>`).join('');
}

// long pages get a row of shortcuts that stays on screen
function jumpBar() {
  const heads = [...document.querySelectorAll('#view .win>h2')];
  $('#view .splash')?.insertAdjacentHTML('afterend', `<div class="jump" role="group" aria-label="Jump to">${heads.map((h, i) => `<button data-goto="${i}">${esc(h.textContent)}</button>`).join('')}</div>`);
}

let toastTimer;
let alarm = 0; // for a moment after something failed, a cheerful message must not cover it
function toast(msg, failed) {
  if (failed) alarm = Date.now() + 1500; else if (Date.now() < alarm) return;
  $('#toast').textContent = msg;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('#toast').textContent = ''; }, 5000);
}

function celebrate(mark, title, note = 'Tap to keep going') {
  const el = document.createElement('div');
  el.className = 'rankup';
  el.innerHTML = `<b>${mark}</b><h1>${title}</h1><p>${note}</p>`;
  el.onclick = () => el.remove();
  document.body.append(el);
}

// What the next two weeks look like, and what a change to one day did to the others
const ahead = () => Array.from({ length: 14 }, (_, i) => E.shift(today(), i)).map(date => [date, E.workout(date, state.profile, state.days)]);
function replanned(before) {
  const moved = ahead().filter(([, w], i) => w.split(' ')[0] !== before[i][1].split(' ')[0]).map(([date, w]) => `${nice(date)} is now ${w}`);
  return moved.length ? `Plan adjusted. ${moved.slice(0, 4).join('. ')}.${moved.length > 4 ? ' More in Plan.' : ''}` : 'Saved. The other days stay the same.';
}
// S rank is saved the day it is earned, so water weight can never take it back
function crown() {
  if (!state.profile || state.profile.sRank || rankNow().letter !== 'S') return;
  state.profile.sRank = today();
  saveProfile(); render();
  window.Season?.finale();
}
function change(mutate, date = today()) {
  const before = rankNow().level, had = badges().filter(b => b.earned).map(b => b.id);
  const foe = () => E.bossOn(state.profile, state.days, date), stood = foe()?.beaten, full = () => questsFor(date).every(q => q.done), was = full();
  mutate();
  render();
  const after = rankNow();
  if (!was && full()) celebrate('勝', 'All six cleared', `You won ${date === today() ? 'today' : nice(date)}. Tap to keep going`);
  if (foe()?.beaten && !stood) celebrate(foe().glyph, `You beat ${foe().name}`, `+${foe().xp} XP. Tap to keep going`);
  if (after.level > before) celebrate(after.letter, `Rank up: ${after.title}`);
  crown();
  for (const b of badges().filter(x => x.earned && !had.includes(x.id))) {
    celebrate('+1', `Unlocked: ${b.name}`, b.reward === 'cheat' ? 'You earned a cheat day.' : esc(state.profile.loot?.[b.id] ? `Go get it: ${state.profile.loot[b.id]}` : 'You earned a treat. Name it in Progress.'));
  }
}

const num = id => { const v = parseFloat($('#' + id).value); return Number.isFinite(v) && v >= 0 ? v : null; };
async function copy(text) {
  try { await navigator.clipboard.writeText(text); toast(`Copied ${text}.`); } catch { toast(`Copy did not work. The number is ${text}.`); }
}
const ACTS = {
  vitals() {
    const w = num('w'), sh = num('sh'), sm = num('sm');
    if (w !== null && (w < 80 || w > 450)) return toast('Weight should be in pounds, between 80 and 450.');
    if (oddWeight(w, state.log)) return;
    if (sm !== null && sm >= 60) return toast('Minutes should be under 60.');
    const s = sh === null && sm === null ? null : Math.round(((sh || 0) + (sm || 0) / 60) * 100) / 100;
    if (s !== null && s > 16) return toast('Sleep should be under 16 hours.');
    const d = state.log;
    state.sheet = state.back || ''; state.log = today();
    change(() => { Object.assign(day(d), { weight: w || undefined, sleep: s ?? undefined }); saveDay(d); }, d);
    toast('Recorded.');
  },
  waist() { const v = num('waist'); if (!v) return toast('Enter your waist in inches.'); change(() => { day(today()).waist = v; saveDay(today()); }); },
  more() { state.seed++; render(); },
  clear() { state.result = null; render(); },
  groceries() { buildList(); },
  need() { stock('need', typedNames()); },
  got() { stock('got', typedNames()); },
  shake() { change(() => addMeal({ query: 'Protein shake', items: [{ kcal: 120, protein: 24 }] })); },
  typed() {
    const name = $('#m-name').value.trim() || 'Quick add', kcal = num('m-kcal'), protein = num('m-protein') || 0;
    if (kcal === null || kcal > 4000 || protein > 300) return toast('Enter calories up to 4000 and protein up to 300 g.');
    if (name !== 'Quick add') remember(name, Math.round(kcal), Math.round(protein));
    $('#m-name').value = $('#m-kcal').value = $('#m-protein').value = '';
    change(() => addMeal({ query: name, items: [{ kcal: Math.round(kcal), protein: Math.round(protein) }] }));
  },
  ate() {
    const r = state.result, typed = [];
    if (!r) return;
    for (const a of r.asks) {
      const kcal = num(`ask-k-${a.id}`), protein = num(`ask-p-${a.id}`) || 0, box = $(`#ask-k-${a.id}`);
      if (kcal === null) { box.focus(); return toast(`Type the calories for "${a.name}", or tap Leave out.`); }
      if (kcal > 4000 || protein > 300) { box.focus(); return toast('Enter calories up to 4000 and protein up to 300 g.'); }
      typed.push({ own: a.own, name: a.name, kcal: Math.round(kcal), protein: Math.round(protein) });
    }
    const items = [...r.items, ...typed];
    if (!items.length) return ACTS.clear();
    typed.filter(x => !x.own).forEach(x => remember(x.name.charAt(0).toUpperCase() + x.name.slice(1), x.kcal, x.protein));
    if ($('#meal')) $('#meal').value = '';
    state.result = null;
    change(() => addMeal({ query: items.map(x => x.name).join(', '), items }));
  },
  lookup() { const text = $('#meal').value.trim(); if (!text) return toast('Type what you ate first.'); lookup(text); },
  async backup() {
    const data = JSON.stringify({ app: 'awakening-90', saved: new Date().toISOString(), data: local.read(), photos: await window.Season?.exportPhotos() || {} });
    const file = new File([data], `awakening-90-backup-${today()}.json`, { type: 'application/json' });
    try { if (navigator.canShare?.({ files: [file] })) return await navigator.share({ files: [file] }); } catch (e) { if (e?.name === 'AbortError') return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  },
  chest(b) {
    const d = b?.dataset.date || today(), c = E.chestOn(state.profile, state.days, d);
    if (!c?.ready || c.open) return render();
    change(() => { day(d).chest = { id: c.item?.id || null, xp: c.xp, ...(c.recharge ? { recharge: c.recharge.id } : {}) }; saveDay(d); }, d);
    if (c.item) celebrate(c.item.glyph, c.item.name, `${c.item.rarity} relic, +${c.xp} XP<br>${c.item.story}`);
    else if (c.recharge) celebrate(c.recharge.glyph, `${c.recharge.name} wakes again`, `Its power is back, +${c.xp} XP`);
    else celebrate(`+${c.xp}`, 'Every relic is yours');
  },
  cheat() {
    const d = today();
    if (cheatsLeft(badges()) < 1 || targetsFor(d).travelling || E.penaltyDue(state.profile, state.days, d)) return;
    change(() => { day(d).cheat = true; saveDay(d); });
  },
  uncheat() { const d = today(); change(() => { delete day(d).cheat; saveDay(d); }); },
  trip() {
    const name = $('#t-name').value.trim() || 'Trip', from = $('#t-from').value, to = $('#t-to').value;
    if (!from || !to || to < from) return toast('Pick a leave date and a return date after it.');
    state.profile.trips = [...(state.profile.trips || E.DEFAULT_TRIPS), { name, from, to }];
    saveProfile(); render();
  },
};

document.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  const { tab, jump, act, type, quest, copy: text, untrip, claim, unclaim, unmeal, catchup: boost, portion: part, meal: mealAt, step, again: repeat, stock: pantry, graph: pickGraph } = b.dataset;
  if (b.dataset.flip !== undefined) { artBy = (artBy || 0) + 1; try { localStorage.setItem('a90art', JSON.stringify({ date: today(), by: artBy })); } catch { /* only for this visit then */ } return render(); }
  if (b.dataset.sheet === 'finale') return window.Season?.finale();
  if (b.dataset.page) { state.page = +b.dataset.page; return render(); }
  if (b.dataset.sheet !== undefined) { state.sheet = b.dataset.sheet; state.back = b.dataset.on ? 'late' : ''; if (!state.sheet) state.log = today(); else if (b.dataset.on) state.log = b.dataset.on; render(); return; }
  if (b.dataset.goto !== undefined) { document.querySelectorAll('#view .win>h2')[+b.dataset.goto]?.parentElement.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); return; }
  if (tab) { state.sheet = ''; state.tab = tab; state.log = b.dataset.on || today(); render(); scrollTo(0, 0); if (jump) { const el = document.getElementById(jump); el?.scrollIntoView({ block: jump === 'meal' ? 'center' : 'start' }); if (jump === 'meal') el.focus({ preventScroll: true }); } }
  else if (act) ACTS[act](b);
  else if (quest) {
    const d = b.dataset.date || state.date, late = d !== today(); // the day on screen, even if midnight passed while it was open
    change(() => {
      const x = day(d), b = E.eventOn(state.profile, state.days, d), had = x.meal;
      const sp = quest === 'special' && E.specialOn(state.profile, state.days, d);
      if (quest === 'special') { if (!sp) return; x.special = x.special ? false : { id: sp.id, xp: sp.xp }; }
      else if (quest !== 'bonus') x[quest] = !x[quest];
      else if (!x.bonus && b && !E.gateOpen(b, late ? -1 : nowHour())) return toast('This gate is not open right now.');
      else x.bonus = x.bonus || !b ? false : { id: b.id, xp: b.xp, meal: b.meal };
      if (x[quest]) justCleared = quest;
      saveDay(d);
      if (x.meal && !had) celebrate('+1', 'Cheat meal unlocked', late ? `It counts for ${nice(d)}. That day’s limit went up.` : 'Enjoy it today. Your limit went up.');
      else if (sp && x.special) celebrate(sp.glyph, sp.name, `+${sp.xp} XP. Tap to keep going`);
      else if (quest === 'bonus' && x.bonus) celebrate(`+${x.bonus.xp}`, `Cleared: ${b.name}`);
    }, d);
    if (late) toast(`Saved to ${nice(d)}.`);
  }
  else if (type) {
    const d = b.dataset.date || today(), before = ahead();
    change(() => { if (type === 'auto') delete day(d).type; else day(d).type = type; saveDay(d); });
    toast(replanned(before));
  }
  else if (repeat !== undefined) { const m = againList()[+repeat]; if (m) change(() => addMeal({ query: m.name, items: [{ kcal: m.kcal, protein: m.protein }] })); }
  else if (pantry) stock(pantry, [b.dataset.name]);
  else if (boost !== undefined) { const m = catchUpList().list[+boost]; if (m) change(() => addMeal({ query: m.name, items: [{ kcal: m.kcal, protein: m.protein }], date: today() })); }
  else if (part !== undefined) {
    const d = day(state.log), i = +mealAt, m = (d.meals || [])[i], f = +part;
    if (m && E.PORTIONS.includes(f) && (m.portion || 1) !== f) {
      change(() => { d.meals[i] = E.portion(m, f); saveDay(state.log); });
      toast(`${d.meals[i].name}: ${f === 1 ? 'whole portion' : `${PART[f][0]} portion`}, ${d.meals[i].kcal} cal and ${d.meals[i].protein} g protein.`);
    }
  }
  else if (unmeal !== undefined) { const d = day(state.log), [gone] = (d.meals || []).splice(+unmeal, 1); if (gone) saveDay(state.log); render(); }
  else if (step) { const to = E.shift(state.log, +step); if (to <= today()) { state.log = to; render(); } }
  else if (b.dataset.kind) { state.kind = b.dataset.kind; render(); }
  else if (b.dataset.idea) { const m = ideasNow().list[+b.dataset.idea]; if (m) change(() => addMeal({ query: m.name, items: [m], date: today() })); }
  else if (b.dataset.usual) { const x = usuals().items[+b.dataset.usual]; if (x) change(() => addMeal({ query: x.name, items: [x] })); }
  else if (b.dataset.teach) { state.result = { query: b.dataset.teach, items: [], asks: [{ id: `${Date.now()}`, name: b.dataset.teach }] }; render(); $('#result').scrollIntoView({ block: 'start' }); }
  else if (b.dataset.forget) { state.profile.meals = state.profile.meals.filter(m => m.name !== b.dataset.forget); saveProfile(); ready(); render(); }
  else if (b.dataset.hint) takeHint(b.dataset.hint);
  else if (b.dataset.size) { resize(state.result.items[+b.dataset.item], +b.dataset.size); render(); }
  else if (b.dataset.dropItem) { state.result.items.splice(+b.dataset.dropItem, 1); if (!state.result.items.length && !state.result.asks.length) state.result = null; render(); }
  else if (b.dataset.own) { const [x] = state.result.items.splice(+b.dataset.own, 1), id = `${Date.now()}`; state.result.asks.push({ id, own: true, name: `${x.name}, ${amountOf(x)}` }); render(); $(`#ask-k-${id}`).focus(); }
  else if (b.dataset.unask) { state.result.asks = state.result.asks.filter(a => a.id !== b.dataset.unask); if (!state.result.items.length && !state.result.asks.length) state.result = null; render(); }
  else if (b.dataset.swapmove) {
    const p = state.profile, x = E.PROGRAM[b.dataset.w][+b.dataset.swapmove], all = E.options(x, p), next = (all.indexOf(E.swap(x, p) || all[0]) + 1) % all.length;
    p.moves = { ...p.moves }; if (next) p.moves[x] = all[next]; else delete p.moves[x];
    saveProfile(); render();
  }
  else if (b.dataset.relic) { const r = E.relics(state.days).find(x => x.id === b.dataset.relic); if (r) { state.relic = state.relic === r.id ? '' : r.id; render(); } }
  else if (pickGraph) { state.graph = pickGraph; render(); }
  else if (claim) { state.profile.claimed = { ...state.profile.claimed, [claim]: today() }; saveProfile(); render(); }
  else if (unclaim) { delete state.profile.claimed[unclaim]; saveProfile(); render(); }
  else if (text) copy(text);
  else if (untrip !== undefined) { state.profile.trips = (state.profile.trips || E.DEFAULT_TRIPS).filter((_, i) => i !== +untrip); saveProfile(); render(); }
});

document.addEventListener('input', e => { if (e.target.closest('#profile') && e.target.type !== 'file') dirty = true; if (e.target.id === 'meal') hints(); });
// a backup replaces what is on this phone, so it asks first
// A backup is a file someone could have edited, so nothing in it is trusted: numbers must be numbers, dates real dates, and text cannot hold markup.
const NUMBERS = ['kcal', 'protein', 'weight', 'sleep', 'waist', 'xp', 'min', 'goals', 'assists', 'legs', 'energy', 'hunger', 'sore', 'at', 'portion', 'age', 'heightIn', 'weightLb', 'goalLb', 'soccerMin', 'proteinPerKg', 'legRest'];
const realDate = s => /^\d{4}-\d\d-\d\d$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s;
function tidy(v, key = '', deep = 0) {
  if (deep > 8) return undefined;
  if (typeof v === 'string') return NUMBERS.includes(key) ? (v.trim() && Number.isFinite(+v) ? +v : undefined) : v.replace(/[<>]/g, '').replace(/"/g, '”').slice(0, 2000);
  if (Array.isArray(v)) return NUMBERS.includes(key) ? undefined : v.slice(0, 2000).map(x => tidy(x, '', deep + 1)).filter(x => x !== undefined && x !== null);
  if (v && typeof v === 'object') return NUMBERS.includes(key) ? undefined : Object.fromEntries(Object.entries(v).filter(([k]) => !/[<>"]|^__proto__$/.test(k)).map(([k, x]) => [k, tidy(x, k, deep + 1)]).filter(([, x]) => x !== undefined));
  return v;
}
function readBackup(x) {
  if (x?.app !== 'awakening-90' || typeof x.data?.['profile/me'] !== 'object') return null;
  const p = tidy(x.data['profile/me']), out = {}, things = v => (Array.isArray(v) ? v.filter(o => o && typeof o === 'object' && !Array.isArray(o)) : []);
  const between = (v, a, b) => typeof v === 'number' && v >= a && v <= b, week = v => (Array.isArray(v) ? v.map(Number).filter(n => Number.isInteger(n) && n >= 0 && n < 7) : []);
  if (!p || !between(p.age, 13, 110) || !between(p.heightIn, 48, 96) || !between(p.weightLb, 80, 450) || !between(p.goalLb, 80, 450) || !realDate(p.start) || Math.abs(E.day(p.start) - E.day(today())) > 1500) return null;
  p.liftDays = week(p.liftDays); p.soccerDays = week(p.soccerDays);
  p.diet = Array.isArray(p.diet) ? p.diet.filter(d => Ideas.DIETS[d]) : [];
  p.trips = things(p.trips).filter(t => realDate(t.from) && realDate(t.to));
  p.meals = things(p.meals).filter(m => typeof m.name === 'string' && between(m.kcal, 0, 9000) && between(m.protein, 0, 900));
  p.pantry = things(p.pantry).filter(m => typeof m.name === 'string');
  p.was = things(p.was).filter(w => realDate(w.until)).map(w => ({ ...w, liftDays: week(w.liftDays), soccerDays: week(w.soccerDays) }));
  for (const k of ['moves', 'loot']) if (p[k] && (typeof p[k] !== 'object' || Array.isArray(p[k]))) delete p[k];
  for (const k of ['avoid', 'foods', 'injuries', 'why', 'sport', 'job', 'equipment', 'experience', 'pace', 'sex']) if (k in p && typeof p[k] !== 'string') delete p[k];
  out['profile/me'] = p;
  for (const [path, v] of Object.entries(x.data)) {
    const date = path.slice(5), d = path.startsWith('days/') && realDate(date) && v && typeof v === 'object' && !Array.isArray(v) ? tidy(v) : null;
    if (!d) continue;
    if ('meals' in d) d.meals = things(d.meals).filter(m => typeof m.name === 'string' && between(m.kcal, 0, 9000) && between(m.protein, 0, 900));
    out[path] = d;
  }
  return out;
}
async function restore(file) {
  let x = null, data = null;
  try { x = JSON.parse(await file.text()); data = readBackup(x); } catch { /* told below */ }
  if (!data) return toast('That file is not an Awakening 90 backup, or it is damaged. Nothing was changed.');
  if (state.profile && !confirm('Replace everything on this phone with the backup?')) return;
  const kept = { profile: state.profile, days: state.days };
  // a trial run: every screen has to work before the old data is replaced
  try {
    state.profile = data['profile/me']; state.days = {};
    for (const [path, v] of Object.entries(data)) if (path.startsWith('days/')) state.days[path.slice(5)] = v;
    ready(); Object.values(VIEWS).forEach(view => view()); E.progress(state.profile, state.days, today());
    localStorage.setItem('a90', JSON.stringify(data));
  } catch (e) {
    Object.assign(state, kept); ready(); render();
    return toast(e?.name === 'QuotaExceededError' ? 'Not loaded. This phone is out of storage for the app.' : 'That backup is damaged. Nothing was changed.');
  }
  dirty = false;
  await window.Season?.importPhotos(x.photos && typeof x.photos === 'object' ? x.photos : {});
  await load(); state.tab = 'today'; render(); scrollTo(0, 0); toast('Backup loaded.');
}
document.addEventListener('change', e => {
  if (e.target.id === 'restore' && e.target.files[0]) { restore(e.target.files[0]); e.target.value = ''; return; }
  const id = e.target.dataset.loot;
  if (!id) return;
  state.profile.loot = { ...state.profile.loot, [id]: e.target.value.trim() };
  e.target.defaultValue = e.target.value;
  saveProfile();
  toast('Reward saved.');
});

document.addEventListener('submit', e => {
  e.preventDefault();
  if (e.target.id !== 'profile') return;
  const form = e.target, data = new FormData(form);
  const bad = [...form.querySelectorAll('input[type=number],input[type=date]')].find(i => !i.checkValidity());
  if (bad) { bad.closest('details').open = true; bad.focus(); return toast(bad.type === 'date' ? 'Pick a date for day 1, within a year of today.' : `Check "${bad.getAttribute('aria-label') || bad.closest('label').textContent.trim()}": enter a number from ${bad.min} to ${bad.max}.`); }
  const tall = +data.get('ft') * 12 + +data.get('in'), low = Math.ceil(18.5 * (tall * 0.0254) ** 2 / 0.45359237);
  const young = +data.get('age') < 18 && +data.get('goalLb') < +data.get('weightLb');
  if (!young && +data.get('goalLb') < Math.min(low, +data.get('weightLb'))) { const box = form.elements.goalLb; box.closest('details').open = true; box.focus(); return toast(`That goal is underweight for your height. Pick ${low} lb or more.`); }
  const p = { ...state.profile };
  for (const [key, label, type] of FIELDS) {
    if (!label) continue;
    if (type === 'days') p[key] = data.getAll(key).map(Number);
    else if (type === 'diet') p[key] = data.getAll(key);
    else if (type === 'height') p[key] = tall;
    else p[key] = type === 'number' ? +data.get(key) : String(data.get(key)).slice(0, 600);
  }
  for (const k of YESNO) p[k] = !!p[k];
  if (p.sport === 'none') p.soccerDays = [];
  if (young) p.goalLb = p.weightLb; // no weight loss goals under 18
  const first = !state.profile, old = state.profile;
  if (!first) p.was = E.changed(state.profile, p, today());
  state.profile = p;
  dirty = false;
  saveProfile(); ready();
  // a new current weight is a weigh-in once the scale is in use
  if (!first && p.weightLb !== +old.weightLb && weights().length) { day(today()).weight = p.weightLb; saveDay(today()); }
  if (first) navigator.storage?.persist?.().catch(() => {}); // asks the browser never to clear this app
  if (first) state.tab = 'today';
  render(); scrollTo(0, 0);
  toast(young ? 'Under 18 there is no weight loss goal here, so you eat what you burn. If you want to lose weight, ask your doctor.' : first ? 'Your plan is ready.' : 'Saved.');
});

document.addEventListener('click', e => { if (e.target.id === 'sheet') { state.sheet = ''; state.log = today(); render(); } });
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && state.sheet) { state.sheet = ''; state.log = today(); return render(); }
  if (e.key === 'Tab' && state.sheet) { const all = [...$('#sheet').querySelectorAll('button,input')], end = e.shiftKey ? all[0] : all[all.length - 1]; if (document.activeElement === end) { e.preventDefault(); (e.shiftKey ? all[all.length - 1] : all[0]).focus(); } }
  if (e.key !== 'Enter') return;
  if (['w', 'sh', 'sm'].includes(e.target.id)) ACTS.vitals();
});
// coming back on a new day starts fresh, which also picks up the newest version of the app
let openedOn = today();
document.addEventListener('visibilitychange', async () => {
  if (document.hidden || !state.profile) return;
  if (openedOn !== today()) {
    if (navigator.onLine) return location.reload();
    openedOn = state.date = state.log = today(); artBy = null; state.result = null;
  }
  try { await load(); render(); crown(); } catch { toast('Could not read your data. Close the app and open it again.'); }
});

load().then(() => { render(); crown(); }).catch(() => {
  // never show an empty questionnaire over data that failed to load
  $('#view').innerHTML = '<p style="padding-top:40px">Could not load your data. Close the app and open it again. Nothing was changed.</p>';
});
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
