// Rendu de la carte de vœux Oma MHD 2027.
// Usage (depuis ce dossier) :
//   node render.js            -> carte-voeux-2027.mp4 (1080×1350), carte-voeux-2027-story.mp4 (1080×1920), carte-voeux-2027.png
//   node render.js portrait   -> seulement la vidéo 4:5
//   node render.js story      -> seulement la vidéo story 9:16
//   node render.js png        -> seulement l'image fixe
//   node render.js frame 6.2 [story]  -> une image test frame-6.2.png
// Technique : chaque image est calculée par window.seek(t) puis capturée (jpeg) à 30 i/s,
// puis encodée par ffmpeg (libx264, crf 18, yuv420p, +faststart). Vidéo muette.
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const FPS = 30;
const DIR = __dirname;
const URL = 'file://' + path.join(DIR, 'carte.html');

const FORMATS = {
  portrait: { q: '', w: 1080, h: 1350, out: 'carte-voeux-2027.mp4' },
  story: { q: '?f=story', w: 1080, h: 1920, out: 'carte-voeux-2027-story.mp4' },
};

async function open(browser, fmt) {
  const page = await browser.newPage({ viewport: { width: fmt.w, height: fmt.h }, deviceScaleFactor: 1 });
  await page.goto(URL + fmt.q);
  await page.evaluate(() => window.READY);
  return page;
}

async function renderVideo(browser, name) {
  const fmt = FORMATS[name];
  const page = await open(browser, fmt);
  const dur = await page.evaluate(() => window.DURATION);
  const n = Math.round(dur * FPS);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'carte-' + name + '-'));
  for (let i = 0; i < n; i++) {
    const t = i / FPS;
    await page.evaluate((t) => window.seek(t), t);
    await page.screenshot({ path: path.join(tmp, String(i).padStart(5, '0') + '.jpg'), type: 'jpeg', quality: 94 });
    if (i % 60 === 0) process.stdout.write(`${name} ${i}/${n}\r`);
  }
  await page.close();
  const out = path.join(DIR, fmt.out);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', path.join(tmp, '%05d.jpg'),
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an', out], { stdio: 'inherit' });
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(`\n${fmt.out} : ${n} images, ${dur}s`);
}

async function renderStill(browser, t, name, out) {
  const fmt = FORMATS[name];
  const page = await open(browser, fmt);
  const dur = await page.evaluate(() => window.DURATION);
  await page.evaluate((t) => window.seek(t), t == null ? dur : t);
  await page.screenshot({ path: path.join(DIR, out), type: 'png' });
  await page.close();
  console.log(out);
}

(async () => {
  const [what = 'all', a, b] = process.argv.slice(2);
  const browser = await chromium.launch();
  try {
    if (what === 'frame') await renderStill(browser, parseFloat(a), b === 'story' ? 'story' : 'portrait', `frame-${a}${b === 'story' ? '-story' : ''}.png`);
    if (what === 'all' || what === 'portrait') await renderVideo(browser, 'portrait');
    if (what === 'all' || what === 'story') await renderVideo(browser, 'story');
    if (what === 'all' || what === 'png') await renderStill(browser, null, 'portrait', 'carte-voeux-2027.png');
  } finally {
    await browser.close();
  }
})();
