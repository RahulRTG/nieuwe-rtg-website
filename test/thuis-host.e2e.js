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

/* EEN TIK GELDT VOOR WAT JE INDRUKTE. Het wereldkader komt pas als zijn scripts binnen zijn en
   verhuist dan de hele pagina. Hier valt dat precies tussen indrukken en loslaten op het tabblad
   Host; wegslepen blijft annuleren. Muis en aanraken apart: bij aanraken kiest de browser het doel
   van de klik pas na het loslaten. */
for (const [wat, slepen, vinger] of [['met de muis komt de tik aan', 0], ['met de muis annuleert wegslepen', 60],
  ['met de vinger komt de tik aan', 0, true], ['met de vinger annuleert wegslepen', 60, true]]) {
  test('de pagina verhuist onder je tik: ' + wat, { skip }, async () => {
    const host = await lid('Tik' + nr);
    const ctx = await browser.newContext({ viewport: { width: 390, height: 900 }, serviceWorkers: 'block', reducedMotion: 'reduce', hasTouch: !!vinger });
    try {
      await ctx.addInitScript((t) => { localStorage.setItem('rtg_member_token', t); localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, host.token);
      const page = await ctx.newPage(), fouten = letOpFouten(page, []);
      let laat, gevraagd; const wacht = new Promise((r) => { laat = r; }), kaderKomt = new Promise((r) => { gevraagd = r; });
      await page.route('**/shared/interface/world-desktop-surface.js*', async (r) => { gevraagd(); await wacht; await r.continue(); });
      await page.goto(srv.base + '/apps/thuis.html', { waitUntil: 'domcontentloaded' });
      const knop = page.locator('#tabHost'), stil = () => page.evaluate(() => new Promise((klaar) => {
        /* Een halve seconde op dezelfde plek: dan staat de knop stil. */
        let top = NaN, sinds = 0;
        const kijk = (nu) => { const t = document.querySelector('#tabHost').getBoundingClientRect().top;
          if (t !== top) { top = t; sinds = nu; } if (nu - sinds > 500) klaar(); else requestAnimationFrame(kijk); };
        requestAnimationFrame(kijk);
      }));
      await kaderKomt; // vanaf hier luistert rtg-world-desktop.js, en ligt de verhuizing stil
      const cdp = await ctx.newCDPSession(page);
      const raak = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
      await page.evaluate(() => {
        window.addEventListener('pointerdown', (e) => { window.__op = e.target.id; window.__los = 0; }, true);
        for (const soort of ['pointerup', 'pointercancel']) window.addEventListener(soort, () => { window.__los = performance.now(); }, true);
      });
      let vak, x, y, raakt = false;
      /* Een laat stijlblad kan de knop nog verplaatsen tussen meten en indrukken. Dan drukte de proef op
         iets anders; die druk vervalt en hij mikt opnieuw. */
      for (let keer = 0; keer < 5 && !raakt; keer++) {
        await stil();
        vak = await knop.boundingBox(); x = vak.x + vak.width / 2; y = vak.y + vak.height / 2;
        if (vinger) await raak('touchStart', { x, y });
        else { await page.mouse.move(x, y); await page.mouse.down(); }
        raakt = await page.evaluate(() => window.__op === 'tabHost');
        if (!raakt) { if (vinger) await raak('touchCancel'); else { await page.mouse.move(5, 5); await page.mouse.up(); } }
      }
      assert.ok(raakt, 'de proef drukt op het tabblad Host');
      laat();
      await page.waitForSelector('body[data-rtg-desktop-state="ready"]');
      /* Hoever het kader de knop zelf verplaatst, hangt af van wat er al geladen was (gemeten: van 5px
         tot ver weg). Ligt hij nog onder de vinger, dan komt er 200px bij. */
      await stil();
      const los = await knop.boundingBox();
      if (y >= los.y && y <= los.y + los.height) {
        await page.evaluate(() => { const b = document.createElement('div'); b.style.height = '200px'; document.querySelector('#tabHost').parentElement.before(b); });
        await stil();
      }
      const na = await knop.boundingBox();
      assert.ok(y < na.y || y > na.y + na.height, 'de proef klopt: de knop ligt niet meer onder de vinger (' + vak.y + ' naar ' + na.y + ')');
      if (slepen) await (vinger ? raak('touchMove', { x, y: y + slepen }) : page.mouse.move(x, y + slepen));
      await (vinger ? raak('touchEnd') : page.mouse.up());
      if (slepen) {
        /* Een verdwaalde klik komt hooguit 600 ms na het loslaten nog aan (rtg-world-desktop.js). Pas als de
           pagina zelf voorbij die grens is, staat vast dat er geen klik meer volgt. */
        await page.waitForFunction(() => window.__los && performance.now() - window.__los > 650, null, { timeout: 8000 });
        assert.equal(await page.locator('#secHost').isVisible(), false, 'wegslepen opent het tabblad niet');
      } else await page.locator('#secHost').waitFor({ timeout: 8000 });
      assert.deepEqual(fouten, [], 'geen JS-fouten: ' + fouten.join(' | '));
    } finally { await ctx.close(); }
  });
}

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
