/* RTG Thuis en het geld, de randen op het scherm, 390 breed: de zaak ziet in het
   leveranciersscherm wat vaststaat en waarom, de host dient een klacht in, een lid dat zijn
   account wist leest eerst wat er vaststaat, en de Ledenbalie ziet wat er overbleef. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path');
const h = require('./helper'), pw = h.laadPlaywright();
/* Wacht tot fn() een waarde geeft die klopt. h.wachtOpWaarde wacht op waar, dus de waarde gaat
   in een lijst: een saldo van nul of een lege lijst is ook een antwoord. */
const tot = async (fn, klopt, opties) => (await h.wachtOpWaarde(async () => { const x = await fn(); return klopt(x) ? [x] : null; }, opties))[0];
const lusFixture = require('./lib/lus-fixture');
const { datumIn, plusDagen } = require('../server/kern/tijdzone');
const { maakVrijgave } = require('../server/kern/vrijgave');
const { maakStand } = require('../server/kern/vrijgave/stand');

test('leveranciersscherm, klacht van de host, wissen met geld en de taak bij de balie', { skip: h.geenBrowser(pw) }, async () => {
  const f = await lusFixture('thuisrest-e2e'), dag = n => plusDagen(datumIn(), n);
  let browser;
  try {
    const gast = await f.lid('Gast Rest'), host = await f.lid('Host Rest');
    h.maakBetaaldRtgTestaccount(f.map, gast.email); h.maakBetaaldRtgTestaccount(f.map, host.email);
    const m = (await f.ok('/api/supplier/roster', { code: 'HOSHI' })).staff.find(x => x.role === 'manager');
    const zaak = (await f.ok('/api/supplier/login', { code: 'HOSHI', staffId: m.id, pin: '1234' })).token;
    const HUIS = { plaats: 'Haarlem', type: 'appartement', prijs: 90, maxGasten: 2, instant: true, annulering: 'gemiddeld' };
    const zh = (await f.ok('/api/supplier/thuis/huis', { huis: { ...HUIS, titel: 'Een zaakhuis met een behoorlijk lange naam' } }, zaak)).huis.id;
    const lh = (await f.ok('/api/thuis/huis', { huis: { ...HUIS, titel: 'Tuinhuis' } }, host.token)).huis.id;
    const boek = async (id, van, tot, betaal = true) => { const b = (await f.ok('/api/thuis/boek', { id, van: dag(van), tot: dag(tot), gasten: 1 }, gast.token)).boeking;
      if (betaal) await f.ok('/api/thuis/betaal', { ref: b.ref, totaal: b.prijsopbouw.totaal }, gast.token); return b; };
    const met = await boek(zh, 0, 2), vast = await boek(zh, 3, 5), open = await boek(zh, 6, 8, false), mijn = await boek(lh, 0, 1);
    await f.ok('/api/service/klacht', { soort: 'verblijf', ref: met.ref, tekst: 'De verwarming deed het niet.' }, gast.token);

    browser = await h.startBrowser(pw);
    const scherm = async (pad, sleutel, token) => {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', reducedMotion: 'reduce' });
      await ctx.addInitScript(([k, t]) => { localStorage.setItem(k, t); localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, [sleutel, token]);
      const page = await ctx.newPage(), fouten = h.letOpFouten(page, []);
      await page.goto(f.base + pad, { waitUntil: 'domcontentloaded' });
      return { page, fouten, ctx };
    };
    const smal = async p => assert.ok(await p.evaluate(() => document.documentElement.scrollWidth) <= 391, 'past op 390');
    // de tekst staat helemaal binnen beeld, en wordt niet afgekapt
    const past = async plek => { const m = await plek.evaluate(e => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, af: e.scrollWidth - e.clientWidth }; }); assert.ok(m.l >= 0 && m.r <= 390 && m.af <= 1, JSON.stringify(m)); };
    const leverancier = async () => {
      const s = await scherm('/apps/leverancier.html#boekhouding', 'rtg_sup_token', zaak);
      await s.page.waitForSelector('#app.active', { timeout: 30000 });
      await s.page.locator('[data-ksec="thuis"]').click({ timeout: 30000 });
      await s.page.getByRole('heading', { name: 'Het host-dashboard' }).waitFor();
      return s;
    };

    const l = await leverancier(), bord = l.page.locator('.tkc', { has: l.page.getByRole('heading', { name: 'Het host-dashboard' }) });
    const zin = bord.getByText('Uw gast betaalt vooraf via RTG Pay.', { exact: false }); await zin.waitFor();
    assert.match(await zin.innerText(), /^Staat vast bij RTG: .*360/); await zin.scrollIntoViewIfNeeded(); await past(zin);
    const regel = t => l.page.locator('.st-row .sub', { hasText: t });
    for (const t of ['staat vast tot RTG over een klacht beslist', 'staat vast tot ' + dag(6), 'wacht op betaling']) { await regel(t).first().scrollIntoViewIfNeeded(); await past(regel(t).first()); }
    await smal(l.page); assert.deepEqual(l.fouten, []); await l.ctx.close();

    // de host dient een klacht in vanaf zijn eigen bord
    const o = await scherm('/apps/thuis.html', 'rtg_member_token', host.token); await h.wachtOpNetstilte(o.page);
    await o.page.locator('#tabHost').click();
    const rij = o.page.locator('#hBord .boeking', { hasText: 'Tuinhuis' }); await rij.getByRole('link', { name: 'Klacht indienen' }).waitFor(); await smal(o.page);
    await rij.getByRole('link', { name: 'Klacht indienen' }).click();
    const vorm = o.page.locator('[data-klachtvorm]'); await vorm.locator('textarea').fill('De bank is kapot achtergelaten.');
    await vorm.getByRole('button', { name: 'Klacht versturen' }).click();
    await o.page.locator('[data-klacht]').getByText('De bank is kapot achtergelaten.').waitFor(); await smal(o.page); assert.deepEqual(o.fouten, []); await o.ctx.close();

    // de host wist zijn account: eerst lezen, "nee" laat alles staan, daarna mag het
    const a = await scherm('/apps/app.html', 'rtg_member_token', host.token), vragen = []; let ja = false;
    a.page.on('dialog', d => { vragen.push(d.message()); return /Toch nu alles wissen/.test(d.message()) && !ja ? d.dismiss() : d.accept(); });
    await h.wachtOpNetstilte(a.page); await a.page.waitForSelector('#privDelete', { state: 'attached' });
    await a.page.evaluate(() => document.getElementById('privDelete').click());
    await tot(async () => vragen.length, x => x === 2, { wat: 'de tweede vraag' });
    assert.match(vragen[1], /90,00 voor het verblijf bij u in Haarlem.*staat nog vast/); await f.ok('/api/state', {}, host.token);
    ja = true; await a.page.evaluate(() => document.getElementById('privDelete').click());
    await tot(async () => (await fetch(f.base + '/api/state', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + host.token }, body: '{}' })).status, x => x === 401, { wat: 'het account is weg' });
    await a.ctx.close();

    // de gast wist zijn account ook; de balie beslist over de klacht en ziet wat er blijft staan
    await f.ok('/api/privacy/delete', { geldGezien: true }, gast.token);
    const k = await scherm('/apps/kantoren.html?kamer=balie', 'rtg_office_token', f.een), klacht = k.page.locator('#balKlachtRij [data-klachtrij]', { hasText: 'staat vast tot uw besluit' });
    await k.page.locator('#balKlachtRij').getByText('Klacht van de verhuurder. Het geld van dit verblijf loopt gewoon door', { exact: false }).waitFor();
    await klacht.getByLabel('Uitleg voor het lid').fill('De verwarming was stuk.'); await klacht.getByLabel('Terug naar de gast in euro').fill('60');
    await klacht.getByRole('button', { name: 'Betaal terug en sluit' }).click();
    const taak = k.page.locator('[data-geldtaak="' + met.ref + '"]'); await taak.getByText('De gast heeft geen account meer', { exact: false }).waitFor();
    assert.match(await taak.innerText(), /60,00/); await taak.scrollIntoViewIfNeeded(); await past(taak); await smal(k.page); assert.deepEqual(k.fouten, []); await k.ctx.close();

    // de poort dicht: het leveranciersscherm zegt het eerlijk
    assert.ok(maakVrijgave({ stand: maakStand({ bestand: path.join(f.map, 'vrijgave-stand.json') }) }).zet('geld.verblijf_vasthouden', 'disabled', { wie: 'user-1', reden: 'proef van de verblijfpoort', stapOmhoog: true }).ok);
    const d = await leverancier(), dicht = d.page.getByText('Betalen via RTG kan nog niet. Spreek de betaling zelf af met uw gast.', { exact: false }).first();
    await dicht.waitFor(); await dicht.scrollIntoViewIfNeeded(); await past(dicht); await smal(d.page); assert.deepEqual(d.fouten, []);
    void [vast, open, mijn];
  } finally { if (browser) await browser.close(); await f.klaar(); }
});
