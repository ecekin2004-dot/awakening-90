/* global E, $, esc, nice, today, state, win, icon, render, toast, change, day, saveDay, celebrate, plot, aura, dayPicker, num, game, oddWeight, JOBS, SHEETS, weights, weightOn, targetsFor, nowHour, xpFor */
// Progress photos, the weekly check-in, the sport log, relic powers and the day 90 finale. The rules live in engine.js.
window.Season = (() => {
  JOBS.unshift(
    [/^progress photos/i, 'violet', 'M4 7h4l2-3h4l2 3h4v13H4zM12 10a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z'],
    [/^weekly check-in|^check-ins/i, 'violet', 'M5 4h14v17H5zM9 2v4M15 2v4M8 13l3 3 5-6'],
    [/^log |^your sessions/i, 'teal', 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 3'],
    [/^the road/i, 'gold', 'M9 21l2-18M15 21l-2-18M12 17v2M12 11v2'],
  );
  state.photos = {}; state.draft = {}; state.cmp = {};
  const SIDES = { front: 'Front', side: 'Side' };
  const urls = {}; // date/side to a picture address that works while the app is open
  const src = id => urls[id] || '';
  const lb = v => (Math.round(v * 10) / 10).toFixed(1);
  const reduced = () => matchMedia('(prefers-reduced-motion:reduce)').matches;

  // ---------- storage: pictures sit in this phone's own database, next to nothing else ----------
  const store = (mode, act) => new Promise((done, fail) => {
    const open = indexedDB.open('a90photos', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('photos');
    open.onerror = () => fail(open.error);
    open.onsuccess = () => {
      const base = open.result, t = base.transaction('photos', mode), ask = act(t.objectStore('photos'));
      t.oncomplete = () => { base.close(); done(ask?.result); };
      t.onerror = t.onabort = () => { base.close(); fail(t.error); };
    };
  });
  const show = (key, bytes) => {
    const [date, side] = key.split('/');
    if (urls[key]) URL.revokeObjectURL(urls[key]);
    urls[key] = URL.createObjectURL(new Blob([bytes], { type: 'image/jpeg' }));
    state.photos[date] = { ...state.photos[date], [side]: key };
  };
  let read = false;
  async function load() {
    if (read) return;
    try {
      const keys = await store('readonly', s => s.getAllKeys()), all = await store('readonly', s => s.getAll());
      keys.forEach((k, i) => show(k, all[i]));
      read = true;
    } catch { /* read again next open */ }
  }
  async function exportPhotos() {
    const out = {};
    for (const key of Object.keys(urls)) {
      const blob = await (await fetch(urls[key])).blob();
      out[key] = await new Promise((done, fail) => { const r = new FileReader(); r.onload = () => done(r.result); r.onerror = fail; r.readAsDataURL(blob); });
    }
    return out;
  }
  async function importPhotos(all) {
    try {
      // everything is read before anything is replaced, so a damaged backup changes nothing
      const fresh = [];
      for (const [key, data] of Object.entries(all)) {
        if (!/^\d{4}-\d\d-\d\d\/(front|side)$/.test(key) || !/^data:image\/jpeg;base64,/.test(data)) continue;
        fresh.push([key, Uint8Array.from(atob(data.split(',')[1]), c => c.charCodeAt(0)).buffer]);
      }
      await store('readwrite', s => { s.clear(); fresh.forEach(([key, bytes]) => s.put(bytes, key)); });
      Object.values(urls).forEach(u => URL.revokeObjectURL(u)); Object.keys(urls).forEach(k => delete urls[k]); state.photos = {}; state.cmp = {};
      fresh.forEach(([key, bytes]) => show(key, bytes));
      read = true;
    } catch { toast('Your plan and logs are loaded, but the photos in that backup could not be.', true); }
  }
  // redrawn at a smaller size on the device, which also leaves location and camera details behind
  async function shrink(file) {
    let img;
    try { img = await createImageBitmap(file); } catch {
      img = new Image();
      const url = URL.createObjectURL(file);
      try { img.src = url; await img.decode(); } finally { setTimeout(() => URL.revokeObjectURL(url), 2000); }
    }
    const w = img.width || img.naturalWidth, h = img.height || img.naturalHeight, k = Math.min(1, 1400 / Math.max(w, h));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise(done => c.toBlob(done, 'image/jpeg', 0.85));
    if (!blob) throw new Error('no picture');
    return blob;
  }
  async function addPhoto(date, side, file) {
    if (state.shot) return;
    if (!/^\d{4}-\d\d-\d\d$/.test(date) || date > today()) return toast('Pick a date that is not in the future.');
    state.shot = side; render();
    let bytes = null;
    try { bytes = await (await shrink(file)).arrayBuffer(); } catch { toast('This picture could not be read. Try another one.'); }
    if (bytes) try {
      await store('readwrite', s => s.put(bytes, `${date}/${side}`));
      show(`${date}/${side}`, bytes); state.cmp = {};
      toast('Photo saved.');
    } catch { toast('Photo not saved. This phone may be out of storage.'); }
    state.shot = ''; render();
  }
  async function dropPhoto(date, side) {
    const key = `${date}/${side}`;
    try {
      await store('readwrite', s => s.delete(key));
      URL.revokeObjectURL(urls[key]); delete urls[key];
      delete state.photos[date][side];
      if (!state.photos[date].front && !state.photos[date].side) delete state.photos[date];
      toast('Photo removed.');
    } catch { toast('Not removed. Try again.'); }
    state.drop = ''; state.cmp = {}; render();
  }

  // ---------- photos ----------
  const dates = side => Object.keys(state.photos).filter(d => src(state.photos[d][side])).sort();
  const shot = (date, side, cls = '') => `<img class="${cls}" src="${src(state.photos[date][side])}" alt="${SIDES[side]} photo, ${nice(date)}" loading="lazy" decoding="async">`;
  const adder = (side, date, label) => `<label class="pick ${state.shot ? 'off' : ''}"><input class="sr" type="file" accept="image/*" data-shot="${side}" data-date="${date}" ${state.shot ? 'disabled' : ''}>${state.shot === side ? 'Saving…' : label}</label>`;
  function compare() {
    const side = dates(state.cmp.side || 'front').length ? state.cmp.side || 'front' : dates('front').length ? 'front' : 'side', list = dates(side);
    if (!list.length) return '';
    const both = dates('front').length && dates('side').length;
    const seg = both ? `<div class="seg" style="margin:0 0 12px" role="group" aria-label="Which photo">${Object.entries(SIDES).map(([k, n]) => `<button data-side="${k}" class="${k === side ? 'on' : ''}" aria-pressed="${k === side}">${n}</button>`).join('')}</div>` : '';
    if (list.length < 2) return `${seg}<figure class="duel">${shot(list[0], side)}</figure><p class="small soft" style="margin-top:8px">${nice(list[0])}. Add another in a few weeks and you can slide between them.</p>`;
    const a = list.includes(state.cmp.a) ? state.cmp.a : list[0], b = list.includes(state.cmp.b) ? state.cmp.b : list[list.length - 1], x = state.cmp.x ?? 50;
    const pick = (id, at, label) => `<label style="margin-top:12px">${label}<select data-cmp="${id}">${list.map(d => `<option value="${d}" ${d === at ? 'selected' : ''}>${nice(d)}</option>`).join('')}</select></label>`;
    const known = d => weights().some(w => w.date <= d), change = known(a) && known(b) ? weightOn(b) - weightOn(a) : null, days = Math.abs(E.day(b) - E.day(a));
    return `${seg}<figure class="duel" style="--x:${x}%">${shot(a, side)}${shot(b, side, 'over')}<i aria-hidden="true"></i><input type="range" min="0" max="100" value="${x}" data-wipe aria-label="Slide between the two photos"></figure>
      <div class="two">${pick('a', a, 'Left')}${pick('b', b, 'Right')}</div>
      <p class="small soft num" style="margin-top:8px">${days} day${days === 1 ? '' : 's'} apart${change === null ? '' : `, trend weight ${change > 0 ? '+' : ''}${lb(change)} lb`}.</p>`;
  }
  function photosWindow() {
    const all = Object.keys(state.photos).filter(d => src(state.photos[d].front) || src(state.photos[d].side)).sort().reverse(), on = state.shotDate || today(), have = state.photos[on] || {};
    return win('Progress photos', `${compare() || `<p class="small soft">Same spot, same light, same time of day. One every week or two is enough.</p>`}
      <label>Date of the photo<input id="ph-date" type="date" max="${today()}" value="${on}"></label>
        <div class="row">${adder('front', on, have.front ? 'Replace front' : 'Add front')}${adder('side', on, have.side ? 'Replace side' : 'Add side')}</div>
        <p class="small soft" style="margin-top:10px">They stay on this phone. Nobody sees them unless you add them to a picture you share or send someone your backup.</p>
      ${all.length ? `<details id="ph-all"><summary>All photos (${all.length} ${all.length === 1 ? 'date' : 'dates'})</summary><ul>${all.map(d => `<li class="line"><span class="label">${nice(d)}<br>${Object.keys(SIDES).filter(s => src(state.photos[d][s])).map(s => { const key = `${d}/${s}`; return `<span class="mini">${shot(d, s)}<button class="${state.drop === key ? 'primary' : 'link'}" data-drop="${key}">${state.drop === key ? 'Remove for good' : `Remove ${SIDES[s].toLowerCase()}`}</button></span>`; }).join('')}</span></li>`).join('')}</ul></details>` : ''}`, 'photos');
  }

  // ---------- small form parts ----------
  // choices sit in state.draft until saved, so a redraw keeps them
  const scale = (form, key, label, low, high, now) => `<div class="scale"><p class="small"><b>${label}</b> <span class="soft">1 ${low}, 5 ${high}</span></p><div class="seg" style="grid-template-columns:repeat(5,1fr);margin-top:6px" role="group" aria-label="${label}">${[1, 2, 3, 4, 5].map(v => `<button data-rate="${form}/${key}/${v}" class="${now === v ? 'on' : ''}" aria-pressed="${now === v}">${v}</button>`).join('')}</div></div>`;
  const drafted = (form, saved) => ({ ...saved, ...state.draft[form] });

  // ---------- weekly check-in ----------
  const checkDate = () => (state.profile ? E.checkinDate(today(), state.profile) : null);
  function checkinSheet() {
    const on = checkDate();
    if (!on) return '';
    const saved = state.days[on]?.checkin, d = state.days[today()] || {}, c = drafted('checkin', saved), have = state.photos[today()] || {};
    if (saved && !state.draft.checkin) return win('Weekly check-in', `${saved.verdict ? `<p class="ai" style="margin-top:0">${esc(saved.verdict)}</p>` : `<p>Saved, +${E.CHECKIN_XP} XP.</p>`}
      <p class="small soft num" style="margin-top:12px">Energy ${esc(saved.energy)}, hunger ${esc(saved.hunger)}, soreness ${esc(saved.sore)}${saved.note ? `. ${esc(saved.note)}` : ''}</p>
      <div class="row"><button data-do="recheck">Change my answers</button></div>
      ${window.Share ? '<div class="row"><button class="primary wide" data-sheet="share">Share your week with friends</button></div>' : ''}`);
    return win('Weekly check-in', `<p class="small soft">How the week really went. Skipping it costs nothing.</p>
      <div class="two"><label>Weight today (lb)<input id="ci-weight" type="number" inputmode="decimal" step="0.1" value="${esc(d.weight || '')}"></label><label>Waist (in)<input id="ci-waist" type="number" inputmode="decimal" step="0.25" value="${esc(d.waist || '')}"></label></div>
      ${scale('checkin', 'energy', 'Energy', 'empty', 'full', c.energy)}${scale('checkin', 'hunger', 'Hunger', 'none', 'constant', c.hunger)}${scale('checkin', 'sore', 'Soreness', 'none', 'wrecked', c.sore)}
      <label>Anything else?<input id="ci-note" maxlength="200" placeholder="Slept badly, skipped Thursday" value="${esc(saved?.note || '')}"></label>
      <div class="row">${adder('front', today(), have.front ? 'Replace today’s photo' : 'Add a photo')}</div>
      <div class="row"><button class="primary wide" data-do="checkin">Save${saved ? '' : `, +${E.CHECKIN_XP} XP`}</button></div>`);
  }
  function saveCheckin() {
    const on = checkDate(), c = on && drafted('checkin', state.days[on]?.checkin);
    if (!on) { state.sheet = ''; return render(); }
    if (!c.energy || !c.hunger || !c.sore) return toast('Pick a number for energy, hunger and soreness.');
    const w = num('ci-weight'), waist = num('ci-waist'), note = $('#ci-note').value.trim().slice(0, 200);
    if (w !== null && (w < 80 || w > 450)) return toast('Weight should be in pounds, between 80 and 450.');
    if (oddWeight(w, today())) return;
    if (waist !== null && (waist < 15 || waist > 80)) return toast('Waist should be in inches, between 15 and 80.');
    change(() => {
      delete state.draft.checkin;
      if (w || waist) { Object.assign(day(today()), w ? { weight: w } : {}, waist ? { waist } : {}); if (on !== today()) saveDay(today()); }
      const r = E.review(state.profile, state.days, on, c, today());
      day(on).checkin = { energy: c.energy, hunger: c.hunger, sore: c.sore, note, xp: E.CHECKIN_XP, verdict: `${r.facts}\n\nOne fix: ${r.fix}` };
      saveDay(on);
    });
    toast('Checked in.');
  }
  function checkinsWindow() {
    const list = Object.keys(state.days).filter(d => state.days[d].checkin).sort().reverse();
    if (!list.length) return '';
    const row = d => { const c = state.days[d].checkin; return `<li class="line"><span class="label"><b>${nice(d)}</b><br><span class="small soft num">Energy ${esc(c.energy)}, hunger ${esc(c.hunger)}, soreness ${esc(c.sore)}</span>${c.verdict ? `<br><span class="small" style="white-space:pre-line">${esc(c.verdict)}</span>` : ''}</span></li>`; };
    return win('Check-ins', `<ul>${row(list[0])}</ul>${list.length > 1 ? `<details id="ci-old"><summary>Earlier check-ins (${list.length - 1})</summary><ul>${list.slice(1).map(row).join('')}</ul></details>` : ''}`, 'checkins');
  }

  // ---------- the sport ----------
  function matchSheet() {
    const d = state.days[state.log] || {}, m = d.match, legs = state.draft.match?.date === state.log ? state.draft.match.legs : m?.legs;
    const goals = E.sportOf(state.profile)[2];
    return win(`Log ${game().toLowerCase()}`, `${dayPicker()}
      <div class="${goals ? 'three' : ''}"><label>Minutes<input id="mt-min" type="number" inputmode="numeric" min="1" max="300" value="${esc(m?.min ?? (+state.profile.soccerMin || 60))}"></label>${goals ? `<label>Goals<input id="mt-goals" type="number" inputmode="numeric" min="0" max="20" value="${esc(m?.goals ?? 0)}"></label><label>Assists<input id="mt-assists" type="number" inputmode="numeric" min="0" max="20" value="${esc(m?.assists ?? 0)}"></label>` : ''}</div>
      ${scale('match', 'legs', 'Your legs', 'dead', 'fresh', legs)}
      <div class="row"><button class="primary wide" data-do="match">${m ? 'Save changes' : 'Log it'}</button>${m ? '<button data-do="unmatch">Delete it</button>' : ''}</div>
      ${!m && state.log >= E.shift(today(), -1) ? `<button class="link" data-quest="trained" data-date="${state.log}">${d.trained ? 'Undo, I have not played yet' : 'Just mark it done'}</button>` : ''}
      <p class="small soft" style="margin-top:8px">Your minutes set that day’s calories, so count only the time you were moving.</p>`);
  }
  function saveMatch() {
    const min = num('mt-min'), goals = ($('#mt-goals') && num('mt-goals')) ?? 0, assists = ($('#mt-assists') && num('mt-assists')) ?? 0, on = state.log, was = state.days[on]?.match;
    if (!min || min > 300) return toast('Minutes should be between 1 and 300.');
    if (goals > 20 || assists > 20) return toast('Goals and assists should be 20 or less.');
    const legs = state.draft.match?.date === on ? state.draft.match.legs : was?.legs;
    const made = was ? was.made : !/soccer|double/.test(E.typeOn(on, state.profile, state.days));
    state.sheet = state.back || ''; state.log = today(); delete state.draft.match;
    change(() => {
      const d = day(on);
      if (made) d.type = 'soccer';
      d.match = { min: Math.round(min), goals: Math.round(goals), assists: Math.round(assists), ...(legs ? { legs } : {}), ...(made ? { made } : {}) };
      d.trained = true; saveDay(on);
    }, on);
    toast(`Logged ${Math.round(min)} minutes${goals ? `, ${Math.round(goals)} goal${goals >= 2 ? 's' : ''}` : ''}. Calories are ${targetsFor(on).kcal.toLocaleString('en-US')} for ${on === today() ? 'today' : nice(on)}.`);
  }
  function dropMatch() {
    const on = state.log;
    change(() => { const d = day(on); if (d.match?.made && d.type === 'soccer') delete d.type; delete d.match; d.trained = false; saveDay(on); });
    delete state.draft.match; render(); toast('Deleted.');
  }
  function matchesWindow() {
    const s = E.season(state.days);
    if (!s.played) return '';
    const row = m => `<li class="line"><span class="label">${nice(m.date)}</span><span class="small soft num">${esc(m.min)} min${m.goals ? ` · ${esc(m.goals)} G` : ''}${m.assists ? ` · ${esc(m.assists)} A` : ''}${m.legs ? ` · legs ${esc(m.legs)}` : ''}</span></li>`;
    return win('Your sessions', `<div class="tally num"><p><span class="mid">${s.played}</span><span class="small soft">played</span></p>${E.sportOf(state.profile)[2] ? `<p><span class="mid">${s.goals}</span><span class="small soft">goals</span></p><p><span class="mid">${s.assists}</span><span class="small soft">assists</span></p>` : ''}<p><span class="mid">${s.min.toLocaleString('en-US')}</span><span class="small soft">minutes</span></p></div>
      ${s.legs ? `<p class="small soft num" style="margin-top:8px">Legs average ${s.legs} of 5.</p>` : ''}
      <ul>${s.list.slice(0, 5).map(row).join('')}</ul>${s.played > 5 ? `<details id="mt-old"><summary>All sessions (${s.played})</summary><ul>${s.list.slice(5).map(row).join('')}</ul></details>` : ''}`, 'matches');
  }

  // ---------- relic powers ----------
  const block = id => E.powerBlock(state.profile, state.days, today(), id, nowHour());
  const ready = kind => Object.keys(E.POWERS).find(id => E.POWERS[id] === kind && !block(id));
  const nameOf = id => E.RELICS.find(r => r[0] === id)?.[2] || '';
  function relicCard(r) {
    const kind = E.POWERS[r.id], why = kind && block(r.id);
    return `<div class="note relic"><p><b>${r.name}</b> <span class="small soft">${r.rarity}, found ${nice(r.date)}</span></p><p class="small" style="margin-top:4px">${r.story}</p>
      ${kind ? `<p class="small" style="margin-top:8px"><b>Power:</b> ${E.POWER_TEXT[kind]}</p>${why ? `<p class="small soft">${why}</p>` : `<div class="row"><button class="primary" data-power="${r.id}">Use it now</button></div>`}` : ''}</div>`;
  }
  const swapButton = () => { const id = ready('swap'); return id ? `<div class="row"><button data-power="${id}">Swap this event with ${nameOf(id)}</button></div>` : ''; };
  const shieldBanner = () => { const id = ready('shield'); return id ? `<div class="banner thin">Yesterday broke your streak. ${nameOf(id)} can save it. <button class="link" data-power="${id}">Use it</button></div>` : ''; };
  const DID = { shield: 'Your streak holds', swap: 'The gate changed', double: 'Quest XP is doubled today' };
  function power(id) {
    const why = block(id);
    if (why) { toast(why); return render(); }
    change(() => E.usePower(state.profile, state.days, today(), id, nowHour())?.forEach(saveDay));
    const r = E.RELICS.find(x => x[0] === id);
    celebrate(r[1], r[2], `${DID[E.POWERS[id]]}. Tap to keep going`);
  }

  // ---------- finale ----------
  const crownedNow = () => !!state.profile.sRank && state.profile.sRank <= today();
  function slides() {
    const p = state.profile, now = today(), end = crownedNow(), n = E.dayNumber(end ? p.sRank : now), { xp, rank } = E.progress(p, state.days, now), g = E.gate(p, state.days, now), out = [];
    const keys = Object.keys(state.days).filter(d => d >= E.START && d <= now).sort(), good = keys.filter(d => xpFor(d) >= 50 || state.days[d].shield), trained = keys.filter(d => state.days[d].trained).length;
    out.push(`<p class="glyphs" lang="ja" aria-hidden="true">${end ? '覚醒' : '九十'}</p><h2>${end ? 'Final Awakening' : n === E.DAYS ? 'Ninety days' : `${n} days`}</h2><p>${end ? `You reached S rank on day ${n}.` : 'You said you would, and you are still here.'}</p>`);
    const side = dates('front').length > 1 ? 'front' : 'side', pics = dates(side);
    if (pics.length > 1) out.push(`<div class="pair"><figure>${shot(pics[0], side)}<figcaption class="small">${nice(pics[0])}</figcaption></figure><figure>${shot(pics[pics.length - 1], side)}<figcaption class="small">${nice(pics[pics.length - 1])}</figcaption></figure></div><h2>Look at the difference</h2>`);
    const line = E.trend(weights()).filter(w => w.date >= E.START), diff = line.length > 1 ? line[line.length - 1].trend - line[0].trend : 0;
    if (line.length > 1) out.push(`<p><span class="huge num">${lb(Math.abs(diff))}</span> lb</p><h2>${diff < 0 ? 'Left on the road behind you' : 'Heavier than day one'}</h2>${plot({ line: line.map(w => ({ date: w.date, v: w.trend })), unit: 'lb', lineName: 'Trend', zero: false })}<p class="num">From ${lb(line[0].trend)} to ${lb(line[line.length - 1].trend)} lb on your trend.</p>`);
    out.push(`<dl class="num"><div><dt>Best streak</dt><dd>${E.bestStreak(good)}</dd></div><div><dt>Days with 50+ XP</dt><dd>${good.length}</dd></div><div><dt>Workouts and sport</dt><dd>${trained}</dd></div></dl><h2>You kept showing up</h2>`);
    const s = E.season(state.days);
    if (s.played) out.push(`<dl class="num"><div><dt>${game()} days</dt><dd>${s.played}</dd></div>${E.sportOf(p)[2] ? `<div><dt>Goals</dt><dd>${s.goals}</dd></div><div><dt>Assists</dt><dd>${s.assists}</dd></div>` : ''}<div><dt>Minutes</dt><dd>${s.min.toLocaleString('en-US')}</dd></div></dl><h2>Your season</h2>`);
    const won = E.fights(p, state.days, now).filter(b => b.beaten), own = E.relics(state.days);
    if (won.length || own.length) out.push(`${own.length ? `<p class="glyphs" lang="ja" aria-hidden="true">${own.map(r => `<span>${r.glyph}</span>`).join('')}</p>` : ''}<h2>${won.length} boss${won.length === 1 ? '' : 'es'} beaten, ${own.length} relic${own.length === 1 ? '' : 's'} found</h2>${won.length ? `<p>${[...new Set(won.map(b => b.name))].join(', ')}</p>` : ''}`);
    out.push(`<div class="aura" aria-hidden="true">${aura(rank.level)}<b>${rank.letter}</b></div><h2>${rank.title}</h2><p class="num">${rank.letter} rank, ${xp.toLocaleString('en-US')} XP</p>`);
    out.push(end ? '<h2>The road ends here</h2><p>There is no higher rank. Eat at maintenance, keep lifting, and keep this.</p>'
      : `<h2>The road continues</h2><p>${g.left ? `${lb(g.left)} lb to the final gate. Quests, chests and bosses go on until you pass it.` : 'Your weight is there. Keep earning XP until S rank.'}</p>`);
    return out;
  }
  let backTo = null;
  function finale() {
    if (!state.profile || $('.finale')) return;
    const list = slides(), el = document.createElement('div');
    backTo = document.activeElement;
    el.className = 'finale';
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Your run so far');
    el.innerHTML = `<button class="shut" data-end aria-label="Close">${icon('M6 6l12 12M18 6L6 18')}</button><div class="reel" tabindex="0" aria-label="Slides">${list.map((x, i) => `<section aria-label="${i + 1} of ${list.length}">${x}</section>`).join('')}</div>
      <div class="turn"><button data-turn="-1" aria-label="Back">${icon('M15 5l-7 7 7 7')}</button><span class="num small" aria-live="polite">1 of ${list.length}</span><button data-turn="1" aria-label="Next">${icon('M9 5l7 7-7 7')}</button></div>`;
    const reel = el.querySelector('.reel'), at = () => Math.round(reel.scrollLeft / (reel.clientWidth || 1));
    const mark = () => { const i = at(), [back, next] = el.querySelectorAll('[data-turn]'); el.querySelector('.turn span').textContent = `${i + 1} of ${list.length}`; back.disabled = !i; next.disabled = i >= list.length - 1; if (!el.contains(document.activeElement) || document.activeElement.disabled) reel.focus({ preventScroll: true }); };
    const go = by => reel.scrollTo({ left: Math.max(0, Math.min(list.length - 1, at() + by)) * reel.clientWidth, behavior: reduced() ? 'auto' : 'smooth' });
    const shut = () => { document.removeEventListener('keydown', keys, true); el.remove(); if (!state.sheet) document.body.classList.remove('held'); if (backTo?.isConnected) backTo.focus({ preventScroll: true }); };
    reel.addEventListener('scroll', mark, { passive: true });
    el.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; e.stopPropagation(); if (b.dataset.turn) go(+b.dataset.turn); else shut(); });
    // on the document, because a button that turns off drops the focus
    const keys = e => {
      if (document.querySelector('.rankup')) return;
      if (e.key === 'Escape') { e.stopPropagation(); shut(); }
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); go(e.key === 'ArrowRight' ? 1 : -1); }
      if (e.key === 'Tab') { const all = [...el.querySelectorAll('button:not(:disabled),.reel')], end = e.shiftKey ? all[0] : all[all.length - 1]; if (document.activeElement === end) { e.preventDefault(); (e.shiftKey ? all[all.length - 1] : all[0]).focus(); } }
    };
    document.addEventListener('keydown', keys, true);
    document.body.append(el); document.body.classList.add('held'); mark();
    el.querySelector('.reel').focus({ preventScroll: true });
  }
  function finaleWindow() {
    if (E.dayNumber(today()) < E.DAYS && !crownedNow()) return '';
    return win('The road so far', `<p class="small soft">${crownedNow() ? 'The whole run, start to S rank.' : 'Your first 90 days and everything since, in a few slides.'}</p><div class="row"><button class="primary" data-sheet="finale">Look back</button></div>`);
  }

  // ---------- what app.js asks for ----------
  function cards() {
    const out = [], on = checkDate(), n = E.dayNumber(today()), c = on && state.days[on]?.checkin, p = state.profile;
    if (on) out.push(['checkin', 'violet', '鏡', 'Weekly check-in', c ? 'Done' : `Two minutes, +${E.CHECKIN_XP} XP`, !!c]);
    if (crownedNow() ? E.day(today()) - E.day(p.sRank) < 7 : n >= E.DAYS && n < E.DAYS + 7) out.push(['finale', 'gold', '道', crownedNow() ? 'Final Awakening' : 'Ninety days', 'Look back at your run', false]);
    return out;
  }
  const sections = () => photosWindow() + matchesWindow() + checkinsWindow() + finaleWindow();
  SHEETS.checkin = checkinSheet;
  SHEETS.match = matchSheet;

  const DO = { checkin: saveCheckin, match: saveMatch, unmatch: dropMatch, recheck() { state.draft.checkin = {}; render(); } };
  document.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    const { rate, side, drop, power: id } = b.dataset;
    if (b.dataset.do) DO[b.dataset.do]();
    else if (rate) { const [form, key, v] = rate.split('/'); state.draft[form] = { ...(form === 'match' ? { date: state.log } : state.draft[form]), [key]: +v }; render(); }
    else if (side) { state.cmp = { side }; render(); }
    else if (id) power(id);
    else if (drop) { if (state.drop === drop) dropPhoto(...drop.split('/')); else { state.drop = drop; render(); } }
  });
  document.addEventListener('input', e => { if (e.target.dataset.wipe !== undefined) { state.cmp.x = +e.target.value; e.target.closest('.duel').style.setProperty('--x', `${e.target.value}%`); } });
  document.addEventListener('change', e => {
    const { cmp, shot: side, date } = e.target.dataset;
    if (cmp) { state.cmp = { ...state.cmp, [cmp]: e.target.value }; render(); }
    else if (side && e.target.files[0]) addPhoto(date, side, e.target.files[0]);
    else if (e.target.id === 'ph-date') { state.shotDate = e.target.value && e.target.value <= today() ? e.target.value : ''; render(); }
  });
  // a photo that will not load says so instead of showing a broken picture
  document.addEventListener('error', e => { const f = e.target.tagName === 'IMG' && e.target.closest('.duel,.pair figure,.mini'); if (f) f.classList.add('gone'); }, true);

  return { load, src, exportPhotos, importPhotos, cards, sections, relicCard, swapButton, shieldBanner, finale };
})();
// app.js reads its data before this file runs
if (state.profile) window.Season.load().then(render);
