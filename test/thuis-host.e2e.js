/* HET VERBLIJF VAN EEN GAST DIE ZIJN GEGEVENS LIET VERWIJDEREN, op het scherm van de verhuurder
   (public/apps/thuis.html, kern/thuis/vergeten.js).

   Een lopend verblijf blijft staan als de gast zijn account laat verwijderen: hij slaapt er, en
   de verhuurder krijgt er geld voor. Maar de gast kan zelf niet meer uitchecken, en de
   verhuurder had er geen knop voor. Dan komt het verblijf nooit af, en de uitbetaling ook niet.

   Vastgelegd in een echte browser: de verhuurder ziet het lopende verblijf zonder de naam van
   de gast, checkt hem uit, en het geld blijft vaststaan tot de dag na vertrek. Bij een verblijf dat nog moet
   beginnen staat geen knop.
   Draai: node --test test/thuis-host.e2e.js */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { startServer, stopNet, letOpFouten, laadPlaywright, browserOpties, geenBrowser, wachtOpSchil, maakBetaaldRtgTestaccount } = require('./helper');
const { datumIn } = require('../server/kern/tijdzone');

const pw = laadPlaywright(), skip = geenBrowser(pw);
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-thuis-host-'));
let srv, browser;
const morgen = (dag, n) => new Date(Date.parse(dag + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10);

async function post(pad, body, token) {
  const r = await fetch(srv.base + pad, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body || {}) });
  const uit = await r.json();
  assert.equal(r.status, 200, pad + ' ' + JSON.stringify(uit).slice(0, 200));
  return uit;
}
let nr = 0;
async function lid(naam) {
  const email = naam.toLowerCase() + '@voorbeeld.test';
  const { token } = await post('/api/auth/register', { name: naam + ' Verblijf', email, password: 'Geheim123!', phone: '06123456' + (10 + nr++), geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' });
  maakBetaaldRtgTestaccount(TMP, email);
  return { token, codenaam: (await post('/api/state', {}, token)).codename };
}
test.before(async () => {
  if (skip) return;
  srv = await startServer({ env: { NODE_ENV: 'test', RTG_DEMO: '1', RTG_AI_UIT: '1', SMTP_URL: '', RTG_STORE: 'json', RTG_DATA_DIR: TMP } });
  browser = await pw.chromium.launch(browserOpties(pw));
});
test.after(async () => {
  try { if (browser) await browser.close(); }
  finally { if (srv && srv.child.exitCode === null) await stopNet(srv.child); fs.rmSync(TMP, { recursive: true, force: true }); }
});

test('de verhuurder checkt een verwijderde gast uit, en het geld staat nog vast', { skip }, async () => {
  const host = await lid('Bram'), gast = await lid('Anna'), later = await lid('Carla'), vandaag = datumIn();
  const { huis } = await post('/api/thuis/huis', { huis: { titel: 'Tuinhuis', plaats: 'Haarlem', type: 'appartement', prijs: 90, maxGasten: 2, instant: true } }, host.token);
  const nu = (await post('/api/thuis/boek', { id: huis.id, van: vandaag, tot: morgen(vandaag, 2), gasten: 1 }, gast.token)).boeking;
  // sinds 30 december 2026 betaalt de gast vooraf via RTG Pay; het geld staat dan vast tot de dag na vertrek
  await post('/api/thuis/betaal', { ref: nu.ref, totaal: nu.prijsopbouw.totaal }, gast.token);
  const straks = (await post('/api/thuis/boek', { id: huis.id, van: morgen(vandaag, 20), tot: morgen(vandaag, 22), gasten: 1 }, later.token)).boeking;
  await post('/api/thuis/betaal', { ref: straks.ref, totaal: straks.prijsopbouw.totaal }, later.token);
  // er staat nog geld vast: het lid hoort dat eerst, en bevestigt dan (test/thuis-geldrest.test.js)
  await post('/api/privacy/delete', { geldGezien: true }, gast.token);

  const ctx = await browser.newContext({ viewport: { width: 390, height: 900 }, serviceWorkers: 'block', reducedMotion: 'reduce' });
  await ctx.addInitScript((t) => { localStorage.setItem('rtg_member_token', t); localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, host.token);
  const page = await ctx.newPage(), fouten = letOpFouten(page, []);
  const geladen = []; page.on('framenavigated', (f) => { if (f === page.mainFrame()) geladen.push(f.url().replace(srv.base, '')); });
  await page.goto(srv.base + '/apps/thuis.html', { waitUntil: 'domcontentloaded' });
  /* De tabbalk verschuift nog zolang de schil laadt. Een tik in dat moment landt naast de knop en
     doet niets: 11 van de 500 rondes op volle snelheid, en 0 van de 500 als de schil eerst staat. */
  await wachtOpSchil(page);
  await page.locator('#tabHost').click();
  await page.locator('#tabHost.aan').waitFor();
  const bord = page.locator('#hBord'), rij = (b) => bord.locator('.boeking', { hasText: b.van + ' tot ' + b.tot });
  // Zakt de toets toch, dan staat erbij wat het scherm toonde en wat de server antwoordt.
  await rij(nu).waitFor().catch(async (e) => {
    const api = await post('/api/thuis/bord', {}, host.token).catch((f) => ({ komend: f.message }));
    throw new Error('het lopende verblijf staat niet op het bord. Scherm: ' + JSON.stringify(await bord.innerText()) +
      '; tabblad: ' + (await page.locator('.tabs .aan').innerText()) + '; geladen: ' + geladen.join(' ') +
      '; server: ' + JSON.stringify(api.komend) + '; fouten: ' + JSON.stringify(fouten), { cause: e });
  });
  assert.match(await rij(nu).innerText(), /ingecheckt/i);
  assert.equal((await bord.innerText()).includes(gast.codenaam), false, 'de naam van de verwijderde gast staat er niet');
  assert.equal(await rij(straks).getByRole('button', { name: 'Check-uit' }).count(), 0, 'wie nog moet komen, checkt niet uit');
  const knop = rij(nu).getByRole('button', { name: 'Check-uit' }), maat = await knop.boundingBox();
  assert.ok(maat && maat.x >= 0 && maat.x + maat.width <= 390, 'de knop past op een telefoon');

  await knop.click();
  // hij verdwijnt niet meer: onder "Net afgerond" blijft staan wanneer het geld komt
  await knop.waitFor({ state: 'detached' });
  await bord.getByText('Net afgerond', { exact: true }).waitFor();
  assert.match(await rij(nu).innerText(), /staat vast bij RTG/);
  assert.equal((await bord.innerText()).includes(gast.codenaam), false);
  await rij(straks).waitFor();
  assert.deepEqual(fouten, []);
  await ctx.close();

  await stopNet(srv.child);
  const bewaard = JSON.parse(fs.readFileSync(path.join(TMP, 'db.json'), 'utf8')).thuisBoekingen.find((b) => b.ref === nu.ref);
  assert.equal(bewaard.status, 'uitgecheckt');
  assert.equal(bewaard.uitbetaling, undefined, 'er hoeft niets meer te worden afgesproken');
  assert.equal(bewaard.geld.centen, nu.prijsopbouw.totaal * 100); assert.equal(bewaard.geld.vrij, undefined, 'nog niet bij de verhuurder');
});
