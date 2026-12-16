'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), crypto = require('node:crypto');
const fixture = require('./lib/ondernemen'), verkoper = require('./lib/ondernemen-verkoper'), bankfixture = require('./lib/ondernemen-bank');
let f, v, bank, projectId, opgaveId, mutatieId, kop;
const roep = (p, b = {}) => f.api('/api/bedrijf/ondernemen/factuur/' + p, { ...f.eigenaar.context, projectId, ...b });
const maakFactuur = async id => {
  const b = { projectId: id, betaaltermijn: 14, regels: [{ omschrijving: 'Workshop', aantal: 1, stukMinor: 12000, btw: 21 }] };
  const p = await roep('voorbeeld', b); assert.equal(p.status, 200, JSON.stringify(p.body));
  const r = await roep('boek', { ...b, akkoord: true, bronVersie: p.body.bronVersie, idem: crypto.randomUUID() }); assert.equal(r.status, 200);
};
const ontvangst = async (project, centen, ref, versie = 0) => {
  const r = await roep('afwikkelen', { projectId: project, soort: 'ontvangst', bedragMinor: centen, referentie: ref, versie,
    datum: new Date().toISOString().slice(0, 10), reden: 'Afschrift gecontroleerd', akkoord: true, idem: crypto.randomUUID() });
  assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body.afwikkeling.historie.at(-1).id;
};
test.before(async () => { f = await fixture({ DEMO_SUPPLIER: 'KIKUNOI' }); v = await verkoper(f); projectId = await f.maakWerk(); await maakFactuur(projectId); });
test.after(async () => { if (f) await f.sluit(); });
test('ontbrekende rekening degradeert zonder fictieve bankbevestiging; actuele eigenaar opent via bestaande poorten', async () => {
  const r = await roep('beeld'); assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.bankafstemming.beschikbaar, false);
  bank = await bankfixture(f, v); await bank.ontvangst(6000);
  opgaveId = await ontvangst(projectId, 4000, 'BANK-ONTVANGST');
  const d = (await roep('beeld')).body.bankafstemming;
  assert.equal(d.iban, bank.rekening.iban); assert.equal(d.regels.length, 1);
  assert.equal(d.regels[0].bedragMinor, 6000); assert.equal(d.regels[0].beschikbaarMinor, 6000);
  mutatieId = d.regels[0].id;
});
test('concurrent koppelen, herhalen en harde herstart bewaren één afstemming zonder de factuur of het banksaldo te wijzigen', async () => {
  const b = { documentSoort: 'bankafstemming', soort: 'bank-koppel', opgaveId, boekingId: mutatieId, reden: 'Tegenpartij en referentie gecontroleerd' };
  const p = await roep('voorbeeld', b); assert.equal(p.status, 200, JSON.stringify(p.body));
  kop = { ...b, akkoord: true, bronVersie: p.body.bronVersie, idem: crypto.randomUUID() };
  const samen = await Promise.all([roep('afwikkelen', kop), roep('afwikkelen', kop)]);
  samen.forEach(r => assert.equal(r.status, 200, JSON.stringify(r.body))); assert.deepEqual(samen[0].body, samen[1].body);
  assert.equal(samen[0].body.afstemming.bedragMinor, 4000);
  for (let n = 0; n < 2; n++) {
    await f.herstart(); assert.deepEqual((await roep('afwikkelen', kop)).body, samen[0].body);
    const r = (await roep('beeld')).body;
    assert.equal(r.bankafstemming.historie.length, 1); assert.equal(r.bankafstemming.historie[0].afgestemd, true);
    assert.equal(r.bankafstemming.regels[0].beschikbaarMinor, 2000); assert.equal(r.afwikkeling.openMinor, 8000);
    assert.equal((await f.api('/api/concern/rekening', { entiteit: v.entiteit }, v.token)).body.rekening.saldoCenten, 6000);
  }
  assert.equal((await roep('afwikkelen', { ...kop, reden: 'Anders' })).status, 409);
  assert.equal((await roep('afwikkelen', { ...kop, idem: crypto.randomUUID() })).status, 409);
});
test('andere factuur kan alleen resterend bedrag gebruiken; bronherstel toont verschil en ontkoppeling geeft het bedrag vrij', async () => {
  const ander = await f.maakWerk('Andere klant'); await maakFactuur(ander);
  const andereOpgave = await ontvangst(ander, 3000, 'ANDERE-ONTVANGST');
  const voorstel = { documentSoort: 'bankafstemming', projectId: ander, soort: 'bank-koppel', opgaveId: andereOpgave, boekingId: mutatieId, reden: 'Controle' };
  assert.equal((await roep('voorbeeld', voorstel)).status, 409);
  const herstel = await roep('afwikkelen', { soort: 'herstel', versie: 1, correctieVan: opgaveId, reden: 'Verkeerde opgave', akkoord: true, idem: crypto.randomUUID() });
  assert.equal(herstel.status, 200, JSON.stringify(herstel.body));
  const beeld = (await roep('beeld')).body.bankafstemming;
  assert.equal(beeld.historie[0].afgestemd, false); assert.equal(beeld.historie[0].opgaveActueel, false);
  assert.equal(beeld.regels[0].beschikbaarMinor, 2000, 'herstel wist de reservering niet stil');
  assert.equal((await roep('voorbeeld', voorstel)).status, 409);
  const b = { documentSoort: 'bankafstemming', soort: 'bank-ontkoppel', koppelingId: beeld.historie[0].id, reden: 'Herstelde opgave ontkoppelen' };
  assert.equal((await roep('voorbeeld', { ...b, projectId: ander })).status, 409);
  const p = await roep('voorbeeld', b); assert.equal(p.status, 200);
  const r = await roep('afwikkelen', { ...b, akkoord: true, bronVersie: p.body.bronVersie, idem: crypto.randomUUID() }); assert.equal(r.status, 200);
  await f.herstart();
  const na = (await roep('beeld')).body.bankafstemming; assert.equal(na.historie.length, 2); assert.equal(na.regels[0].beschikbaarMinor, 6000);
  assert.equal((await roep('voorbeeld', voorstel)).status, 200);
});
test('huidige persoonlijke rechten gelden vóór lezen, preview en herhaling van de afstemmingsbon', async () => {
  const vreemde = await f.lid('Andere financiële medewerker', ['directie']);
  for (const p of ['beeld', 'voorbeeld', 'afwikkelen']) assert.equal((await roep(p, { ...kop, ...vreemde.context })).status, 403);
  assert.equal((await f.api('/api/bedrijf/lid/rollen', { ...f.beheer, lidId: f.eigenaar.id, rollen: ['projectleider', 'verkoop'] })).status, 200);
  for (const p of ['beeld', 'voorbeeld', 'afwikkelen']) assert.equal((await roep(p, kop)).status, 403);
});
