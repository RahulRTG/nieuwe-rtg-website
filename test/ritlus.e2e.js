/* De rit op de schermen, 390 breed: het lid annuleert en betaalt, de vervoerder zegt af,
   geeft geld terug en factureert een bedrijf. Elke knop wordt echt ingedrukt. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const h = require('./helper'), pw = h.laadPlaywright();
const lusFixture = require('./lib/lus-fixture');
const euroTekst = c => '\u20AC\u00A0' + (c / 100).toFixed(2).replace('.', ',');
const PAPIEREN = { kenteken: '2099-01-01', verzekering: '2099-01-01', apk: '2099-01-01', taxivergunning: '2099-01-01', boordcomputer: '2099-01-01' };

test('annuleren, betalen, terugbetalen, afzeggen en factureren gaan via de knoppen', { skip: h.geenBrowser(pw) }, async () => {
  const f = await lusFixture('rit-e2e');
  let browser;
  try {
    const lid = await f.lid('Rit Scherm');
    const st = await f.ok('/api/onboarding/status', {}, lid.token);
    await f.ok('/api/onboarding/teken', { naam: 'Rit Scherm', akkoord: true, contractVersion: st.contract.versie }, lid.token);
    h.maakBetaaldRtgTestaccount(f.map, lid.email);
    await h.keurLidGoed(f.base, lid.token, lid.codenaam, '1990-01-01');
    await f.ok('/api/pay/oplaad', { centen: 50000, idem: 'rit-e2e' }, lid.token);
    const taxi = await f.manager('MKKX'), baas = await f.manager('HOSHI');
    await f.ok('/api/supplier/mob/voertuig', { categorie: 'taxi', naam: 'Wagen 1', loc: { lat: 38.909, lng: 1.433 }, papieren: PAPIEREN }, taxi);
    // het lid werkt bij HOSHI en mag op rekening van die zaak rijden
    const inv = (await f.ok('/api/supplier/staff/invite', { name: 'Rit Scherm', role: 'staff', func: 'Sales' }, baas)).invite;
    const zaak = (await f.ok('/api/supplier/state', {}, baas)).state.supplier;
    await f.ok('/api/supplier/staff/join', { bedrijf: zaak.name, kassacode: inv.kassacode, login: lid.email, password: 'geheim123', pin: '4321' });
    await f.ok('/api/supplier/mob/beleid', { zet: true, goedkeuringVanaf: 0 }, baas);
    const vraag = async extra => (await f.ok('/api/mob/vraag', { ritsoort: 'direct', categorie: 'taxi', van: { lat: 38.908, lng: 1.432, label: 'Marina Botafoch' },
      naar: { zaak: 'KIKUNOI' }, stad: 'Ibiza', vervoerder: 'MKKX', ...extra }, lid.token)).opdracht;
    const rijd = async ref => {
      await f.ok('/api/supplier/mob/toewijzen', { ref }, taxi);
      for (const status of ['onderweg', 'aangekomen', 'ingestapt', 'rijdt', 'voltooid']) await f.ok('/api/staff/mob/status', { ref, status }, taxi);
    };
    const weg = await vraag(), rit = await vraag(), af = await vraag();
    const zakelijk = await vraag({ namensOrganisatie: zaak.code, betaler: 'organisatie' });
    await rijd(rit.ref); await rijd(zakelijk.ref);

    browser = await h.startBrowser(pw);
    const open = async (pad, sleutel, token) => {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
      await ctx.addInitScript(([k, t]) => { localStorage.setItem(k, t);
        localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, [sleutel, token]);
      const page = await ctx.newPage(), fouten = h.letOpFouten(page, []);
      await page.goto(f.base + pad, { waitUntil: 'domcontentloaded' });
      return { page, fouten };
    };
    const klaar = async s => { assert.ok(await s.page.evaluate(() => document.documentElement.scrollWidth) <= 391, 'past op 390'); assert.deepEqual(s.fouten, []); };

    const l = await open('/apps/rit.html?rit=' + weg.ref + '&view=chauffeur', 'rtg_member_token', lid.token);
    await l.page.locator('[data-annuleer]').click();
    await l.page.locator('[data-annuleer-ja]').click();
    await l.page.getByRole('heading', { name: 'Deze rit gaat niet door.' }).waitFor();
    await l.page.locator('[data-opnieuw-vragen]').click();
    await l.page.locator('#transferForm').waitFor();

    const melding = (await f.ok('/api/notifications', {}, lid.token)).notifications.find(n => String(n.link).includes(rit.ref));
    await l.page.goto(f.base + melding.link, { waitUntil: 'domcontentloaded' });
    await l.page.getByRole('button', { name: 'Betaal ' + euroTekst(rit.prijs) + ' met RTG Pay' }).click();
    await l.page.getByText('Betaald met RTG Pay.').waitFor();
    await klaar(l);

    const d = await open('/apps/dispatch.html', 'rtg_pda_token', taxi), p = d.page;
    await p.locator('#lijstOpen').getByRole('button', { name: 'Zeg deze rit af' }).first().click();
    await p.locator('#lijstOpen [data-bezig] input').fill('Wagen stuk');
    await p.locator('#lijstOpen [data-bezig]').getByRole('button', { name: 'Zeg deze rit af' }).click();
    await p.locator('#lijstOpen [data-ref="' + af.ref + '"]').waitFor({ state: 'detached' });
    await p.locator('#lijstGeld').getByRole('button', { name: 'Geef het geld terug' }).click();
    await p.locator('#lijstGeld [data-bezig] input').fill('Te laat gekomen');
    await p.locator('#lijstGeld [data-bezig]').getByRole('button', { name: 'Geef het geld terug' }).click();
    await p.locator('[data-geld="' + rit.ref + '"]').waitFor({ state: 'detached' });
    await p.locator('[data-rekening="' + zaak.code + '"]').getByRole('button', { name: 'Maak factuur' }).click();
    await p.getByText('Geen ritten die u nog moet factureren.').waitFor();
    await klaar(d);

    await l.page.goto(f.base + '/apps/rit.html?rit=' + rit.ref + '&view=chauffeur', { waitUntil: 'domcontentloaded' });
    await l.page.getByText('is terugbetaald op uw RTG-saldo').waitFor();
    const z = await open('/apps/zakelijk.html', 'rtg_pda_token', baas);
    await z.page.locator('[data-tab="overzicht"]').click();
    await z.page.locator('#oRitten').getByText(/factuur .* \(open\)/).waitFor();
    await klaar(z);
  } finally { if (browser) await browser.close(); await f.klaar(); }
});
