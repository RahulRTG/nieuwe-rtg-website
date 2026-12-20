'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), crypto = require('node:crypto');
const fixture = require('./lib/ondernemen'), verkoper = require('./lib/ondernemen-verkoper');
let f, v, id, body, geboekt;
test.before(async () => {
  f = await fixture({ DEMO_SUPPLIER: 'KIKUNOI' }); v = await verkoper(f); id = await f.maakWerk();
  body = { ...f.eigenaar.context, projectId: id, betaaltermijn: 14,
    regels: [{ omschrijving: 'Workshop', aantal: 1, stukMinor: 12000, btw: 21 }] };
});
test.after(async () => { if (f) await f.sluit(); });
const roep = (pad, b = body) => f.api('/api/bedrijf/ondernemen/factuur/' + pad, b);
test('het voorbeeld is alleen lezen, met expliciete belastingkeuze en geaccepteerd bedrag', async () => {
  const voorbeeld = await roep('voorbeeld'); assert.equal(voorbeeld.status, 200, JSON.stringify(voorbeeld.body));
  assert.equal(voorbeeld.body.totaal, 120); assert.ok(voorbeeld.body.btwBedrag > 0);
  assert.equal((await f.beeld()).body.opdrachten[0].factuurRef, null);
  assert.equal((await roep('voorbeeld', { ...body, regels: [{ ...body.regels[0], btw: null }] })).status, 400);
  assert.equal((await roep('voorbeeld', { ...body, regels: [{ ...body.regels[0], stukMinor: 10000 }] })).status, 409);
  assert.equal((await roep('boek', { ...body, idem: crypto.randomUUID(), akkoord: true, bronVersie: 'oud' })).status, 409);
  body = { ...body, bronVersie: voorbeeld.body.bronVersie, idem: crypto.randomUUID(), akkoord: true };
});
test('twee gelijktijdige boekingen maken één canonieke open factuur en één opdrachtverwijzing', async () => {
  const r = await Promise.all([roep('boek'), roep('boek')]);
  r.forEach(x => assert.equal(x.status, 200, JSON.stringify(x.body)));
  geboekt = r[0].body.factuur; assert.equal(r[1].body.factuur.id, geboekt.id);
  const beeld = await f.api('/api/bedrijf/ondernemen/factuur/beeld', body); assert.equal(beeld.body.betaaldGenoteerd, false);
  assert.ok(beeld.body.vervaldatum); assert.equal(beeld.body.factuur.id, geboekt.id);
  const canoniek = await f.api('/api/supplier/facturen/mijn', {}, v.supplier);
  assert.equal(canoniek.body.verkocht.filter(x => x.ref === geboekt.ref).length, 1);
  assert.equal((await roep('boek', { ...body, betaaltermijn: 30 })).status, 409);
  assert.equal((await roep('boek', { ...body, idem: crypto.randomUUID() })).status, 409);
});
test('PDF is werkruimtegebonden en een harde herstart behoudt de factuur en herhaling', async () => {
  const r = await fetch(f.base + '/api/bedrijf/ondernemen/factuur/pdf', { method: 'POST',
    headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  assert.equal(r.status, 200); assert.equal((await r.text()).slice(0, 5), '%PDF-');
  const andere = await f.lid('Andere bevoegde persoon', ['directie']);
  assert.equal((await roep('beeld', { ...body, ...andere.context })).status, 403);
  await f.herstart(); assert.equal((await roep('boek')).body.factuur.id, geboekt.id);
});
let kasBody;
test('factuur staat in de canonieke debiteuren en kas; bevestigd saldo heeft duurzame herhaling', async () => {
  const lees = () => f.api('/api/bedrijf/ondernemen/financien', f.eigenaar.context);
  const r = await lees(); assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.debiteuren.alle.filter(x => x.id === geboekt.id).length, 1);
  assert.equal(r.body.kas.stand, null); assert.equal(r.body.kas.weken.length, 13);
  assert.equal(r.body.kas.weken[1].inkomend, 120);
  kasBody = { ...f.eigenaar.context, bedragMinor: 125055, akkoord: true, idem: crypto.randomUUID() };
  const schrijf = b => f.api('/api/bedrijf/ondernemen/kassaldo', b);
  const dubbel = await Promise.all([schrijf(kasBody), schrijf(kasBody)]);
  dubbel.forEach(x => assert.equal(x.status, 200, JSON.stringify(x.body)));
  assert.deepEqual(dubbel[0].body, dubbel[1].body);
  assert.equal((await lees()).body.kas.stand.start, 1250.55);
  assert.equal((await schrijf({ ...kasBody, bedragMinor: 5 })).status, 409);
  assert.equal((await schrijf({ ...kasBody, idem: [crypto.randomUUID()] })).status, 400);
  assert.equal((await schrijf({ ...kasBody, idem: crypto.randomUUID(), akkoord: false })).status, 400);
  await f.herstart(); assert.deepEqual((await schrijf(kasBody)).body, dubbel[0].body);
});
let ontvangstBody;
test('deelontvangst en geschil werken eenmaal door naar dezelfde factuur en kas', async () => {
  ontvangstBody = { ...f.eigenaar.context, projectId: id, soort: 'ontvangst', versie: 0, bedragMinor: 4000,
    datum: new Date().toISOString().slice(0, 10), referentie: 'AFSCHRIFT-1', reden: 'Ontvangst gecontroleerd', akkoord: true, idem: crypto.randomUUID() };
  const dubbel = await Promise.all([f.api('/api/bedrijf/ondernemen/factuur/afwikkelen', ontvangstBody), roep('afwikkelen', ontvangstBody)]);
  dubbel.forEach(x => assert.equal(x.status, 200, JSON.stringify(x.body)));
  assert.equal(dubbel[0].body.afwikkeling.openMinor, 8000);
  assert.equal((await roep('afwikkelen', { ...ontvangstBody, idem: crypto.randomUUID(), versie: 1 })).status, 409);
  assert.equal((await roep('afwikkelen', { ...ontvangstBody, soort: 'betwisting', versie: 1, bedragMinor: 3000, reden: 'Geschil over levering', idem: crypto.randomUUID() })).status, 200);
  const geld = await f.api('/api/bedrijf/ondernemen/financien', f.eigenaar.context);
  assert.equal(geld.body.debiteuren.bedrag, 80); assert.equal(geld.body.kas.weken[1].inkomend, 50);
  assert.equal((await roep('beeld')).body.afwikkeling.historie.length, 2);
});
let creditBody, creditnota;
test('deelcredit bewaart bron, unieke bon en btw na twee herstarts; credit overschrijden en vreemd document worden geweigerd', async () => {
  const b = { ...f.eigenaar.context, projectId: id, documentSoort: 'creditnota',
    creditregels: [{ bronRegel: 0, bedragMinor: 10000 }], reden: 'Afgesproken vermindering', terugbetaalDatum: new Date().toISOString().slice(0, 10) };
  const p = await roep('voorbeeld', b); assert.equal(p.status, 200, JSON.stringify(p.body));
  assert.equal(p.body.openNaCreditMinor, 0); assert.equal(p.body.terugTeBetalenMinor, 2000);
  creditBody = { ...b, bronVersie: p.body.bronVersie, akkoord: true, idem: crypto.randomUUID() };
  const dubbel = await Promise.all([roep('boek', creditBody), roep('boek', creditBody)]);
  dubbel.forEach(r => assert.equal(r.status, 200, JSON.stringify(r.body)));
  assert.deepEqual(dubbel[0].body, dubbel[1].body); creditnota = dubbel[0].body.factuur;
  assert.equal(creditnota.documentSoort, 'creditnota'); assert.equal(creditnota.totaal, -100);
  for (let i = 0; i < 2; i++) {
    await f.herstart();
    assert.deepEqual((await roep('boek', creditBody)).body, dubbel[0].body);
    const beeld = await roep('beeld'); assert.equal(beeld.body.factuur.totaal, 120);
    assert.equal(beeld.body.creditnotas.length, 1); assert.equal(beeld.body.creditnotas[0].id, creditnota.id);
    assert.equal(beeld.body.creditruimte[0].resterendMinor, 2000);
    assert.equal(beeld.body.afwikkeling.terugTeBetalenMinor, 2000);
  }
  assert.equal((await roep('boek', { ...creditBody, reden: 'Anders' })).status, 409);
  assert.equal((await roep('boek', { ...creditBody, idem: crypto.randomUUID() })).status, 409);
  const p2 = await roep('voorbeeld', { ...b, creditregels: [{ bronRegel: 0, bedragMinor: 2001 }] }); assert.equal(p2.status, 409);
  const pdf = await fetch(f.base + '/api/bedrijf/ondernemen/factuur/pdf', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...body, creditnotaId: creditnota.id }) });
  assert.equal(pdf.status, 200); const tekst = await pdf.text(); assert.equal(tekst.slice(0, 5), '%PDF-');
  assert.ok(tekst.includes('Creditnota')); assert.ok(tekst.includes(geboekt.nummer));
  assert.equal((await roep('pdf', { ...body, creditnotaId: geboekt.id })).status, 404);
  const geld = (await f.api('/api/bedrijf/ondernemen/financien', f.eigenaar.context)).body;
  assert.equal(geld.debiteuren.bedrag, 0); assert.equal(geld.crediteuren.bedrag, 20);
  assert.equal(geld.kas.weken[0].uitgaand, 20);
});
test('terugbetaalopgave en correctie werken eenmaal en blijven na herstart zichtbaar', async () => {
  const b = { ...f.eigenaar.context, projectId: id, soort: 'terugbetaling', versie: 3, bedragMinor: 2000,
    datum: new Date().toISOString().slice(0, 10), referentie: 'BANK-TERUG-1', reden: 'Afschrift terugbetaling gecontroleerd', akkoord: true, idem: crypto.randomUUID() };
  const dubbel = await Promise.all([roep('afwikkelen', b), roep('afwikkelen', b)]);
  dubbel.forEach(r => assert.equal(r.status, 200, JSON.stringify(r.body))); assert.deepEqual(dubbel[0].body, dubbel[1].body);
  assert.equal(dubbel[0].body.afwikkeling.terugTeBetalenMinor, 0);
  await f.herstart(); assert.deepEqual((await roep('afwikkelen', b)).body, dubbel[0].body);
  assert.equal((await f.api('/api/bedrijf/ondernemen/financien', f.eigenaar.context)).body.crediteuren.bedrag, 0);
  const herstel = await roep('afwikkelen', { ...b, soort: 'herstel', versie: 4, correctieVan: dubbel[0].body.afwikkeling.historie.at(-1).id, idem: crypto.randomUUID() });
  assert.equal(herstel.body.afwikkeling.terugTeBetalenMinor, 2000);
  await f.herstart(); assert.equal((await roep('beeld')).body.afwikkeling.historie.length, 5);
});
test('ingetrokken financiële rol wordt vóór de idempotentiebon gecontroleerd', async () => {
  assert.equal((await f.api('/api/bedrijf/lid/rollen', { ...f.beheer, lidId: f.eigenaar.id, rollen: ['projectleider','verkoop'] })).status, 200);
  assert.equal((await roep('boek')).status, 403); assert.equal((await roep('beeld')).status, 403);
  assert.equal((await f.api('/api/bedrijf/ondernemen/financien', f.eigenaar.context)).status, 403);
  assert.equal((await f.api('/api/bedrijf/ondernemen/kassaldo', kasBody)).status, 403);
  assert.equal((await roep('afwikkelen', ontvangstBody)).status, 403);
  assert.equal((await roep('boek', creditBody)).status, 403);
});
