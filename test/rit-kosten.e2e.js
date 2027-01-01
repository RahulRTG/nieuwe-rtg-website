/* De kosten van een rit op de schermen, 390 breed: de vervoerder stelt ze in, het lid ziet
   ze voor hij boekt, annuleert te laat en betaalt, en de vervoerder geeft het terug.
   In de ledenapp ziet het lid ze bij de ritaanvraag. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const h = require('./helper'), pw = h.laadPlaywright();
const lusFixture = require('./lib/lus-fixture');
const PAPIEREN = { kenteken: '2099-01-01', verzekering: '2099-01-01', apk: '2099-01-01', taxivergunning: '2099-01-01', boordcomputer: '2099-01-01' };
const euro = t => new RegExp('€\\s' + t);

test('instellen, zien, te laat annuleren, betalen, niet gekomen en terug: via de knoppen', { skip: h.geenBrowser(pw) }, async () => {
  const f = await lusFixture('ritkosten-e2e');
  let browser;
  try {
    const lid = await f.lid('Rit Scherm');
    const st = await f.ok('/api/onboarding/status', {}, lid.token);
    await f.ok('/api/onboarding/teken', { naam: 'Rit Scherm', akkoord: true, contractVersion: st.contract.versie }, lid.token);
    h.maakBetaaldRtgTestaccount(f.map, lid.email);
    await h.keurLidGoed(f.base, lid.token, lid.codenaam, '1990-01-01');
    await f.ok('/api/pay/oplaad', { centen: 50000, idem: 'ritkosten-e2e' }, lid.token);
    const taxi = await f.manager('MKKX');
    for (const n of [1, 2, 3]) await f.ok('/api/supplier/mob/voertuig', { categorie: 'taxi', naam: 'Wagen ' + n, loc: { lat: 38.909, lng: 1.433 }, papieren: PAPIEREN }, taxi);
    browser = await h.startBrowser(pw);
    const open = async (pad, sleutel, token) => {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
      await ctx.addInitScript(([k, t]) => { if (!location.host) return; localStorage.setItem(k, t);
        localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, [sleutel, token]);
      const page = await ctx.newPage(), fouten = h.letOpFouten(page, []), vragen = [];
      page.on('dialog', d => { vragen.push(d.message()); d.accept(); });
      await page.goto(f.base + pad, { waitUntil: 'domcontentloaded' });
      return { page, fouten, vragen };
    };
    const klaar = async s => { assert.ok(await s.page.evaluate(() => document.documentElement.scrollWidth) <= 391, 'past op 390'); assert.deepEqual(s.fouten, []); };

    // de vervoerder stelt het in
    const d = await open('/apps/dispatch.html', 'rtg_pda_token', taxi);
    await d.page.getByText('U rekent nu niets voor te laat annuleren').waitFor();
    await d.page.locator('#kostenAnnuleer').fill('5'); await d.page.locator('#kostenNoshow').fill('8'); await d.page.locator('#kostenTermijn').fill('60');
    await d.page.locator('#kostenBewaar').click();
    await d.page.locator('#kostenLeest').getByText(/Zo leest de reiziger het:.*5,00.*8,00/).waitFor();
    await klaar(d);

    // het lid ziet het voor hij boekt, in RTG Vervoer
    const l = await open('/apps/rit.html?view=aanvragen', 'rtg_member_token', lid.token);
    const vraagRit = async () => {
      for (const v of ['van', 'naar']) {
        await l.page.locator('#' + v + 'Veld').fill('Ibiza');
        await l.page.locator('#' + v + 'Lijst [data-plek]').nth(v === 'van' ? 0 : 1).click();
      }
      const morgen = new Date(Date.now() + 864e5).toISOString().slice(0, 10);
      await l.page.locator('#ritDatum').fill(morgen); await l.page.locator('#ritTijd').fill('12:00');
      await l.page.locator('#transferForm [type=submit]').click();
    };
    await vraagRit();
    await h.wachtOpWaarde(async () => l.vragen.length, n => n === 1, { wat: 'de voorwaarden voor het boeken' });
    assert.match(l.vragen[0], /Deze rit kost .*hooguit €\s5,00.*Wilt u de rit zo aanvragen/s);
    await l.page.locator('[data-ritgeld]').getByText(euro('5,00')).waitFor();
    await klaar(l);

    // te laat: het bedrag in de vraag, en daarna betaald
    const lijf = { ritsoort: 'direct', categorie: 'taxi', van: { lat: 38.908, lng: 1.432, label: 'Marina Botafoch' }, naar: { zaak: 'KIKUNOI' }, stad: 'Ibiza', vervoerder: 'MKKX',
      ritkosten: { annuleerCenten: 500, noshowCenten: 800, termijnMin: 60 } };
    const laat = (await f.ok('/api/mob/vraag', lijf, lid.token)).opdracht, weg = (await f.ok('/api/mob/vraag', lijf, lid.token)).opdracht, nog = (await f.ok('/api/mob/vraag', lijf, lid.token)).opdracht;
    for (const o of [laat, weg, nog]) await f.ok('/api/supplier/mob/toewijzen', { ref: o.ref }, taxi);
    for (const o of [weg, nog]) for (const status of ['onderweg', 'aangekomen']) await f.ok('/api/staff/mob/status', { ref: o.ref, status }, taxi);
    for (const s of [d, l]) await s.page.goto('about:blank');   // geen open scherm als de server even weg is
    await f.herstart({ RTG_KLOK: '+8m' });
    await l.page.goto(f.base + '/apps/rit.html?rit=' + laat.ref + '&view=chauffeur', { waitUntil: 'domcontentloaded' });
    await l.page.locator('[data-annuleer]').click();
    await l.page.locator('[data-zeker-tekst]').getByText(/Annuleren kost nu €\s5,00/).waitFor();
    await l.page.locator('[data-annuleer-ja]').click();
    await l.page.locator('[data-ritgeld]').getByText(/U betaalde €\s5,00 voor te laat annuleren/).waitFor();

    // niet gekomen: de vervoerder meldt het, het lid betaalt, de vervoerder geeft het terug
    await d.page.goto(f.base + '/apps/dispatch.html', { waitUntil: 'domcontentloaded' });
    await d.page.locator('[data-noshow="' + weg.ref + '"]').click();
    await d.page.locator('[data-kosten="' + weg.ref + '"]').getByText(/moet nog betalen/).waitFor();
    await l.page.goto(f.base + '/apps/rit.html?rit=' + weg.ref + '&view=chauffeur', { waitUntil: 'domcontentloaded' });
    assert.match(await l.page.locator('[data-kosten-klacht]').getAttribute('href'), /klachtover=rit%3A/);
    await l.page.locator('[data-betaal-kosten]').click();
    await l.page.locator('[data-ritgeld]').getByText(/U betaalde €\s8,00/).waitFor();
    await d.page.goto(f.base + '/apps/dispatch.html', { waitUntil: 'domcontentloaded' });
    const rij = d.page.locator('[data-kosten="' + weg.ref + '"] + li');
    await rij.getByRole('button', { name: 'Geef dit bedrag terug' }).click();
    await d.page.locator('#lijstKosten [data-bezig] input').fill('U stond er wel');
    await d.page.locator('#lijstKosten [data-bezig]').getByRole('button', { name: 'Geef dit bedrag terug' }).click();
    await d.page.locator('[data-kosten="' + weg.ref + '"]').getByText(/terugbetaald/).waitFor();

    // een bedrag staat open: wie een nieuwe rit vraagt, betaalt dat eerst en gaat meteen verder
    await f.ok('/api/staff/mob/status', { ref: nog.ref, status: 'no-show' }, taxi);
    await l.page.goto(f.base + '/apps/rit.html?view=aanvragen', { waitUntil: 'domcontentloaded' });
    l.vragen.length = 0;
    await vraagRit();
    await h.wachtOpWaarde(async () => l.vragen.length, n => n === 2, { wat: 'eerst betalen, dan de voorwaarden' });
    assert.match(l.vragen[0], /nog €\s8,00 open voor niet komen opdagen.*Wilt u nu €\s8,00 betalen met RTG Pay/s);
    await l.page.locator('[data-ritgeld]').getByText(euro('5,00')).waitFor();
    assert.equal((await f.ok('/api/mob/mijn', {}, lid.token)).ritten.find(r => r.ref === nog.ref).ritkosten.stand, 'betaald');
    await klaar(d); await klaar(l);
  } finally { if (browser) await browser.close(); await f.klaar(); }
});
