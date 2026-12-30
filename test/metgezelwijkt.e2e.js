/* RAHUL BLIJFT BEREIKBAAR, MAAR LIGT NOOIT BOVEN EEN GEOPEND VENSTER.

   Het blok van de metgezel staat op z-index 9980 en zweeft daarmee boven
   vrijwel elk venster in dit huis (de bladen van Clips staan op 10, de
   onboarding-poort op 130). Die vensters openen onderaan, want dat is de
   telefoonvorm hier, en dus lagen hun onderste knoppen onder de balk van
   Rahul. In Clips was dat letterlijk de knop "Sluit": met een vinger niet te
   raken, en in test/clips-studio.e2e.js dertig seconden lang "intercepts
   pointer events".

   Rahul is inmiddels de centrale Command-tab in de kop. De oude zwevende
   metgezel bestaat bewust niet meer. Deze toets bewaakt dezelfde belofte in
   de nieuwe architectuur: de tab is er, een dialoog ligt erboven en vangt de
   tik, en na sluiten is Rahul direct weer bereikbaar.

   Draai: npm run e2e (of los: node --test test/metgezelwijkt.e2e.js) */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer, stopHard, letOpFouten, laadPlaywright, browserOpties, geenBrowser } = require('./helper');

const pw = laadPlaywright();

async function bereikbaar(page) {
  const terug = page.getByRole('button', { name: 'Sluit Rahul', exact: true });
  if (await terug.isVisible()) await terug.click();
  await require('./lib/edge-uit').edgeUit(page);
  const knop = page.locator('.ds-edge [data-ds-edge="rahul"]');
  await knop.waitFor();
  const r = await knop.boundingBox();
  assert.ok(r.width >= 44 && r.height >= 44, 'Rahul houdt een bereikbaar aanraakvlak');
  assert.equal(await page.locator('.ds-edge__balk').count(), 1);
  assert.equal(await knop.evaluate(n => !!n.closest('[inert]')), false);
}
async function venster(page, id, sluiten) {
  await page.locator(id + '.open').waitFor();
  await page.waitForFunction(() => !!document.querySelector('.ds-edge').closest('[inert]'));
  assert.equal(await page.locator('.ds-edge__balk').count(), 1, 'hetzelfde casco blijft bestaan');
  const knop = page.locator(sluiten);
  await knop.scrollIntoViewIfNeeded();
  assert.equal(await knop.evaluate(n => { const r=n.getBoundingClientRect();return n.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)); }), true, 'de sluitknop krijgt de echte tik');
  await knop.click();
  await page.locator(id).waitFor({ state: 'hidden' });
  await bereikbaar(page);
}

