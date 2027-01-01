'use strict';
/* DE STAVING OP HET SCHERM: wat Rahul niet terugvond, staat onder zijn antwoord.

   De stuurlus geeft `staving` mee (server/kern/stuur/staving.js). Zonder scherm
   is dat een veld dat niemand leest. De Rahul-tab zet daarom onder het antwoord
   EEN ingetogen regel met wat NIET is teruggevonden in de gereedschappen van die
   beurt -- en niets als alles terugkwam, want een gevonden getal bewijst niet
   dat het in de juiste betekenis is gebruikt.

   Het antwoord van /api/fluister wordt in de browser nagemaakt: wat hier getoetst
   wordt is het SCHERM, niet het model. De server-kant staat in
   test/staving.test.js (toets 11 draait de echte stuurlus).

   MUTATIES GEZIEN ZAKKEN:
     a. rahul-tab.js geeft `noot` niet door aan voeg()        -> de regel ontbreekt
     b. helpers.noot() geeft ook zonder nietGevonden een regel -> tweede antwoord
     c. helpers.bericht() zet de noot zonder tekst() erin (geen escape) -> de
        <b> wordt een element in plaats van tekst */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { laadScherm, startServer, stop, maakBetaaldRtgTestaccount, browserOpties, geenBrowser, letOpFouten, wachtTot } = require('./helper');

const pw = laadScherm();

test('de Rahul-tab zet onder een antwoord wat niet is teruggevonden, en anders niets', { skip: geenBrowser(pw) }, async () => {
  const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-staving-scherm-'));
  const { child, base } = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP } });
  let browser;
  try {
    const r = await fetch(base + '/api/auth/register', { method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'Staving Lid', email: 'staving' + process.pid + '@x.nl',
        phone: '0612345789', password: 'geheim123', geboortedatum: '1990-01-01', tier: 'rtg' }) });
    const reg = await r.json();
    assert.ok(reg.token, 'lid-registratie geeft een token');
    maakBetaaldRtgTestaccount(TMP, 'staving' + process.pid + '@x.nl');
    browser = await pw.chromium.launch(browserOpties(pw));
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    await ctx.addInitScript((t) => {
      try {
        localStorage.setItem('rtg_member_token', t);
        localStorage.setItem('rtg_lang', 'nl');
        localStorage.setItem('rtg_cookieinfo_v1', '1');
      } catch (e) {}
    }, reg.token);

    /* Twee antwoorden na elkaar: het eerste met iets dat niet terugkwam (en een
       stukje HTML dat als TEKST moet blijven), het tweede zonder. */
    const antwoorden = [
      { antwoord: 'Je hebt 3 afspraken en 99 herinneringen.', aiBeschikbaar: true,
        staving: { graad: 'onbekend', nietGevonden: ['99', '<b>x</b>'], ankers: [] } },
      { antwoord: 'Je hebt 3 afspraken.', aiBeschikbaar: true,
        staving: { graad: 'gemeten', nietGevonden: [], ankers: [] } }
    ];
    let n = 0;
    await ctx.route('**/api/fluister', (route) => route.fulfill({ status: 200,
      contentType: 'application/json', body: JSON.stringify(antwoorden[Math.min(n++, antwoorden.length - 1)]) }));

    const page = await ctx.newPage();
    const fouten = letOpFouten(page, []);
    await page.goto(base + '/apps/mijn-neigingen.html', { waitUntil: 'domcontentloaded' });
    await wachtTot(page, () => !!window.RTGRahulTabHelpers && !!window.RTGRahulSession && !!window.RTGRahulApproval,
      null, { wat: 'de geladen gespreks- en bronvermeldingslaag' });
    await require('./lib/persoonlijk-ds').openActie(page, 'Rahul openen');
    await wachtTot(page, () => { const p = document.querySelector('.rtg-rahul-page'); return !!p && !p.hidden; },
      null, { wat: 'het Rahul-paneel open' });

    const vraag = async (q) => {
      await page.locator('.rtg-rahul-page input[aria-label="Vraag Rahul"]').fill(q);
      await page.locator('.rtg-rahul-page input[aria-label="Vraag Rahul"]').press('Enter');
    };

    await vraag('Hoeveel afspraken heb ik?');
    await wachtTot(page, () => [...document.querySelectorAll('.rtg-command-msg')].some(m => /99 herinneringen/.test(m.textContent)),
      null, { wat: 'het eerste antwoord' });
    const noten = () => page.$$eval('.rtg-command-noot', (els) => els.map(e => e.textContent));
    const eerste = await noten();
    assert.equal(eerste.length, 1, 'onder het eerste antwoord staat een regel: ' + JSON.stringify(eerste));
    assert.match(eerste[0], /Niet teruggevonden in wat Rahul opzocht: 99, <b>x<\/b>\. Lees dat als onbekend\./);
    assert.equal(await page.$$eval('.rtg-command-noot b', (els) => els.length), 0,
      'wat uit het antwoord komt, is tekst en nooit opmaak');

    await vraag('En nu?');
    await wachtTot(page, () => [...document.querySelectorAll('.rtg-command-msg')]
      .some(m => /^RAHULJe hebt 3 afspraken\.$/.test(m.textContent.trim())), null, { wat: 'het tweede antwoord' });
    assert.equal((await noten()).length, 1, 'alles teruggevonden: dan komt er geen regel bij');
    assert.deepEqual(fouten, [], 'geen consolefouten');
  } finally {
    if (browser) await browser.close();
    await stop(child);
  }
});

