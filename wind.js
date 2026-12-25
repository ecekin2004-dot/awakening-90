// Leaves drift over the top picture. Clearing a quest or changing the picture calls a gust. Looks only: no data is read or saved here.
(() => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const c = document.createElement('canvas'), g = c.getContext('2d');
  c.id = 'wind'; c.setAttribute('aria-hidden', 'true'); document.body.append(c);
  const leaves = Array.from({ length: 26 }, () => ({ x: Math.random(), y: Math.random(), z: .5 + Math.random() * .8, a: Math.random() * 6 }));
  const lines = Array.from({ length: 5 }, () => ({ x: Math.random(), y: .15 + Math.random() * .6, z: .7 + Math.random() * .6 }));
  let gust = 0, last = 0, W = 0, H = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    const hero = document.querySelector('.hero'), dt = Math.min(.05, (now - last) / 1000); last = now;
    c.hidden = !hero; if (!hero || scrollY > hero.offsetHeight) return;
    const d = Math.min(devicePixelRatio || 1, 2), w = hero.offsetWidth, h = hero.offsetHeight;
    if (w !== W || h !== H) { W = w; H = h; c.width = w * d; c.height = h * d; c.style.width = w + 'px'; c.style.height = h + 'px'; g.setTransform(d, 0, 0, d, 0, 0); }
    g.clearRect(0, 0, W, H); gust *= Math.pow(.32, dt); const v = .035 + gust * .8;
    g.strokeStyle = `rgba(244,234,212,${Math.min(.5, gust * .6)})`; g.lineWidth = 1.4; g.lineCap = 'round';
    for (const s of lines) {
      s.x += v * s.z * dt * 1.5; if (s.x > 1.5) s.x = -.1;
      if (gust < .04) continue;
      const x = s.x * W, y = s.y * H, L = 150 * s.z; g.beginPath(); g.moveTo(x - L, y); g.bezierCurveTo(x - L * .6, y - 18, x - L * .3, y + 14, x, y - 3); g.stroke();
    }
    leaves.forEach((l, i) => {
      if (i > 7 + gust * 40) return;
      l.x = (l.x + v * l.z * dt) % 1.05; l.y = (l.y + (.02 + Math.sin(now / 700 + l.a) * .02) * l.z * dt + 1) % 1; l.a += dt * (1 + gust * 5);
      const z = 5.5 * l.z; g.save(); g.translate(l.x * W, l.y * H); g.rotate(l.a); g.scale(1, .35 + Math.abs(Math.sin(l.a * 1.3)) * .65);
      g.globalAlpha = Math.min(1, (1 - l.y) * 3); g.fillStyle = i % 3 ? '#c8452b' : '#e09a5c'; g.beginPath(); g.moveTo(-z, 0); g.quadraticCurveTo(0, -z * .8, z, 0); g.quadraticCurveTo(0, z * .8, -z, 0); g.fill(); g.restore();
    });
  }
  document.addEventListener('click', e => { if (e.target.closest?.('.tile,.flip,.check')) gust = 1; }, true);
  requestAnimationFrame(frame);
})();