test('de metgezel wijkt voor een venster en komt daarna terug',
  { skip: geenBrowser(pw) }, async () => {
  const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-mgzwijkt-'));
  const { child, base } = await startServer({ env: { SMTP_URL: '', RTG_AI_UIT: '1', RTG_DATA_DIR: TMP } });
  let browser;
  try {
    const u = Date.now().toString().slice(-8);
    const lid = await fetch(base + '/api/auth/register', { method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Wijklid', email: 'mw' + u + '@x.nl', phone: '06' + u,
        password: 'geheim12345', geboortedatum: '1990-03-03', tier: 'rtg', pasApp: 'rtg' }) }).then(r => r.json());
    assert.ok(lid.token, 'het lid is ingelogd');
    require('./helper').maakBetaaldRtgTestaccount(TMP, 'mw' + u + '@x.nl');
    /* Een eigen clip, zodat de feed een kaart heeft met bladen erachter. Zonder
       kaart staat er niets om te openen en toetst de tweede helft niets. */
    const clip = await fetch(base + '/api/clips/maak', { method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + lid.token },
      body: JSON.stringify({ titel: 'Proefclip', duurS: 9, mbGeschat: 1 }) }).then(r => r.json());
    assert.ok(clip.id, 'er staat een kaart in de feed');

    browser = await pw.chromium.launch(browserOpties(pw));
    const ctx = await browser.newContext({ viewport: { width: 900, height: 800 }, serviceWorkers: 'block' });
    await ctx.addInitScript((t) => {
      try { localStorage.setItem('rtg_member_token', t); localStorage.setItem('rtg_cookieinfo_v1', '1'); } catch (e) {}
    }, lid.token);
    const page = await ctx.newPage();
    const fouten = letOpFouten(page, []);

    /* Clips, want daar kwam de melding vandaan: een blad dat onderaan opent,
       met zijn sluitknop precies op de plek van de balk. */
    await page.goto(base + '/apps/clips.html', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.ds-edge__balk', { state: 'attached' });
    await bereikbaar(page);
    assert.equal(await page.locator('#studioOpen').evaluate(n => { for(; n; n=n.parentElement) if(['fixed','sticky'].includes(getComputedStyle(n).position)) return true; return false; }), false,
      'de inline hoofdhandeling vormt geen tweede vaste duimstrook');

    /* De enterprise-workspace wordt bewust als kleine vervolgmodule geladen.
       Bewaak dat die opsplitsing niet alleen compileert, maar ook echt landt
       en beide veilige voorbereidingsknoppen blijft bedienen. */
    await page.waitForSelector('.rtg-one [data-one-decision]', { state: 'attached', timeout: 10000 });
    await require('./helper').edgeRahul(page);
    await page.getByRole('textbox', { name: 'Vraag Rahul', exact: true }).fill('Wat zie je op dit scherm?');
    await page.getByRole('textbox', { name: 'Vraag Rahul', exact: true }).press('Enter');
    await page.waitForSelector('[data-build-plan]:visible');

    /* HIER STOND EEN VASTGEPINDE DECORTEKST, en dat is precies waarom deze
       twee regels omvielen. De knop schreef vroeger zelf "5 DOMEINEN
       GESIMULEERD" en "4 voorbereid · 0 uitgevoerd" in het scherm zonder iets
       te simuleren; deze toets pinde die bewering vast en hield haar daarmee in
       leven. De Live Twin haalt de stand nu bij de server: eerst een
       tussenstand, daarna de echte status met het aantal bevestigde bronnen.
       Toevallig zijn dat er ook vijf -- maar nu gemeten in plaats van beweerd.

       Dus toetsen we niet langer een geslaagde controle maar de echte RONDE:
       de Proof Rail komt alleen in de "n BRONVERMELDINGEN"-vorm te staan als
       de server werkelijk een pakket met bronnen heeft geleverd. Een bron is
       nog geen goedkeuring; de aparte uitvoeringsgrens blijft dus leidend.
       Deze toets zakt dus zodra die ronde stilvalt, en niet zodra iemand een
       woord in de koptekst wijzigt. */
    await page.locator('[data-build-plan]:visible').first().click();
    await page.waitForFunction(
      () => /^\d+ BRONVERMELDINGEN$/.test(((document.querySelector('[data-proof-count]') || {}).textContent || '').trim()),
      null, { timeout: 20000 });
    const bronnen = (await page.textContent('[data-proof-count]')).trim().match(/^(\d+) BRONVERMELDINGEN$/);
    assert.ok(Number(bronnen[1]) >= 1, 'de server heeft minstens een bron bevestigd, dus de ronde is echt gelopen');
    assert.equal((await page.textContent('[data-flow-evidence]')).trim(), bronnen[1] + ' ontvangen bronvermeldingen',
      'de Evidence-stap telt dezelfde ontvangen bronnen zonder ze controles te noemen');
    assert.notEqual((await page.textContent('[data-twin-state]')).trim(), 'BRONNEN CONTROLEREN',
      'de twin blijft niet in de tussenstand hangen');

    /* De tweede knop. Zonder wachtend voorstel voert hij niets uit en zegt dat
       ook -- dat is de grens die deze PR bewaakt. Dus: hij antwoordt zichtbaar,
       en de uitvoeringsstand springt níet op uitgevoerd. */
    const logVoor = await page.evaluate(() => document.querySelector('.rtg-command-log').children.length);
    const standVoor = (await page.textContent('[data-decision-state]')).trim();
    await page.click('[data-one-decision]');
    await page.waitForFunction(n => document.querySelector('.rtg-command-log').children.length > n,
      logVoor, { timeout: 10000 });
    const standNa = (await page.textContent('[data-decision-state]')).trim();
    assert.equal(standNa, standVoor, 'zonder wachtend voorstel verandert de serveruitkomst niet');
    assert.doesNotMatch(standNa, /SERVER BEVESTIGD|UITGEVOERD EN GELOGD/,
      'zonder wachtend voorstel claimt de interface geen uitvoering');

    await page.click('.rtg-command-close');
    await bereikbaar(page);

    await require('./lib/persoonlijk-ds').openActie(page, 'Clipstudio openen');
    await venster(page, '#studio', '#studioDicht');

    // Een tweede, onafhankelijk venster moet dezelfde voorrang krijgen.
    await page.locator('.clip .laag .knop', { hasText: 'Bewerken' }).first().click();
    await venster(page, '#knipSheet', '#knipDicht');

    await page.setViewportSize({ width: 390, height: 844 });
    assert.equal(await page.locator('#studioOpen').evaluate(n => { for(; n; n=n.parentElement) if(['fixed','sticky'].includes(getComputedStyle(n).position)) return true; return false; }), false);
    await require('./lib/persoonlijk-ds').openActie(page, 'Clipstudio openen');
    await venster(page, '#studio', '#studioDicht');

    assert.deepEqual(fouten, [], 'geen fout op de pagina');
  } finally {
    if (browser) await browser.close();
    await stopHard(child);
    try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
  }
});
