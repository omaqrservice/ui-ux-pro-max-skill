// Vérification automatique d'une page générée (Playwright, téléphone 390x844).
// Usage : node restaurant-qr/generator/check.js restaurant-qr/clients/<slug>/index.html [capture.png]
// Scénario : ouvre la table 1, ajoute un plat, choisit le dernier moyen de paiement, valide,
// vérifie que la commande arrive en cuisine et dans le tableau du patron. Code de sortie 1 si erreur JS.
const path = require('path');
const { chromium } = require('playwright');
(async () => {
  const file = process.argv[2];
  if (!file) { console.error('Usage : node check.js <index.html> [capture.png]'); process.exit(2); }
  const shot = process.argv[3] || path.join(path.dirname(file), 'capture-telephone.png');
  const url = 'file://' + path.resolve(file);
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/net::|ERR_|Failed to load resource/.test(m.text())) errors.push('console : ' + m.text()); });
  let ok = true; const res = {};
  try {
    await page.goto(url + '#table-1'); await page.waitForTimeout(500);
    res.restaurant = (await page.textContent('#rname')).trim();
    res.plats = await page.$$eval('#menu .item', n => n.length);
    await page.click('#menu button.add >> nth=0');
    await page.click('#pays button >> nth=-1');
    res.bouton = (await page.textContent('#send')).trim();
    await page.screenshot({ path: shot });
    await page.click('#send'); await page.waitForTimeout(300);
    res.suivi = (await page.textContent('#track')).replace(/\s+/g, ' ').trim().slice(0, 100);
    await page.goto(url + '#cuisine'); await page.waitForTimeout(300);
    res.nouvellesEnCuisine = +(await page.textContent('#c-n'));
    await page.goto(url + '#patron'); await page.waitForTimeout(300);
    res.chiffreDuJour = (await page.textContent('#ca')).trim();
    res.tablesSurLePlan = await page.$$eval('#map circle', n => n.length);
    if (!res.suivi || res.nouvellesEnCuisine < 1) { ok = false; errors.push('La commande n\'est pas arrivée en cuisine.'); }
  } catch (e) { ok = false; errors.push('Scénario interrompu : ' + e.message); }
  await browser.close();
  res.capture = shot; res.erreurs = errors;
  console.log(JSON.stringify(res, null, 2));
  process.exit(ok && !errors.length ? 0 : 1);
})();
