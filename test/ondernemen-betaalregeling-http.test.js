'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), crypto = require('node:crypto');
const fixture = require('./lib/ondernemen'), verkoper = require('./lib/ondernemen-verkoper'), T = require('../server/kern/tijdzone');
let f, projectId, opgaveId, afspraakBody, antwoord;
const vandaag = T.datumIn(new Date(), 'UTC');
const roep = (p, b = {}) => f.api('/api/bedrijf/ondernemen/factuur/' + p, { ...f.eigenaar.context, projectId, ...b });
const opgave = b => roep('afwikkelen', { soort: 'ontvangst', datum: vandaag, referentie: crypto.randomUUID(), reden: 'Opgave gecontroleerd', akkoord: true, idem: crypto.randomUUID(), ...b });
test.before(async () => {
  f = await fixture({ DEMO_SUPPLIER: 'KIKUNOI' }); await verkoper(f); projectId = await f.maakWerk();
  const b = { betaaltermijn: 14, regels: [{ omschrijving: 'Workshop', aantal: 1, stukMinor: 12000, btw: 21 }] };
  const p = await roep('voorbeeld', b); assert.equal(p.status, 200);
  assert.equal((await roep('boek', { ...b, akkoord: true, bronVersie: p.body.bronVersie, idem: crypto.randomUUID() })).status, 200);
  assert.equal((await opgave({ versie: 0, bedragMinor: 4000 })).status, 200);
  assert.equal((await opgave({ versie: 1, soort: 'betwisting', bedragMinor: 2000 })).status, 200);
});
test.after(async () => { if (f) await f.sluit(); });
test('klantafspraak verdeelt exact het onbetwiste saldo; concurrentie en harde herstart maken geen tweede versie', async () => {
  const b = { documentSoort: 'betaalregeling', soort: 'regeling-vastleggen', reden: 'Klant spreidt de betaling',
    afgesprokenOp: vandaag, klantBevestiging: 'Dossiernotitie met telefonisch akkoord',
    termijnen: [{ datum: T.plusDagen(vandaag, 10), bedragMinor: 3000 }, { datum: T.plusDagen(vandaag, 31), bedragMinor: 3000 }] };
  const p = await roep('voorbeeld', b); assert.equal(p.status, 200, JSON.stringify(p.body));
  assert.equal((await roep('beeld')).body.betaalregeling.historie.length, 0);
  afspraakBody = { ...b, akkoord: true, bronVersie: p.body.bronVersie, idem: crypto.randomUUID() };
  const r = await Promise.all([roep('afwikkelen', afspraakBody), roep('afwikkelen', afspraakBody)]);
  r.forEach(x => assert.equal(x.status, 200, JSON.stringify(x.body))); assert.deepEqual(r[0].body, r[1].body); antwoord = r[0].body;
  assert.equal(antwoord.betaalregeling.resterendMinor, 6000);
  for (let n = 0; n < 2; n++) {
    await f.herstart(); assert.deepEqual((await roep('afwikkelen', afspraakBody)).body, antwoord);
    const d = (await roep('beeld')).body; assert.equal(d.betaalregeling.historie.length, 1);
    assert.deepEqual(d.betaalregeling.termijnen.map(x => x.resterendMinor), [3000, 3000]); assert.equal(d.factuur.totaal, 120);
    assert.equal(d.afwikkeling.openMinor, 8000); assert.equal(d.afwikkeling.betwistMinor, 2000);
  }
  assert.equal((await roep('afwikkelen', { ...afspraakBody, reden: 'Andere inhoud' })).status, 409);
  const geld = (await f.api('/api/bedrijf/ondernemen/financien', f.eigenaar.context)).body;
  assert.equal(geld.debiteuren.bedrag, 80); assert.equal(geld.debiteuren.alle.filter(p => p.soort === 'betaaltermijn').length, 2);
  assert.equal(geld.kas.weken[1].inkomend, 30); assert.equal(geld.kas.weken[4].inkomend, 30); assert.equal(geld.kas.betwist, 20);
});
test('deelontvangst en credit verminderen de juiste termijnen; herstel vraagt herbeoordeling en bewaart de historie', async () => {
  const r = await opgave({ versie: 2, bedragMinor: 1000 }); assert.equal(r.status, 200); opgaveId = r.body.afwikkeling.historie.at(-1).id;
  assert.deepEqual((await roep('beeld')).body.betaalregeling.termijnen.map(x => x.resterendMinor), [2000, 3000]);
  assert.equal((await roep('afwikkelen', { ...afspraakBody, idem: crypto.randomUUID() })).status, 409);
  const c = { documentSoort: 'creditnota', creditregels: [{ bronRegel: 0, bedragMinor: 1000 }], reden: 'Prijsvermindering' };
  const p = await roep('voorbeeld', c); assert.equal(p.status, 200);
  assert.equal((await roep('boek', { ...c, akkoord: true, bronVersie: p.body.bronVersie, idem: crypto.randomUUID() })).status, 200);
  await f.herstart(); assert.deepEqual((await roep('beeld')).body.betaalregeling.termijnen.map(x => x.resterendMinor), [2000, 2000]);
  assert.equal((await opgave({ soort: 'herstel', versie: 4, correctieVan: opgaveId })).status, 200);
  const d = (await roep('beeld')).body; assert.equal(d.betaalregeling.stand, 'herbeoordelen'); assert.equal(d.betaalregeling.historie.length, 1);
  assert.equal(d.afwikkeling.verwachtMinor, 5000); assert.equal(d.factuur.totaal, 120);
});
test('gewijzigde afspraak en stoppen zijn nieuwe duurzame versies zonder factuurcorrectie', async () => {
  const b = { ...afspraakBody, termijnen: [{ datum: T.plusDagen(vandaag, 45), bedragMinor: 5000 }], reden: 'Nieuwe afspraak na herstel' };
  const p = await roep('voorbeeld', b); assert.equal(p.status, 200, JSON.stringify(p.body));
  const r = await roep('afwikkelen', { ...b, bronVersie: p.body.bronVersie, idem: crypto.randomUUID() }); assert.equal(r.status, 200);
  assert.equal(r.body.betaalregeling.historie.length, 2); assert.equal(r.body.betaalregeling.termijnen[0].resterendMinor, 5000);
  const stop = { documentSoort: 'betaalregeling', soort: 'regeling-stop', reden: 'Afspraak op verzoek klant beëindigd' };
  const ps = await roep('voorbeeld', stop); assert.equal(ps.status, 200);
  const uit = await roep('afwikkelen', { ...stop, akkoord: true, bronVersie: ps.body.bronVersie, idem: crypto.randomUUID() }); assert.equal(uit.status, 200);
  await f.herstart();
  const d = (await roep('beeld')).body; assert.equal(d.betaalregeling.stand, 'gestopt'); assert.equal(d.betaalregeling.historie.length, 3);
  assert.equal(d.afwikkeling.verwachtMinor, 5000); assert.equal(d.afwikkeling.openMinor, 7000);
});
test('andere personen en ingetrokken financiële rechten krijgen geen voorbeeld, wijziging of oude bon', async () => {
  const ander = await f.lid('Andere financiële medewerker', ['directie']);
  for (const p of ['beeld', 'voorbeeld', 'afwikkelen']) assert.equal((await roep(p, { ...afspraakBody, ...ander.context })).status, 403);
  assert.equal((await f.api('/api/bedrijf/lid/rollen', { ...f.beheer, lidId: f.eigenaar.id, rollen: ['projectleider', 'verkoop'] })).status, 200);
  for (const p of ['beeld', 'voorbeeld', 'afwikkelen']) assert.equal((await roep(p, afspraakBody)).status, 403);
});
