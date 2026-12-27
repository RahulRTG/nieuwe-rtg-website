/* WAT WIE ACHTERBLIJFT ZIET ALS HET GEKOPPELDE TEAMPOSTVAK VERVALT, in een echte browser
   (public/apps/leverancier-marketing-deel3.js en -deel4.js).

   De grens zelf staat in test/marketing-teampost-vertrek.test.js, langs de routes. Hier
   gaat het om het scherm: zonder uitleg ziet een beheerder alleen dat er geen teampost
   meer binnenkomt, en een verborgen voorstel met een knop Goedkeuren eronder zou iets
   beloven wat de server weigert.
   Draai los: node --test test/marketing-teampost-scherm.e2e.js */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { wereld } = require('./lib/teampost');
const { laadPlaywright, browserOpties, geenBrowser, letOpFouten, wachtOpTekst } = require('./helper');
const pw = laadPlaywright();

test('het scherm zegt dat de koppeling is vervallen en waarom, noemt niemand, en laat een verborgen voorstel alleen afwijzen', { skip: geenBrowser(pw), timeout: 180000 }, async () => {
  const w = await wereld(); let browser;
  try {
    const tess = await w.beheerder('Tess Teambaas'), team = await tess.team('Tess Advies');
    assert.equal((await w.koppel(team, tess.werk)).status, 200);
    await w.schrijf(team, 'Vraag GEHEIM-A', 'Doet u ook GEHEIM-A?');
    assert.equal(await w.vraag(), 1);
    const [v] = await w.uitTeam(team);

    browser = await pw.chromium.launch(browserOpties(pw));
    const context = await browser.newContext({ viewport: { width: 390, height: 900 }, serviceWorkers: 'block', reducedMotion: 'reduce' });
    await context.addInitScript((token) => { localStorage.setItem('rtg_sup_token', token); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, w.manager);
    const page = await context.newPage(), fouten = letOpFouten(page, []);
    const kaart = page.locator('[data-voorstel="' + v.id + '"]'), stand = page.locator('#supTeamStand');
    const knoppen = () => kaart.getByRole('button').allTextContents();
    await page.goto(w.base + '/apps/leverancier-marketing.html', { waitUntil: 'domcontentloaded' });
    await kaart.waitFor({ timeout: 20000 });
    assert.match(await kaart.textContent(), /GEHEIM-A/);
    assert.deepEqual(await knoppen(), ['Goedkeuren', 'Aanpassing bewaren', 'Afwijzen']);
    await wachtOpTekst(page, /niet met een ledenaccount/, { in: '#supTeamStand' });
    assert.doesNotMatch(await stand.textContent(), /vervallen/);

    await w.vertrekt(tess);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await wachtOpTekst(page, /vervallen/, { in: '#supTeamStand' });
    assert.match(await stand.textContent(), /vervallen: de eigenaar van het team is geen beheerder meer van uw zaak\. Support leest die post niet meer/);
    assert.equal(await page.locator('#supTeam').inputValue(), '', 'en er staat geen team meer gekozen');
    await kaart.waitFor();
    assert.match(await kaart.textContent(), /teampostvak dat niet meer aan uw zaak is gekoppeld/);
    assert.deepEqual(await knoppen(), ['Afwijzen']);
    assert.doesNotMatch(await page.locator('body').innerText(), /GEHEIM|Tess/);

    /* Zo haalt wie achterblijft de oude koppeling weg. */
    await page.locator('#supTeamZet').click();
    await wachtOpTekst(page, /^Ontkoppeld\.$/, { in: '#supTeamStand' });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await wachtOpTekst(page, /niet met een ledenaccount/, { in: '#supTeamStand' });
    assert.doesNotMatch(await stand.textContent(), /vervallen/);
    assert.deepEqual(fouten, []);
  } finally { if (browser) await browser.close(); await w.sluit(); }
});
