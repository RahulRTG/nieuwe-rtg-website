/* DE LUSSEN VAN DE WERKTAFEL OP EEN TELEFOON: een wereld openen, erin rondgaan,
   en weer terugkomen -- met de knoppen die een mens werkelijk gebruikt.

   Vijf historische fouten die samen het gevoel gaven dat je "niet fatsoenlijk door de app
   kunt drukken", en die geen bestaande toets zag omdat elke toets de wereld
   LOS opende (niet in de schil) of Home via de console aanriep in plaats van
   via de balk onderin:

   1) ELKE WERELD HING TWAALF SECONDEN op "... wordt klaargezet". In de schil
      staat een wereld in een iframe, en shared/rtg-vandaag-luxe.js commit daar
      met opzet NIET; shared/rtg-world-start.js wachtte toch op zijn vlag en
      viel pas na de noodtimer door.
   2) TERUG VEEGDE JE DE APP UIT. Het eerste laden van een iframe zet geen stap
      in de geschiedenis (shared/command/bladstand.js).
   3) HOME GING DE SCHIL UIT, naar de LivingOS-momentenfeed, ook vanuit TravelOS:
      de Edge van app.html is die van LivingOS (shared/command.js).
   4) DE KOP ZEI "LIVINGOS" boven elke wereld, en "Dit scherm" in het menu toonde
      de LivingOS-functies (bladstand.js + rtg-edge-smart-menu). En na een
      navigatie binnen een blad bleef het label op de eerste pagina staan.
   5) EEN TABTITEL GING ALS MARKUP de schil in (werktafel.js, innerHTML).

   DE OORSPRONKELIJKE MUTATIES, toen elk nagetrokken: haal in rtg-world-start.js de uitweg voor
   `geschikt()` weg (1 zakt op de tijd), zet in bladstand.js wachtpost() uit
   (2 zakt: de pagina verlaat app.html), haal de vangfase-luisteraar uit
   command.js (3 zakt op de URL), of laat kopwereld() altijd 'living' zetten
   (4 zakt op het label), of zet in rtg-edge-smart-menu `blad` op null (4b zakt).

   De huidige proef bedient de gedeelde Edge en controleert de zichtbare tab
   en V4-kop. Schermacties worden via de vier echte TravelOS-capabilities
   bewezen; de oude wereldshortcuts en verborgen labels zijn geen bewijs.

   Draait alleen waar Playwright beschikbaar is; anders overgeslagen. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { startServer, stop, letOpFouten, laadPlaywright, browserOpties, geenBrowser } = require('./helper');
const fs = require('fs');
const os = require('os');
const path = require('path');

const pw = laadPlaywright();

async function lid(base) {
  const u = Date.now().toString(36);
  const r = await fetch(base + '/api/auth/register', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Lussen Proef', email: 'lussen' + u + '@voorbeeld.test',
      password: 'geheim12345', geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' })
  }).then((x) => x.json());
  assert.ok(r.token, 'registratie hoort een token te geven');
  const status = await fetch(base + '/api/onboarding/status', { method: 'POST',
    headers: { Authorization: 'Bearer ' + r.token } }).then((x) => x.json());
  const t = await fetch(base + '/api/onboarding/teken', { method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + r.token },
    body: JSON.stringify({ naam: 'Lussen Proef', akkoord: true, contractVersion: status.contract.versie }) });
  assert.equal(t.status, 200, 'de proefgebruiker hoort de overeenkomst te kunnen tekenen');
  return r.token;
}

test('werktafel op een telefoon: wereld open, erin, terug, Home -- en je blijft in de app',
  { skip: geenBrowser(pw) }, async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-lussen-'));
  const srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: dataDir } });
  const browser = await pw.chromium.launch(browserOpties(pw));
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
    serviceWorkers: 'block' });
  const page = await ctx.newPage();
  const fouten = [];
  letOpFouten(page, fouten);
  try {
    const token = await lid(srv.base);
    await page.addInitScript((t) => {
      localStorage.setItem('rtg_member_token', t); localStorage.setItem('rtg_cookieinfo_v1', '1');
    }, token);
    await page.goto(srv.base + '/apps/app.html?pas=rtg', { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForSelector('#rtgCommand[data-stand="open"] .cmd-leeg', { timeout: 20000 });
    await page.waitForSelector('body[data-rtg-desktop-state="ready"]');
    const label = () => page.evaluate(() => ({
      wereld: document.body.getAttribute('data-rtg-blad-wereld'),
      kop: document.querySelector('body > .rtg-v4-header .rtg-v4-world')?.textContent || ''
    }));
    assert.equal((await label()).wereld, 'geen', 'op het beginscherm kies je nog een wereld');

    // 1) Een wereld openen: het laadscherm in het blad gaat binnen seconden weg, niet na twaalf.
    const begin = Date.now();
    await page.locator('.cmd-leeg button[data-url="/apps/reizen.html"]').click();
    const blad = page.frameLocator('.ds-command-pane.actief iframe');
    /* TravelOS staat op het RTG Design System en heeft geen laadlaag meer: het
       blad is er zodra de Cover met de wereldnaam zichtbaar is. */
    await blad.locator('.ds-cover__wereld').waitFor({ state: 'visible', timeout: 20000 });
    const duur = Date.now() - begin;
    assert.ok(duur < 8000, 'TravelOS hing ' + duur + ' ms op het laadscherm (de noodtimer staat op 12 s)');

    // 4) De kop noemt de wereld waar je bent. Het blad staat er nu sneller dan
    //    de oude laadlaag; de schil zet zijn label op de wisseling van het
    //    palet, dus de toets wacht op die toestand en niet op een vaste tik.
    const tab = page.locator('.ds-command-tab.actief span');
    await tab.waitFor({ state: 'visible' });
    assert.equal(await tab.innerText(), 'TravelOS', 'op mobiel benoemt de zichtbare tab de actieve wereld');
    // De compacte mobiele kop toont alleen RTG; op desktop staat de wereld
    // daarnaast. Toets ook dat werkelijk zichtbare label, niet een verborgen
    // legacylabel. De navigatielussen hieronder blijven volledig mobiel.
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.locator('body > .rtg-v4-header .rtg-v4-world').waitFor({ state: 'visible', timeout: 10000 });
    await page.waitForFunction(() => (document.querySelector('body > .rtg-v4-header .rtg-v4-world') || {}).textContent === 'TravelOS',
      null, { timeout: 10000 }).catch(() => {});
    assert.deepEqual(await label(), { wereld: 'travel', kop: 'TravelOS' });
    assert.equal(await page.locator('body').getAttribute('data-rtg-world'), 'living', 'projectie verandert de vaste route-identiteit niet');
    await page.setViewportSize({ width: 390, height: 844 });

    // 2) Terug binnen de wereld, en dan terug naar de lege tafel -- niet de app uit.
    await blad.locator('a[href="/apps/reisboek.html"]').first().click();
    await page.waitForFunction(() => /reisboek/.test(document.querySelector('.ds-command-pane.actief iframe')
      .contentWindow.location.pathname), null, { timeout: 20000 });
    await page.evaluate(() => history.back());
    await page.waitForFunction(() => /reizen/.test(document.querySelector('.ds-command-pane.actief iframe')
      .contentWindow.location.pathname), null, { timeout: 20000 });
    await page.evaluate(() => history.back());
    await page.waitForSelector('#rtgCommand .cmd-leeg', { timeout: 20000 });
    assert.equal(new URL(page.url()).pathname, '/apps/app.html', 'terug verliet de app');
    assert.equal(await page.locator('.ds-command-pane').count(), 0);

    // 3) Home in de balk onderin brengt je naar de lege keuze, in de schil.
    await page.locator('.cmd-leeg button[data-url="/apps/kantoor.html"]').click();
    await page.waitForSelector('.ds-command-pane.actief iframe', { timeout: 20000 });
    await page.waitForFunction(() => document.querySelector('.rtg-v4-world')?.textContent === 'WorkOS', null, { timeout: 10000 });
    assert.deepEqual(await label(), { wereld: 'work', kop: 'WorkOS' });
    /* 4c) Navigeren BINNEN een blad: het label volgt de echte plek van het
       frame, niet zijn src-attribuut (bladhaak.js werkt dat niet bij). */
    await page.evaluate(() => { document.querySelector('.ds-command-pane.actief iframe').contentWindow.location.href = '/apps/reizen.html'; });
    await page.waitForFunction(() => document.body.getAttribute('data-rtg-blad-wereld') === 'travel' &&
      document.querySelector('.rtg-v4-world')?.textContent === 'TravelOS', null, { timeout: 20000 });
    assert.equal(await page.evaluate(() => innerWidth), 390, 'het werkblad mag de mobiele viewport niet verbreden');
    await page.locator('.ds-edge-command').getByRole('button', { name: 'Home', exact: true }).click();
    await page.waitForSelector('#rtgCommand .cmd-leeg', { timeout: 20000 });
    assert.equal(new URL(page.url()).pathname, '/apps/app.html', 'Home ging de schil uit');
    await page.waitForFunction(() => document.querySelector('.rtg-v4-world')?.textContent === '', null, { timeout: 10000 });
    assert.deepEqual(await label(), { wereld: 'geen', kop: '' }, 'de lege tafel kiest geen wereld voor het lid');

    // 4b) De actuele Edge toont de HANDELINGEN van het actieve blad; de oude
    // "Dit scherm"-lijst bevatte wereldshortcuts. Bewijs nu de vier echte
    // TravelOS-capabilities en bedien er één tot in het oorspronkelijke blad.
    await page.locator('.cmd-leeg button[data-url="/apps/reizen.html"]').click();
    await page.waitForSelector('.ds-command-pane.actief iframe', { timeout: 20000 });
    await page.getByRole('button', { name: 'Open persoonlijk commandocentrum', exact: true }).click();
    await page.getByRole('button', { name: 'Acties op dit scherm', exact: true }).click();
    await page.locator('.rtg-adaptive-controls').waitFor({ state: 'visible', timeout: 20000 });
    const acties = page.locator('.rtg-adaptive-controls');
    await acties.locator('[data-cap="reizen.reizen"]').waitFor({ state: 'visible', timeout: 10000 });
    const caps = await acties.locator('[data-cap]').evaluateAll(knoppen => knoppen.map(k => k.dataset.cap).sort());
    assert.deepEqual(caps, ['reizen.rahul', 'reizen.reizen', 'reizen.taxi', 'reizen.vandaag'],
      'de Edge bedient de TravelOS-context, niet de vaste LivingOS-host');
    const hier = await acties.innerText();
    assert.doesNotMatch(hier, /Routes vergelijken/, 'de LivingOS-functies horen niet in TravelOS');
    await acties.locator('[data-cap="reizen.reizen"]').click();
    await blad.locator('[data-blad="reizen"]').waitFor({ state: 'visible', timeout: 10000 });
    assert.equal(new URL(page.url()).pathname, '/apps/app.html', 'een bladhandeling verliet de schil');

    /* 5) Een tabtitel is TEKST. Hij komt uit localStorage of uit document.title
       van het frame, en ging als innerHTML de schil in. */
    await page.evaluate(() => localStorage.setItem('rtg_cmd_bladen', JSON.stringify({
      bladen: [{ url: '/apps/reizen.html', titel: '<img src=x id=kwaad>' }], actief: 0 })));
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.ds-command-pane.actief iframe', { timeout: 20000 });
    assert.equal(await page.locator('#kwaad').count(), 0, 'een tabtitel werd als markup in de schil gezet');
    assert.equal(await page.locator('.ds-command-tab span').first().textContent(), '<img src=x id=kwaad>');

    assert.deepEqual(fouten, [], 'geen JS-fouten');
  } finally {
    await ctx.close();
    await browser.close();
    await stop(srv.child);
    try { fs.rmSync(dataDir, { recursive: true, force: true }); } catch (e) {}
  }
});
