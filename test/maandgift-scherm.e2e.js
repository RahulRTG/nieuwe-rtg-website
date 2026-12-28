/* DE MAANDGIFT IN EEN ECHTE BROWSER: eerst de boardroom, dan de gever.

   WAT DEZE TOETS VASTLEGT:
   1. De boardroom krijgt de giftstand via het SCHERM open. Dat kon niet: de
      vormen (besluit 2, GIFT.md) waren nergens te kiezen en "Open zetten"
      weigerde daarop. Alleen de wallet komt hier over de route.
   2. Een gever ziet eerst de zinnen van de server en bevestigt daarna; een
      ander bedrag intikken haalt de voorproef weg.
   3. Zonder pas zegt het scherm dat er niets wordt afgeschreven.
   4. Stoppen kan op hetzelfde scherm.
   5. Het kantoor ziet de machtiging op codenaam en legt het contract vast.

   Draai los: node --test test/maandgift-scherm.e2e.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { edgeBediening, wachtOpSchil, startServer, stop, letOpFouten, laadPlaywright, browserOpties, geenBrowser,
  kantoorAlsPersoon, wachtOpTekst, tekstVan } = require('./helper');

const pw = laadPlaywright();

test('Maandgift: de boardroom zet hem open, een gever geeft per maand en stopt weer', { skip: geenBrowser(pw) }, async () => {
  const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-maandgift-scherm-'));
  const { child, base } = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP, OFFICE_CODE: 'MAANDGIFT' } });
  const post = async (pad, body, token) => {
    const r = await fetch(base + pad, { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' },
      token ? { Authorization: 'Bearer ' + token } : {}), body: JSON.stringify(body || {}) });
    return { status: r.status, body: await r.json().catch(() => ({})) };
  };
  let browser;
  try {
    const kantoor = await kantoorAlsPersoon(base);
    assert.ok(kantoor, 'geen kantoorsessie');
    const stad = await post('/api/rtfos/stad/maak', { naam: 'Haarlem' }, kantoor);
    const stadId = stad.body.stad && stad.body.stad.id;
    assert.ok(stadId, JSON.stringify(stad.body).slice(0, 200));
    await post('/api/rtfos/stad/status', { id: stadId, status: 'actief' }, kantoor);
    assert.equal((await post('/api/rtfos/gift/stand/zet', { ontvanger: { soort: 'wallet', code: 'RTF-WALLET' } }, kantoor)).status, 200);
    const reg = await post('/api/auth/register', { name: 'Gijs Gever', email: 'gijs' + Date.now() + '@voorbeeld.test',
      password: 'geheim12345', geboortedatum: '1990-03-03', pasApp: 'rtg' });
    assert.ok(reg.body.token);
    const codenaam = reg.body.state.user.codename;

    browser = await pw.chromium.launch(browserOpties(pw));
    const fouten = [];
    const open = async (sleutel, token, pad, viewport) => {
      const ctx = await browser.newContext({ viewport });
      await ctx.addInitScript(([k, t]) => { localStorage.setItem(k, t); localStorage.setItem('rtg_lang', 'nl');
        localStorage.setItem('rtg_cookieinfo_v1', '1'); }, [sleutel, token]);
      const p = await ctx.newPage();
      letOpFouten(p, fouten);
      await p.goto(base + pad, { waitUntil: 'domcontentloaded' });
      return p;
    };

    /* 1. De boardroom. */
    const k = await open('rtg_office_token', kantoor, '/apps/foundation/kantoor.html', { width: 1200, height: 1000 });
    /* Zodra Edge klaar is, toont die de tabbladen en verdwijnt de rij op de
       pagina. Klikken in die rij won het alleen op een snelle machine. */
    const giften = async () => { await edgeBediening(k, 'Giften'); await k.waitForSelector('#giftWissel', { state: 'visible' }); };
    await giften();
    await k.locator('#giftWissel').click();
    await wachtOpTekst(k, /Welke giftvormen/, { in: '#giftMeld' });
    await k.locator('[data-vorm="eenmalig"]').click();
    await k.waitForSelector('[data-vorm="eenmalig"][aria-pressed="true"]', { state: 'attached' });
    await k.locator('#giftWissel').click();
    await wachtOpTekst(k, /Ja, giften staan open/, { in: '#giftIn' });

    /* 2 en 3. De gever, op telefoonbreedte. */
    const p = await open('rtg_member_token', reg.body.token, '/apps/foundation/geven.html', { width: 390, height: 844 });
    await p.waitForSelector('#maandKaart', { state: 'visible' });
    assert.ok(await p.locator('#maandTeken').isVisible(), 'zonder pas horen de machtigingsvelden er te staan');
    await p.locator('#maandStad').selectOption(stadId);
    await p.locator('#maandEuro').fill('9');
    await p.locator('#maandReken').click();
    await wachtOpTekst(p, /ten minste € 10,00/, { in: '#maandMeld' });
    assert.equal(await p.locator('#maandJa').isVisible(), false);
    await p.locator('#maandEuro').fill('15');
    await p.locator('#maandHouder').fill('G. Gever');
    await p.locator('#maandIban').fill('4300');
    await p.locator('#maandMax').fill('20');
    await p.locator('#maandReken').click();
    await p.waitForSelector('#maandJa', { state: 'visible' });
    assert.equal(await tekstVan(p, '#maandBedrag'), '€ 15,00 per maand');
    assert.equal(await p.evaluate(() => document.activeElement.id), 'maandProef', 'wie voorleest, hoort de gevolgen niet');
    assert.match(await tekstVan(p, '#maandGevolgen'), /Haarlem.*niets afgeschreven.*transactiekosten/s);
    await p.locator('#maandEuro').fill('16');
    assert.equal(await p.locator('#maandJa').isVisible(), false, 'na een ander bedrag stond de oude voorproef er nog');
    await p.locator('#maandReken').click();
    await p.waitForSelector('#maandJa', { state: 'visible' });
    await p.locator('#maandJa').click();
    await wachtOpTekst(p, /€ 16,00 per maand aan Haarlem/, { in: '#maandNu' });
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'het scherm schuift zijwaarts');
    if (process.env.RTG_SCHERMFOTO) await p.locator('#maandKaart').screenshot({ path: process.env.RTG_SCHERMFOTO + '-gever.png' });

    /* 5. Het kantoor. */
    await k.reload({ waitUntil: 'domcontentloaded' });
    await wachtOpTekst(k, new RegExp(codenaam.replace(/[^\w ]/g, '.')), { in: '#incassoIn' });
    assert.ok(!(await tekstVan(k, '#incassoIn')).includes('G. Gever'), 'de naam op de rekening staat op het kantoorscherm');
    await giften();
    await k.locator('#incId').fill('DE98ZZZ09999999999');
    await k.locator('#incBank').fill('Voorbeeldbank');
    await k.locator('#incKenmerk').fill('INC-1');
    await k.locator('#incVanaf').fill('2027-01-01');
    if (process.env.RTG_SCHERMFOTO) await k.screenshot({ path: process.env.RTG_SCHERMFOTO + '-kantoor.png', fullPage: true });
    await k.locator('#incassoZet').click();
    await wachtOpTekst(k, /DE98ZZZ09999999999/, { in: '#incassoIn' });
    assert.match(await tekstVan(k, '#incassoIn'), /nog niets geïnd/);

    /* 4. Stoppen, ook als de boardroom giften inmiddels dicht heeft gezet. */
    assert.equal((await post('/api/rtfos/gift/stand/zet', { stand: 'dicht' }, kantoor)).status, 200);
    await p.reload({ waitUntil: 'domcontentloaded' });
    await wachtOpSchil(p); // de schil verschuift de pagina nog; een klik ertussen valt naast de knop
    await p.waitForSelector('#maandStop', { state: 'visible' });
    assert.equal(await p.locator('#maandReken').isVisible(), false, 'er was een nieuwe maandgift te zetten terwijl giften dicht staan');
    await p.locator('#maandStop').click();
    await wachtOpTekst(p, /Je maandgift is gestopt/, { in: '#maandMeld' });
    assert.ok(await p.locator('#maandMeld').isVisible(), 'de bevestiging van het stoppen was niet te zien');
    assert.equal(await p.locator('#maandStop').count(), 0);
    assert.deepEqual(fouten, [], 'JS-fouten: ' + fouten.join(' | '));
  } finally {
    if (browser) await browser.close();
    await stop(child);
    try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) { /* weg is weg */ }
  }
});
