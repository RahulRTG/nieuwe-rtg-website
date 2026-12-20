'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), crypto = require('node:crypto');
function fixture() {
  const f = { id: 'F', nummer: 'RTG-2026-1', totaal: 120, betaald: false, verkoper: { code: 'S', naam: 'Proefzaak' }, koper: { naam: 'Klant' }, vervaldatum: '2026-12-01', afwikkelingen: [] };
  let duurzaam = true, dag = '2026-12-12', writes = 0, berichten = [];
  const deps = { vind: id => id === 'F' ? f : null, save: () => { writes++; }, crypto, nu: () => dag + 'T12:00:00Z', inBundel: () => duurzaam };
  const k = require('../server/kern/facturatie/herinnering')(deps), af = require('../server/kern/facturatie/afwikkeling')(deps), reg = require('../server/kern/facturatie/betaalregeling')(deps);
  const b = { factuurId: 'F', verkoperCode: 'S', actor: 'persoon', van: 'gever@rtmail', naar: 'klant@rtmail', contactVersie: 'contact-1', reden: 'Vervallen bedrag gecontroleerd' };
  const bezorg = (m, sleutel) => { berichten.push({ ...m, sleutel }); return { ok: true, id: 'M' + berichten.length, at: deps.nu(), van: m.van, naar: m.naar }; };
  const stuur = (extra = {}, z = bezorg) => { const invoer = { ...b, ...extra }, p = k.herinneringVoorbeeld(invoer); return k.herinneringInBundel({ ...invoer, akkoord: true, bronVersie: p.bronVersie }, z); };
  const opgave = extra => af.afwikkelInBundel({ factuurId: 'F', verkoperCode: 'S', actor: 'persoon', versie: f.afwikkelingen.length, soort: 'ontvangst', bedragMinor: 4000, datum: dag, reden: 'Afschrift gecontroleerd', referentie: crypto.randomUUID(), ...extra });
  const regeling = termijnen => { const x = { ...b, soort: 'regeling-vastleggen', afgesprokenOp: '2026-12-01', klantBevestiging: 'Telefonisch akkoord', termijnen }, p = reg.regelingVoorbeeld(x); return reg.regelingInBundel({ ...x, akkoord: true, bronVersie: p.bronVersie }); };
  return { f, k, b, stuur, bezorg, opgave, regeling, berichten, writes: () => writes, duurzaam: v => { duurzaam = v; }, dag: v => { dag = v; } };
}
test('herinnering toont exact het actuele vervallen bedrag en bewaart alleen de RTMail-verwijzing', () => {
  const f = fixture(), voor = JSON.stringify(f.f), p = f.k.herinneringVoorbeeld(f.b);
  assert.equal(p.ok, true); assert.equal(p.plan.bedragMinor, 12000); assert.match(p.plan.tekst, /EUR 120.00/);
  assert.equal(JSON.stringify(f.f), voor); assert.equal(f.writes(), 0);
  const r = f.stuur(); assert.equal(r.ok, true); assert.equal(r.herinnering.berichtId, 'M1'); assert.equal(r.herinnering.bedragMinor, 12000);
  assert.equal(f.f.herinneringen.length, 1); assert.equal(f.f.herinneringen[0].tekst, undefined); assert.equal(f.f.totaal, 120); assert.equal(f.f.betaald, false);
  assert.equal(f.stuur().status, 409); assert.equal(f.berichten.length, 1);
  const oud = require('../server/kern/facturatie/afboeken')({ store: () => ({ facturen: [f.f] }), nu: () => '2026-12-12T12:00Z', factuurSave() {}, ctx: {} });
  assert.equal(oud.factuurBetaald('F', 'S', true).status, 409); assert.equal(f.f.betaald, false);
  f.dag('2026-12-13'); assert.equal(f.stuur().ok, true); assert.equal(f.berichten.length, 2);
});
test('deelbetaling, betwisting en termijnen laten alleen het onbetwiste vervallen deel herinneren', () => {
  const f = fixture(); f.opgave(); f.opgave({ soort: 'betwisting', bedragMinor: 2000 });
  assert.equal(f.k.herinnering(f.f).bedragMinor, 6000);
  assert.equal(f.regeling([{ datum: '2026-12-10', bedragMinor: 2000 }, { datum: '2026-12-20', bedragMinor: 4000 }]).ok, true);
  const p = f.k.herinneringVoorbeeld(f.b); assert.equal(p.plan.bedragMinor, 2000); assert.deepEqual(p.plan.posten, [{ termijn: 1, datum: '2026-12-10', bedragMinor: 2000 }]);
  assert.equal(f.stuur().herinnering.bedragMinor, 2000); assert.match(f.berichten[0].tekst, /Termijn 1/); assert.doesNotMatch(f.berichten[0].tekst, /Termijn 2/);
});
test('geen bericht bij toekomstige, onbekende, ongeldige, betwiste of afgewikkelde schuld', () => {
  for (const datum of ['2026-12-12', '2026-12-13', null, '2026-02-31']) {
    const f = fixture(); f.f.vervaldatum = datum; assert.equal(f.stuur().status, 409); assert.equal(f.berichten.length, 0);
  }
  for (const soort of ['ontvangst', 'betwisting']) { const f = fixture(); f.opgave({ soort, bedragMinor: 12000 }); assert.equal(f.stuur().status, 409); assert.equal(f.berichten.length, 0); }
  const f = fixture(); f.f.documentSoort = 'creditnota'; assert.equal(f.stuur().status, 404);
});
test('herbeoordeling van een betaalafspraak blokkeert herinneren tot een nieuw akkoord', () => {
  const f = fixture(); f.regeling([{ datum: '2026-12-10', bedragMinor: 12000 }]); f.opgave({ soort: 'betwisting', bedragMinor: 1000 });
  assert.equal(f.k.herinnering(f.f).mogelijk, false); assert.match(f.stuur().error, /Beoordeel/); assert.equal(f.berichten.length, 0);
});
test('verouderde bedragen, dag, contact, afzender en tekst weigeren vóór verzending', () => {
  for (const wijzig of [f => f.opgave(), f => f.dag('2026-12-13'), f => { f.b.contactVersie = 'ander'; },
    f => { f.b.van = 'ander@rtmail'; }, f => { f.b.toelichting = 'Een nieuwe tekst'; }, f => { f.f.afwikkelingen.push({ id: 'C', soort: 'creditnota', bedragMinor: 1000 }); }]) {
    const f = fixture(), p = f.k.herinneringVoorbeeld(f.b); wijzig(f);
    assert.equal(f.k.herinneringInBundel({ ...f.b, akkoord: true, bronVersie: p.bronVersie }, f.bezorg).status, 409); assert.equal(f.berichten.length, 0);
  }
});
test('bevoegdheid, bevestiging, bewaarlimiet, transport en duurzame grens bewaken de factuurhistorie', () => {
  const f = fixture(); assert.equal(f.stuur({ actor: null }).status, 403); assert.equal(f.stuur({ verkoperCode: 'vreemd' }).status, 403);
  assert.ok(f.stuur({ toelichting: 'x'.repeat(2001) }).error); assert.ok(f.stuur({ reden: '' }).error);
  const p = f.k.herinneringVoorbeeld(f.b); assert.equal(f.k.herinneringInBundel({ ...f.b, bronVersie: p.bronVersie }, f.bezorg).status, 409);
  f.duurzaam(false); assert.equal(f.stuur().status, 503); f.duurzaam(true);
  assert.equal(f.stuur({}, () => ({ error: 'Geen interne ontvangst', status: 503 })).status, 503);
  assert.equal(f.f.herinneringen, undefined); assert.equal(f.berichten.length, 0); assert.equal(f.writes(), 0);
  f.f.herinneringen = Array.from({ length: 200 }, (_, i) => ({ id: 'M' + i, datum: '2025-01-01' })); assert.equal(f.stuur().status, 409);
});
/* akkoord telt alleen als eigen veld van de invoer (kern/facturatie/
   herinnering.js). Een akkoord die ERBIJ hangt aan Object.prototype, als gewoon
   veld of als getter, verstuurt geen herinnering: 409, geen bericht en geen
   regel op de factuur. Een eigen 'ja' geeft hetzelfde; een eigen true
   verstuurt wel. */
test('een akkoord die ERBIJ hangt aan Object.prototype verstuurt geen herinnering', () => {
  for (const vorm of [{ value: true, writable: true, enumerable: true }, { get: () => true }]) {
    const f = fixture(), invoer = { ...f.b, bronVersie: f.k.herinneringVoorbeeld(f.b).bronVersie };
    Object.defineProperty(Object.prototype, 'akkoord', { configurable: true, ...vorm });
    let r;
    try { r = f.k.herinneringInBundel(invoer, f.bezorg); } finally { delete Object.prototype.akkoord; }
    assert.deepEqual([r.status, f.k.herinneringInBundel({ ...invoer, akkoord: 'ja' }, f.bezorg).status, f.berichten.length, f.f.herinneringen], [409, 409, 0, undefined]);
    assert.equal(f.k.herinneringInBundel({ ...invoer, akkoord: true }, f.bezorg).ok, true);
    assert.equal(f.berichten.length, 1);
  }
});
