// Rendu des visuels réseaux sociaux Oma MHD (fêtes 2026) — Playwright, deviceScaleFactor 1.
// Usage : node oma-mhd-fetes/visuels/render.js            -> rend tous les PNG + apercu.jpg
//         node oma-mhd-fetes/visuels/render.js post-1     -> rend seulement les fichiers dont le nom contient "post-1"
// Vérifie aussi automatiquement : marges du texte (>= 80 px), zones sûres des stories
// (250 px en haut, 300 px en bas) et débordements de texte.
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const DIR = __dirname;
const SRC = path.join(DIR, 'src');
const JOBS = [
  { src: 'post-1-joyeuses-fetes.html',   out: 'post-1-joyeuses-fetes.png',   w: 1080, h: 1080 },
  { src: 'post-2-merci-2026.html',       out: 'post-2-merci-2026.png',       w: 1080, h: 1080 },
  { src: 'post-3-construit.html',        out: 'post-3-sites-applis.png',     w: 1080, h: 1080 },
  { src: 'post-4-video-design-ia.html',  out: 'post-4-video-design-ia.png',  w: 1080, h: 1080 },
  { src: 'post-5-2027.html',             out: 'post-5-2027.png',             w: 1080, h: 1080 },
  { src: 'story-a-joyeux-noel.html',     out: 'story-a-joyeux-noel.png',     w: 1080, h: 1920, story: true },
  { src: 'story-b-bonne-annee.html',     out: 'story-b-bonne-annee-2027.png',w: 1080, h: 1920, story: true },
  { src: 'story-c-merci-2026.html',      out: 'story-c-merci-2026.png',      w: 1080, h: 1920, story: true },
  { src: 'portrait-bonne-annee.html',    out: 'portrait-bonne-annee-2027.png', w: 1080, h: 1350 },
];

async function check(page, job) {
  return page.evaluate(({ w, h, story }) => {
    const M = 80, top = story ? 250 : M, bottom = story ? h - 300 : h - M;
    const issues = [];
    const walker = document.createTreeWalker(document.getElementById('stage'), NodeFilter.SHOW_TEXT);
    let n;
    while ((n = walker.nextNode())) {
      if (!n.textContent.trim()) continue;
      const host = n.parentElement;
      if (host.closest('[data-nocheck]')) continue;
      const cs = getComputedStyle(host);
      if (cs.visibility === 'hidden' || cs.opacity === '0') continue;
      const r = document.createRange(); r.selectNodeContents(n);
      for (const b of r.getClientRects()) {
        if (b.width < 1) continue;
        const bad = b.left < M - .5 || b.right > w - M + .5 || b.top < top - .5 || b.bottom > bottom + .5;
        if (bad) issues.push(`texte hors marge: "${n.textContent.trim().slice(0, 40)}" [${Math.round(b.left)},${Math.round(b.top)} → ${Math.round(b.right)},${Math.round(b.bottom)}]`);
      }
      if (host.scrollWidth > host.clientWidth + 1 && cs.overflow !== 'visible')
        issues.push(`débordement: "${n.textContent.trim().slice(0, 40)}"`);
    }
    return issues;
  }, job);
}

(async () => {
  const filter = process.argv[2];
  const browser = await chromium.launch();
  let total = 0;
  for (const job of JOBS) {
    if (filter && !job.src.includes(filter) && !job.out.includes(filter)) continue;
    const page = await browser.newPage({ viewport: { width: job.w, height: job.h }, deviceScaleFactor: 1 });
    await page.goto('file://' + path.join(SRC, job.src));
    await page.waitForSelector('body[data-ready="1"]');
    await page.evaluate(() => Promise.all([...document.images].map(i => i.complete ? 0 : new Promise(r => { i.onload = i.onerror = r; }))));
    const broken = await page.evaluate(() => [...document.images].filter(i => !i.naturalWidth).map(i => i.src));
    const issues = await check(page, job);
    if (broken.length) issues.push('images manquantes: ' + broken.join(', '));
    await page.screenshot({ path: path.join(DIR, job.out), clip: { x: 0, y: 0, width: job.w, height: job.h } });
    console.log(`${issues.length ? '!!' : 'ok'} ${job.out} (${job.w}×${job.h})`);
    issues.forEach(i => console.log('   - ' + i));
    total += issues.length;
    await page.close();
  }

  // Planche contact
  if (!filter) {
    const imgs = JOBS.map(j => ({ ...j, uri: 'file://' + path.join(DIR, j.out) }));
    const sq = imgs.filter(j => j.h === 1080), tall = imgs.filter(j => j.h !== 1080);
    const html = `<!doctype html><html><head><style>
      @font-face{font-family:Manrope;src:url(file://${path.join(SRC, 'fonts/manrope-latin.woff2')}) format('woff2');font-weight:200 800}
      body{margin:0;background:#eceee8;font-family:Manrope,sans-serif;color:#121411;width:2400px;padding:70px 80px;box-sizing:border-box}
      h1{font-size:44px;font-weight:800;letter-spacing:-.03em;margin:0 0 6px} h1 b{color:#9cc21a}
      p{margin:0 0 40px;font-size:22px;font-weight:600;color:#6b7066}
      .row{display:flex;gap:28px;align-items:flex-start;margin-bottom:46px}
      figure{margin:0} figure img{display:block;width:100%;border-radius:18px;box-shadow:0 20px 40px -24px #0006}
      figcaption{font-size:18px;font-weight:700;margin-top:12px;color:#454a40}
    </style></head><body>
      <h1>Oma<b>.</b>MHD — visuels réseaux sociaux, fêtes 2026</h1>
      <p>Carrousel Instagram 1080×1080 (ordre 1 → 5) · Stories 1080×1920 · Post portrait 1080×1350</p>
      <div class="row">${sq.map(j => `<figure style="width:428px"><img src="${j.uri}"><figcaption>${j.out}</figcaption></figure>`).join('')}</div>
      <div class="row">${tall.map(j => `<figure style="width:${j.h === 1920 ? 520 : 650}px"><img src="${j.uri}"><figcaption>${j.out}</figcaption></figure>`).join('')}</div>
    </body></html>`;
    const tmp = path.join(SRC, '_apercu.html');
    fs.writeFileSync(tmp, html);
    const page = await browser.newPage({ viewport: { width: 2400, height: 800 }, deviceScaleFactor: 1 });
    await page.goto('file://' + tmp);
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate(() => Promise.all([...document.images].map(i => i.complete ? 0 : new Promise(r => { i.onload = i.onerror = r; }))));
    await page.screenshot({ path: path.join(DIR, 'apercu.jpg'), fullPage: true, type: 'jpeg', quality: 88 });
    fs.unlinkSync(tmp);
    console.log('ok apercu.jpg');
  }
  await browser.close();
  console.log(total ? `${total} problème(s) détecté(s)` : 'Aucun problème de marge / zone sûre / débordement.');
  process.exitCode = total ? 1 : 0;
})();