/* WAT RAHUL OVER JE WEET, EN EEN WISSING DIE NIET BEVESTIGD IS. Het tijdelijke antwoord
   (503, onzeker) wordt nagemaakt; de wissing en de herbevestiging gaan naar de echte server.
   De regels zelf staan in test/care-wisherstel*.test.js; hier het scherm: melding, focus,
   toetsenbord, en geen tweede wisopdracht. */
test('een onbevestigde wissing is met het toetsenbord te bevestigen en wist niets opnieuw', { skip: geenBrowser(pw) }, async () => {
  const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-wisherstel-scherm-'));
  const { child, base } = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP } });
  let browser;
  try {
    const post = async (pad, body, token) => (await fetch(base + pad, { method: 'POST',
      headers: { 'content-type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body) })).json();
    const email = 'wisherstel' + process.pid + '@x.nl';
    const { token } = await post('/api/auth/register', { name: 'Herstel Lid', email, phone: '0612345781', password: 'geheim123', geboortedatum: '1990-01-01', tier: 'rtg' });
    assert.ok(token); maakBetaaldRtgTestaccount(TMP, email);
    const stand = await post('/api/onboarding/status', {}, token);
    await post('/api/onboarding/teken', { naam: 'Herstel Lid', akkoord: true, contractVersion: stand.contract.versie }, token);
    for (const tekst of ['ik drink graag cava', 'ik slaap op een hoge verdieping']) assert.ok((await post('/api/fluister/onthoud', { tekst }, token)).ok);

    browser = await pw.chromium.launch(browserOpties(pw));
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await ctx.addInitScript((t) => {
      try { localStorage.setItem('rtg_member_token', t); localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); } catch (e) {}
    }, token);
    const gevraagd = [];
    await ctx.route('**/api/fluister/vergeet', async (route) => {
      const wat = route.request().postDataJSON().wat; gevraagd.push(wat);
      const echt = await route.fetch(), body = await echt.json();
      if (wat === 'bevestig') return route.fulfill({ response: echt, json: body });
      return route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'De opslag is niet bevestigd.', opslagUitkomst: 'onzeker', wisOntvangst: body.wisOntvangst }) });
    });
    const page = await ctx.newPage();
    await page.goto(base + '/apps/app.html#ai', { waitUntil: 'domcontentloaded' });
    await wachtTot(page, () => document.querySelectorAll('#fluisterWrap .js-flweg').length === 2, null, { wat: 'de twee weetjes' });
    await page.locator('#fluisterWrap .js-flweg').first().click();
    await wachtTot(page, () => document.activeElement?.hasAttribute('data-wisstatus'), null, { wat: 'de melding met focus' });
    assert.match(await page.locator('[data-wisstatus]').textContent(), /nog niet bevestigd/);

    await post('/api/fluister/onthoud', { tekst: 'nieuw: ik neem de trein' }, token);
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement.classList.contains('js-wisbevestig')), true, 'de volgende stop is bevestigen');
    await page.keyboard.press('Enter');
    await wachtTot(page, () => /opslag is bevestigd/.test(document.activeElement?.textContent || ''), null, { wat: 'de bevestiging met focus' });
    assert.deepEqual(gevraagd, [0, 'bevestig'], 'een wisopdracht, en daarna alleen de bevestiging');
    assert.equal(await page.locator('#fluisterWrap .js-flweg').count(), 2, 'het andere weetje en het nieuwe staan er nog');

    await page.locator('.js-wissluit').press('Enter');
    await wachtTot(page, () => document.activeElement?.hasAttribute('data-flkop'), null, { wat: 'de focus op de kop' });
    assert.equal(await page.locator('[data-wisherstel]').count(), 0);
  } finally {
    if (browser) await browser.close();
    await stop(child);
  }
});
