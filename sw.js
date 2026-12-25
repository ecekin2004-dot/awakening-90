// Works offline. The page and its scripts are one set: a new set is used only once every file of it has arrived.
const ART = 'awakening-90-art', SET = 'awakening-90-set-';
const SHELL = ['./', 'manifest.json', 'engine.js', 'foods.js', 'foodmatch.js', 'ideas.js', 'install.js', 'app.js', 'season.js', 'share.js', 'science.js', 'wind.js'];
const STILL = ['fonts/brush-latin.woff2', 'fonts/brush-glyphs.woff2', 'fonts/ui-500.woff2', 'fonts/ui-700.woff2', 'icons/180.png', 'icons/192.png', 'icons/512.png', ...['bolt', 'bones', 'crow', 'field', 'moon', 'peak', 'wave'].map(x => `art/${x}.jpg`)];
const at = f => new URL(f, self.registration.scope).href;
// the newest set that was saved completely
async function current() { for (const n of (await caches.keys()).filter(n => n.startsWith(SET)).sort().reverse()) { const c = await caches.open(n); if (await c.match(at('done'))) return c; } return null; }
async function refresh(ms) {
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), ms);
  try {
    const got = await Promise.all(SHELL.map(async f => { const r = await fetch(at(f), { cache: 'no-cache', signal: stop.signal }); if (!r.ok) throw new Error(r.status); return [f, await r.text(), r.headers.get('content-type')]; }));
    const old = await current();
    if (old && (await Promise.all(got.map(async ([f, t]) => (await (await old.match(at(f)))?.text()) === t))).every(Boolean)) return;
    const name = SET + String(Date.now()).padStart(15, '0'), c = await caches.open(name);
    try {
      // no-cache: the browser must ask this worker each time, not reuse its own copy of an old script
      for (const [f, t, type] of got) await c.put(at(f), new Response(t, { headers: { 'content-type': type, 'cache-control': 'no-cache' } }));
      await c.put(at('done'), new Response('1'));
    } catch (e) { await caches.delete(name); throw e; }
    for (const n of await caches.keys()) if (n.startsWith(SET) && n < name) await caches.delete(n);
  } finally { clearTimeout(timer); }
}
self.addEventListener('install', e => e.waitUntil(refresh(60000).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil((async () => { await self.clients.claim(); const c = await caches.open(ART); await Promise.allSettled(STILL.map(async f => (await c.match(at(f))) || c.add(at(f)))); })()));
self.addEventListener('fetch', e => {
  const r = e.request, url = new URL(r.url);
  if (r.method !== 'GET' || url.origin !== location.origin) return;
  const page = r.mode === 'navigate', file = page ? at('./') : url.origin + url.pathname;
  e.respondWith((async () => {
    if (page) await refresh(4000).catch(() => {});
    const hit = await (await current())?.match(file) || await caches.match(file);
    if (hit) return hit;
    const fresh = await fetch(r), copy = fresh.clone();
    if (fresh.ok && STILL.some(f => at(f) === file)) caches.open(ART).then(c => c.put(file, copy)).catch(() => {});
    return fresh;
  })());
});
