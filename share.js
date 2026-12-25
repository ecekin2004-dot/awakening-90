/* global E, nice, today, state, win, render, toast, xpFor, weights, artNow, JOBS, SHEETS */
// The picture for friends: drawn on this device from the log. Nothing leaves the app until the person shares it.
window.Share = (() => {
  JOBS.unshift([/^share/i, 'gold', 'M12 15V3M8 7l4-4 4 4M5 12v8h14v-8']);
  const can = !!navigator.canShare?.({ files: [new File(['x'], 'x.jpg', { type: 'image/jpeg' })] }); // this phone can hand a picture to other apps
  const card = { key: '', drawing: '', url: '', blob: null };
  // pounds lost show unless turned off. The scale reading and photos show only when asked for, and reset on every open
  const show = { lost: true, weight: false, photos: false };
  const lb = v => (Math.round(v * 10) / 10).toFixed(1);
  const short = d => new Date(d + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const many = (n, one, more = one + 's') => `${n} ${n === 1 ? one : more}`;

  // ---------- the reminder on check-in days ----------
  // kept on this device: which check-in was already sent or skipped
  const due = () => (state.profile ? E.checkinDate(today(), state.profile) : null);
  let sent = '';
  try { sent = localStorage.getItem('a90sent') || ''; } catch { /* reminds again next open */ }
  function settled() { const on = due(); if (!on) return; sent = on; try { localStorage.setItem('a90sent', on); } catch { /* only for this visit then */ } render(); }
  const waiting = () => { const on = due(); return !!on && sent !== on; };
  const ready = () => waiting() && !!state.days[due()]?.checkin;
  const cards = () => (due() ? [['share', 'gold', '便', 'Send your week', !waiting() ? 'Done' : ready() ? 'Your friends’ update is ready' : 'After your check-in', !waiting()]] : []);

  // ---------- the numbers ----------
  const won = d => xpFor(d) >= 50 || !!state.days[d]?.shield;
  function streakTo(end) {
    let d = won(end) ? end : E.shift(end, -1), n = 0; // an unfinished day does not break it
    while (d >= E.START && won(d)) { n++; d = E.shift(d, -1); }
    return n;
  }
  function pair() {
    for (const side of ['front', 'side']) {
      const list = Object.keys(state.photos || {}).filter(d => window.Season?.src(state.photos[d][side])).sort();
      if (list.length > 1) return [list[0], list[list.length - 1]].map(d => ({ date: d, url: window.Season?.src(state.photos[d][side]) }));
    }
    return null;
  }
  function model() {
    const p = state.profile, crowned = p.sRank && p.sRank <= today() ? p.sRank : '', end = crowned || today();
    const { xp, rank } = E.progress(p, state.days, end);
    const week = Array.from({ length: 7 }, (_, i) => E.shift(end, i - 6)).filter(d => d >= E.START).map(d => ({ d, won: won(d) }));
    const line = E.trend(weights()).filter(w => w.date >= E.START && w.date <= end), games = E.season(state.days).list.filter(m => week.some(w => w.d === m.date));
    return {
      day: E.dayNumber(end), from: week[0].d, end, xp, letter: rank.letter, title: rank.title, level: rank.level, pct: Math.max(0, Math.min(1, rank.pct || 0)), week,
      trained: week.filter(w => state.days[w.d]?.trained).length, streak: streakTo(end), goals: games.reduce((a, m) => a + (+m.goals || 0), 0), games: games.length,
      now: line.length ? line[line.length - 1].trend : null, diff: line.length > 1 ? line[line.length - 1].trend - line[0].trend : null,
    };
  }
  function caption(m) {
    const bits = [`${many(m.trained, 'workout')} this week`, m.streak > 1 && `${m.streak} day streak`, m.goals && many(m.goals, 'goal'),
      show.lost && m.diff !== null && Math.abs(m.diff) >= 0.1 && `${m.diff < 0 ? 'down' : 'up'} ${lb(Math.abs(m.diff))} lb since day 1`, show.weight && m.now !== null && `${lb(m.now)} lb now`].filter(Boolean);
    return `Day ${m.day} of Awakening 90. ${m.letter} rank, ${m.xp.toLocaleString('en-US')} XP. ${bits.join(', ')}.`;
  }

  // ---------- the drawing ----------
  const W = 1080, PAD = 72, INK = '#f6ead2', SOFT = '#c3b8a5', VOID = '#0e1214', RED = '#a32a1a', HOT = '#ef8663', GOLD = '#e6c67f';
  const FLAME = 'M60 0C70 34 96 36 92 66C106 58 108 44 106 36C128 76 112 134 60 134S-6 82 20 42C20 64 32 72 38 72C26 38 54 28 60 0Z';
  const CORE = 'M60 30C66 56 88 62 86 88C94 84 96 76 96 70C110 100 96 132 60 132S16 104 32 74C34 90 40 96 46 96C38 72 58 60 60 30Z';
  const picture = url => new Promise((done, fail) => { const i = new Image(), t = setTimeout(() => fail(new Error('slow')), 12000); i.onload = () => { clearTimeout(t); done(i); }; i.onerror = () => { clearTimeout(t); fail(new Error('no picture')); }; i.src = url; });
  function cover(c, img, x, y, w, h, up = 0.3) {
    const k = Math.max(w / img.naturalWidth, h / img.naturalHeight), sw = w / k, sh = h / k;
    c.drawImage(img, (img.naturalWidth - sw) / 2, (img.naturalHeight - sh) * up, sw, sh, x, y, w, h);
  }
  const fade = (c, y0, y1, stops) => { const g = c.createLinearGradient(0, y0, 0, y1); stops.forEach(([at, color]) => g.addColorStop(at, color)); c.fillStyle = g; };
  const brush = px => `400 ${px}px "Yuji Syuku","Hiragino Mincho ProN",Georgia,serif`, ui = (px, w = 500) => `${w} ${px}px "Zen Kaku Gothic New",system-ui,sans-serif`;
  // one line of text, made smaller when it would not fit
  function text(c, s, x, y, font, px, { color = INK, max = W, align = 'left', weight } = {}) {
    if ('letterSpacing' in c) c.letterSpacing = font === brush ? `${-0.07 * px}px` : '0px'; // the app sets its brush lettering just as tight
    c.font = font(px, weight);
    while (px > 20 && c.measureText(s).width > max) c.font = font(px -= 2, weight);
    c.fillStyle = color; c.textAlign = align; c.fillText(s, x, y);
    return c.measureText(s).width;
  }
  async function draw(m, photos) {
    const letters = 'ABCDES0123456789 ' + m.title + 'Day';
    const fonts = Promise.all([document.fonts.load(brush(100), letters), document.fonts.load(ui(40, 700), 'Aa0'), document.fonts.load(ui(40), 'Aa0')]).catch(() => {});
    await Promise.race([fonts, new Promise(done => setTimeout(done, 5000))]);
    const top = photos ? 680 : 0, H = 1240 + top, el = document.createElement('canvas'), c = el.getContext('2d');
    el.width = W; el.height = H;
    c.fillStyle = VOID; c.fillRect(0, 0, W, H);
    if (photos) {
      const pics = await Promise.all(photos.map(p => picture(p.url)));
      pics.forEach((img, i) => cover(c, img, i ? W / 2 + 4 : 0, 0, W / 2 - 4, 712));
      fade(c, 520, 712, [[0, 'rgba(14,18,20,0)'], [1, 'rgba(14,18,20,.82)']]); c.fillRect(0, 520, W, 192);
      photos.forEach((p, i) => text(c, short(p.date), i ? W / 2 + 32 : 32, 684, ui, 34, { weight: 700 }));
    } else {
      const name = artNow();
      try {
        cover(c, await picture(`art/${name}.jpg`), 0, 0, W, 860, 0.14);
        if (name !== 'field') { c.globalCompositeOperation = 'color'; fade(c, 0, 860, [[0, '#34657c'], [0.32, '#7f9a98'], [0.58, '#d08a52'], [1, '#6d2c20']]); c.fillRect(0, 0, W, 860); c.globalCompositeOperation = 'source-over'; }
      } catch { fade(c, 0, 860, [[0, '#34657c'], [0.6, '#d08a52'], [1, '#6d2c20']]); c.fillRect(0, 0, W, 860); }
      fade(c, 0, 861, [[0, 'rgba(14,18,20,.72)'], [0.35, 'rgba(14,18,20,.3)'], [0.62, 'rgba(14,18,20,.62)'], [1, VOID]]); c.fillRect(0, 0, W, 861);
    }
    c.translate(0, top);
    // who and when
    text(c, 'Awakening 90', PAD, 112, ui, 36, { weight: 700 });
    text(c, m.from === m.end ? short(m.end) : `${short(m.from)} to ${short(m.end)}`, W - PAD, 112, ui, 36, { align: 'right' });
    text(c, `Day ${m.day}`, PAD - 6, 358, brush, 190, { max: 590 });
    // rank, in its flame
    const k = 2.05 + m.level * 0.11;
    c.save(); c.translate(W - PAD - 150, 480); c.scale(k, k); c.translate(-60, -134);
    c.fillStyle = RED; c.fill(new Path2D(FLAME)); c.fillStyle = '#12181b'; c.fill(new Path2D(CORE)); c.restore();
    text(c, m.letter, W - PAD - 150, 448, brush, 150, { align: 'center' });
    text(c, m.title, PAD, 480, brush, 66, { max: 590 });
    const xp = `${m.xp.toLocaleString('en-US')} XP`;
    text(c, `${m.letter} rank, ${xp}`, PAD, 548, ui, 40, { color: INK, weight: 700 });
    const pill = (x, y, w, h, color) => { c.fillStyle = color; c.beginPath(); c.moveTo(x + h / 2, y); c.arcTo(x + w, y, x + w, y + h, h / 2); c.arcTo(x + w, y + h, x, y + h, h / 2); c.arcTo(x, y + h, x, y, h / 2); c.arcTo(x, y, x + w, y, h / 2); c.fill(); };
    pill(PAD, 584, W - PAD * 2, 18, 'rgba(246,234,210,.2)');
    if (m.pct > 0) pill(PAD, 584, Math.max(18, (W - PAD * 2) * m.pct), 18, HOT);
    // the week, one slashed tile for each day won
    text(c, 'The week', PAD, 712, brush, 54);
    text(c, `${m.week.filter(w => w.won).length} of ${m.week.length} days won`, W - PAD, 710, ui, 36, { align: 'right', color: SOFT });
    const gap = 16, size = (W - PAD * 2 - gap * 6) / 7;
    m.week.forEach((w, i) => {
      const x = PAD + i * (size + gap), y = 744;
      c.fillStyle = w.won ? RED : '#1c2428'; c.fillRect(x, y, size, size);
      if (w.won) { c.fillStyle = INK; c.beginPath(); c.moveTo(x + size * 0.16, y + size * 0.8); c.lineTo(x + size * 0.88, y + size * 0.14); c.lineTo(x + size * 0.3, y + size * 0.86); c.fill(); }
      text(c, 'SMTWTFS'[E.weekday(w.d)], x + size / 2, y + size + 44, ui, 32, { align: 'center', color: w.won ? INK : SOFT, weight: 700 });
    });
    // what it added up to
    const stats = [[m.trained, m.trained === 1 ? 'workout' : 'workouts'], [m.streak, 'day streak']];
    if (m.games) stats.push(m.goals ? [m.goals, m.goals === 1 ? 'goal' : 'goals'] : [m.games, m.games === 1 ? 'game day' : 'game days']);
    if (show.lost && m.diff !== null) stats.push([lb(Math.abs(m.diff)), m.diff <= 0 ? 'lb down' : 'lb up']);
    if (show.weight && m.now !== null) stats.push([lb(m.now), 'lb now']);
    const big = stats.length > 4 ? 84 : 108, wide = stats.map(([n, label]) => { c.letterSpacing = '0px'; c.font = ui(big, 700); const a = c.measureText(String(n)).width; c.font = ui(36); return Math.max(a, c.measureText(label).width); });
    const between = Math.min(110, (W - PAD * 2 - wide.reduce((a, x) => a + x, 0)) / Math.max(1, stats.length - 1));
    let x = PAD;
    fade(c, 0, 1, [[0, '#323d42'], [1, '#323d42']]); c.fillRect(PAD, 972, W - PAD * 2, 2);
    stats.forEach(([n, label], i) => {
      text(c, String(n), x, 1108, ui, big, { weight: 700, color: /lb/.test(label) ? GOLD : INK });
      text(c, label, x, 1162, ui, 36, { color: SOFT });
      x += wide[i] + between;
    });
    const blob = await new Promise((done, fail) => { try { el.toBlob(b => (b ? done(b) : fail(new Error('no picture'))), 'image/jpeg', 0.92); } catch (e) { fail(e); } });
    return { blob, url: el.toDataURL('image/jpeg', 0.92) };
  }
  async function make(key, m) {
    card.drawing = key;
    let out = null, photos = show.photos ? pair() : null;
    try { out = await draw(m, photos); } catch {
      if (photos) { show.photos = false; toast('Your photos could not be added. Check your connection and try again.'); }
    }
    if (card.drawing !== key) return; // a newer choice is being drawn
    card.drawing = '';
    if (out) Object.assign(card, { key, ...out }); else if (!photos) { card.key = key; card.url = ''; card.blob = null; }
    if (state.sheet === 'share') render();
  }

  // ---------- the sheet ----------
  function sheet() {
    const m = model(), pics = pair(), key = JSON.stringify([m, show, show.photos && pics, artNow()]), fresh = card.key === key;
    if (!fresh && card.drawing !== key) make(key, m);
    const chip = (id, label, can) => (can ? `<button data-show="${id}" class="${show[id] ? 'on' : ''}" aria-pressed="${show[id]}">${label}</button>` : '');
    return win('Share your progress', `<div class="post ${fresh ? '' : 'wait'}">${card.url ? `<img src="${card.url}" alt="${caption(m)}">` : `<p class="soft">${fresh ? 'The picture could not be drawn here. You can still copy the text.' : 'Drawing your picture…'}</p>`}</div>
      <div class="chips" style="margin-top:12px" role="group" aria-label="What the picture shows">${chip('lost', m.diff > 0 ? 'Pounds gained' : 'Pounds lost', m.diff !== null)}${chip('weight', 'Exact weight', m.now !== null)}${chip('photos', 'Before and now photos', pics)}</div>
      ${show.photos && pics ? '<p class="small" style="margin-top:10px"><b>Your body photos are in this picture.</b> Anyone you send it to can keep it.</p>' : ''}
      <div class="row"><button class="primary wide" data-share="save" ${fresh && card.blob ? '' : 'disabled'}>${can ? 'Share picture' : 'Save picture'}</button><button data-share="copy">Copy as text</button></div>
      <p class="small soft" style="margin-top:10px">Nothing is sent until you pick who gets it. You can also press and hold the picture. Friends get only the picture, not your data.</p>`);
  }
  async function save() {
    const { day } = model();
    if (!card.blob) return;
    const file = new File([card.blob], `awakening-day-${day}.jpg`, { type: 'image/jpeg' });
    if (!can) { const a = document.createElement('a'); a.href = card.url; a.download = file.name; a.click(); return settled(); }
    try { await navigator.share({ files: [file] }); settled(); } catch (e) { if (e?.name !== 'AbortError') toast('Sharing did not work. Press and hold the picture instead.'); }
  }
  const copy = () => navigator.clipboard.writeText(caption(model())).then(() => { settled(); toast('Copied. Paste it in any chat.'); }, () => toast('Copying was not allowed here.'));
  document.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (b?.dataset.show) { show[b.dataset.show] = !show[b.dataset.show]; render(); }
    else if (b?.dataset.share === 'save') save();
    else if (b?.dataset.share === 'copy') copy();
    else if (b?.dataset.share === 'skip') settled();
  });
  SHEETS.share = sheet;

  return { cards, ready, section: () => win('Share your progress', '<p class="small soft">A picture of your week and your rank, ready to send to friends.</p><div class="row"><button class="primary" data-sheet="share">Make the picture</button></div>', 'share') };
})();
