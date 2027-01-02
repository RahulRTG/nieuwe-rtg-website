'use strict';
const assert = require('node:assert/strict');
const { metScherm, toets } = require('../voltooischerm');
const docs = [['voorwaarden', 'Algemene voorwaarden'], ['privacy', 'Privacybeleid'], ['partnervoorwaarden', 'Partnervoorwaarden']];
// De publicatie bevat live prijsvelden. Lees de volledige tekst pas wanneer
// alle aanwezige velden dezelfde echte API-projectie tonen als de pagina.
async function wachtPublicatie(p, naam, basis) {
  if (!['voorwaarden', 'partnervoorwaarden'].includes(naam)) return;
  const antwoord = await p.request.get(basis + '/api/pasprijzen');
  assert.equal(antwoord.ok(), true, 'prijsbron is bereikbaar');
  const { passen } = await antwoord.json();
  const euro = c => '€ ' + (c / 100).toLocaleString('nl-NL', {
    minimumFractionDigits: c % 100 ? 2 : 0, maximumFractionDigits: 2 });
  const velden = [];
  for (const [attribuut, veld] of [['data-pasprijs', 'maandCenten'], ['data-pasrtf', 'rtfCenten'],
    ['data-pasvanaf', 'vanafCenten'], ['data-pasrtfvanaf', 'rtfVanafCenten']]) {
    for (const [pas, prijs] of Object.entries(passen)) {
      if (Number.isFinite(prijs[veld])) velden.push({ selector: '[' + attribuut + '="' + pas + '"]', tekst: euro(prijs[veld]) });
    }
  }
  if (naam === 'partnervoorwaarden') {
    const antwoordTarief = await p.request.get(basis + '/api/betaaldiensttarief');
    assert.equal(antwoordTarief.ok(), true, 'tariefbron is bereikbaar');
    const { betaaldienst } = await antwoordTarief.json();
    velden.push({ selector: '[data-tarief="vast"]', tekst: '€ ' + (betaaldienst.vastCenten / 100).toLocaleString('nl-NL', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) },
      { selector: '[data-tarief="pct"]', tekst: String(betaaldienst.pct) });
  }
  const verplicht = naam === 'voorwaarden' ? ['[data-pasprijs="rtg"]']
    : ['[data-tarief="vast"]', '[data-tarief="pct"]', '[data-pasprijs="business-lite"]'];
  for (const selector of verplicht) assert.ok(await p.locator(selector).count() > 0, selector + ' moet aanwezig blijven');
  await p.waitForFunction(verwacht => verwacht.every(v =>
    [...document.querySelectorAll(v.selector)].every(e => e.textContent === v.tekst)), velden);
}
const sc = {
  functie: 'link:juridisch', ingang: '/apps/juridisch.html', kanaal: 'browser',
  belofte: 'de bezoeker leest alle drie gepubliceerde documenten en keert terug; dezelfde publicatie blijft na herladen en serverherstel leesbaar',
  grens: 'publicatiecontinuïteit, geen opslag van persoonsgegevens, juridische inhoudsbeoordeling, offlinegarantie of menselijke Experience-beoordeling',
  async loop(w, stap) {
    await metScherm(w, sc, async ({ p, observeer, verslag }) => {
      const publicaties = new Map();
      await p.goto(w.basis + sc.ingang);
      await observeer('#hoofd .intro h1');
      assert.equal(await p.locator('#hoofd .intro h1').innerText(), 'Juridisch');
      for (const [naam, titel] of docs) {
        await toets(stap, 'voltooibaar', 'document via toetsenbord openen: ' + naam, async () => {
          await p.locator('.docs a[href="/apps/juridisch/' + naam + '.html"]').focus();
          await p.keyboard.press('Enter');
          await p.waitForURL('**/apps/juridisch/' + naam + '.html');
          await observeer('main > .wrap > h1');
          assert.equal(await p.locator('main > .wrap > h1').innerText(), titel);
          await wachtPublicatie(p, naam, w.basis);
          const inhoud = await p.locator('main > .wrap').innerText();
          assert.ok(inhoud.length > 500, 'geen lege publicatie');
          publicaties.set(naam, inhoud);
          return { titel, tekens: inhoud.length };
        });
        await toets(stap, 'persistent', 'publicatie na herladen: ' + naam, async () => {
          await p.reload();
          await wachtPublicatie(p, naam, w.basis);
          assert.equal(await p.locator('main > .wrap').innerText(), publicaties.get(naam));
        });
        await p.goBack();
        await p.waitForURL('**/apps/juridisch.html');
        await toets(stap, 'menselijk', 'terugkeer biedt leesbare documentkeuze: ' + naam, async () => {
          await observeer('#hoofd .intro h1');
          assert.equal(await p.locator('.docs a').count(), 3);
          assert.deepEqual(verslag.fouten, []);
          assert.deepEqual(verslag.documentfouten, []);
        });
      }
      /* Lezen mag iedereen; de tekst wijzigen mag niemand van buiten. */
      await toets(stap, 'bevoegd', 'een bezoeker kan een gepubliceerd document niet overschrijven of wissen', async () => {
        const standen = [];
        for (const [naam] of docs) for (const method of ['PUT', 'POST', 'DELETE']) {
          const pad = w.basis + '/apps/juridisch/' + naam + '.html';
          const r = await p.request.fetch(pad, { method, data: '<h1>vervalst</h1>', headers: { 'content-type': 'text/html' } });
          assert.ok(r.status() >= 400 && r.status() < 500, method + ' ' + naam + ' gaf ' + r.status());
          standen.push(r.status());
          assert.equal((await (await p.request.get(pad)).text()).includes('vervalst'), false, naam + ' is overschreven');
        }
        return { geweigerd: standen.length };
      });
      for (const herstel of ['herstart', 'crash']) {
        await w[herstel]();
        await p.goto(w.basis + sc.ingang);
        for (const [naam, titel] of docs) {
          await toets(stap, herstel === 'herstart' ? 'persistent' : 'herstelbaar', herstel + ': volledige publicatie ' + naam, async () => {
            await p.locator('.docs a[href="/apps/juridisch/' + naam + '.html"]').click();
            await observeer('main > .wrap > h1');
            assert.equal(await p.locator('main > .wrap > h1').innerText(), titel);
            await wachtPublicatie(p, naam, w.basis);
            assert.equal(await p.locator('main > .wrap').innerText(), publicaties.get(naam));
            await p.goBack();
          });
        }
      }
      assert.deepEqual(verslag.fouten, []);
      assert.deepEqual(verslag.documentfouten, []);
    });
  }
};
module.exports = sc;
module.exports.wachtPublicatie = wachtPublicatie;
