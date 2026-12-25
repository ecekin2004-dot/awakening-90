// How to put the app on the Home Screen. On iPhone the Home Screen app keeps its own data, apart from Safari's,
// so the first thing a new person sees there is this, before they type anything.
window.Install = (() => {
  const ua = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const inside = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const inApp = ios && /FBAN|FBAV|Instagram|Snapchat|Line\/|TikTok|musical_ly|Twitter/i.test(ua); // a browser inside another app cannot add to the Home Screen
  let prompt = null, skipped = false;
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); prompt = e; if (!state.profile) render(); }); // a half-filled form is kept by render()
  const first = () => ios && !inside && !skipped; // hides the questions until it is decided
  const share = '<svg class="i" viewBox="0 0 24 24" aria-label="Share"><path d="M12 15V3M8 7l4-4 4 4M7 11H5v10h14V11h-2"/></svg>';
  function card() {
    if (inside) return '';
    if (ios) return first() ? `<section class="win gold"><h2>Put it on your Home Screen first</h2><p class="small soft">Your data is saved inside the Home Screen app, so set it up there, not here.</p>
      <ol class="steps">${inApp ? '<li><span>Open this page in <b>Safari</b></span></li>' : ''}<li><span>Tap ${share} <b>Share</b> (it may be under the <b>⋯</b> button)</span></li><li><span>Tap <b>Add to Home Screen</b>, then <b>Add</b></span></li><li><span>Open <b>Awakening</b> from your Home Screen</span></li></ol>
      <button class="link" data-install="skip">Use it here in the browser instead</button></section>` : '';
    return prompt ? '<section class="win gold"><h2>Keep it on your Home Screen</h2><p class="small soft">It opens like an app and works offline.</p><div class="row"><button class="primary" data-install="add">Install</button></div></section>' : '';
  }
  document.addEventListener('click', async e => {
    const act = e.target.closest?.('[data-install]')?.dataset.install;
    if (act === 'skip') { skipped = true; render(); }
    if (act === 'add' && prompt) { const p = prompt; prompt = null; await p.prompt(); if (!state.profile) render(); }
  });
  return { card, first };
})();
