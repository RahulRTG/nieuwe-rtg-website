'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), crypto = require('node:crypto');
function fixture() {
  const f = { id: 'F', totaal: 120, betaald: false, verkoper: { code: 'S' }, koper: { supplierCode: 'K' }, vervaldatum: '2026-12-15', afwikkelingen: [] };
  let writes = 0, duurzaam = true;
  const deps = { vind: id => id === f.id ? f : null, save: () => { writes++; }, crypto, nu: () => '2026-12-12T12:00:00Z', inBundel: () => duurzaam };
  const k = require('../server/kern/facturatie/betaalregeling')(deps), af = require('../server/kern/facturatie/afwikkeling')(deps);
  const b = { factuurId: 'F', verkoperCode: 'S', actor: 'persoon', soort: 'regeling-vastleggen', reden: 'Termijnen met klant afgesproken',
    afgesprokenOp: '2026-12-12', klantBevestiging: 'Telefonisch akkoord, dossiernotitie 12 december',
    termijnen: [{ datum: '2026-12-20', bedragMinor: 6000 }, { datum: '2027-01-20', bedragMinor: 6000 }] };
  const boek = (extra = {}) => { const invoer = { ...b, ...extra }, p = k.regelingVoorbeeld(invoer); return k.regelingInBundel({ ...invoer, akkoord: true, bronVersie: p.bronVersie }); };
  const opgave = extra => af.afwikkelInBundel({ factuurId: 'F', verkoperCode: 'S', actor: 'persoon', versie: f.afwikkelingen.length,
    soort: 'ontvangst', bedragMinor: 4000, datum: '2026-12-12', reden: 'Afschrift gecontroleerd', referentie: crypto.randomUUID(), ...extra });
  return { f, k, b, boek, opgave, writes: () => writes, duurzaam: v => { duurzaam = v; } };
}
test('betaalafspraak is een zuiver voorbeeld en bewaart de factuur, exacte termijnen en het opgegeven klantakkoord', () => {
  const f = fixture(), voor = JSON.stringify(f.f), p = f.k.regelingVoorbeeld(f.b);
  assert.equal(p.ok, true); assert.equal(JSON.stringify(f.f), voor); assert.equal(f.writes(), 0);
  const r = f.boek(); assert.equal(r.ok, true); assert.equal(r.betaalregeling.stand, 'actief');
  assert.equal(r.betaalregeling.resterendMinor, 12000); assert.equal(r.betaalregeling.termijnen[0].resterendMinor, 6000);
  assert.equal(r.betaalregeling.afspraak.klantBevestiging, f.b.klantBevestiging);
  assert.equal(f.f.totaal, 120); assert.equal(f.f.vervaldatum, '2026-12-15'); assert.equal(f.f.betaald, false);
  f.b.termijnen[0].bedragMinor = 1; assert.equal(f.f.betaalregelingen[0].termijnen[0].bedragMinor, 6000);
});
test('ontvangsten verminderen de oudste termijn, credits de laatste en voltooiing is een stand volgens opgaven', () => {
  const f = fixture(); f.boek(); assert.equal(f.opgave().ok, true);
  let d = f.k.betaalregeling(f.f); assert.deepEqual(d.termijnen.map(x => x.resterendMinor), [2000, 6000]);
  f.f.afwikkelingen.push({ id: 'C', soort: 'creditnota', bedragMinor: 3000 });
  d = f.k.betaalregeling(f.f); assert.deepEqual(d.termijnen.map(x => x.resterendMinor), [2000, 3000]); assert.equal(d.resterendMinor, 5000);
  assert.equal(f.opgave({ bedragMinor: 5000 }).ok, true);
  d = f.k.betaalregeling(f.f); assert.equal(d.stand, 'afgewikkeld'); assert.equal(d.resterendMinor, 0);
});
/* Met een betaalafspraak geldt de oude vervaldatum niet meer: lid, zaak en pdf noemen de eerstvolgende
   termijn (kern/facturatie/stand.js). */
test('de stand van een factuur in termijnen noemt de eerstvolgende termijn, en zonder geldige afspraak de vervaldatum', () => {
  const { factuurstand } = require('../server/kern/facturatie/stand');
  const f = fixture(), kort = () => { const s = factuurstand(f.f); return [s.wat, s.bedrag, s.termijn, s.uiterlijk]; };
  assert.deepEqual(kort(), ['open', 120, null, '2026-12-15']);
  f.boek(); assert.deepEqual(kort(), ['open', 120, 60, '2026-12-20']);
  f.opgave({ bedragMinor: 7000 }); assert.deepEqual(kort(), ['open', 50, 50, '2027-01-20']);
  f.opgave({ soort: 'betwisting', bedragMinor: 1000 });
  assert.deepEqual(kort(), ['open', 50, null, '2026-12-15'], 'een afspraak die herbeoordeeld moet worden, telt niet');
});
test('een geschil blijft apart; alleen onbetwiste bedragen verschijnen als termijnen in debiteuren en kas', () => {
  const f = fixture(); f.opgave({ soort: 'betwisting', bedragMinor: 4000 });
  assert.equal(f.boek().status, 409);
  assert.equal(f.boek({ termijnen: [{ datum: '2026-12-20', bedragMinor: 3000 }, { datum: '2027-01-20', bedragMinor: 5000 }] }).ok, true);
  const posten = require('../server/kern/onderneming/factuurposten')([f.f], 'S', 'inkomend');
  assert.equal(posten.length, 3); assert.equal(posten.reduce((n, p) => n + p.totaal, 0), 120);
  assert.equal(posten.reduce((n, p) => n + p.kasBedrag, 0), 80); assert.equal(posten.find(p => p.soort === 'betwisting').totaal, 40);
  const O = require('../server/kern/onderneming/ouderdom'), t = Date.parse('2026-12-12T12:00Z');
  const deb = { alle: O.deelIn(posten, t, {}).rijen }, cred = { alle: [] };
  const kas = require('../server/kern/onderneming/kas')({ save() {} }).kas13Weken({}, deb, cred, null, t);
  assert.equal(kas.weken[1].inkomend, 30); assert.equal(kas.weken[5].inkomend, 50); assert.equal(kas.betwist, 40);
});
test('herstel en een nieuw geschil maken het schema ongeldig tot een nieuw akkoord is vastgelegd', () => {
  for (const actie of ['herstel', 'betwisting', 'bron']) {
    const f = fixture(); f.boek(); const o = f.opgave();
    if (actie === 'herstel') f.opgave({ soort: 'herstel', correctieVan: o.afwikkeling.historie[0].id });
    if (actie === 'betwisting') f.opgave({ soort: 'betwisting', bedragMinor: 1000 });
    if (actie === 'bron') f.f.totaal = 121;
    const d = f.k.betaalregeling(f.f); assert.equal(d.stand, 'herbeoordelen'); assert.deepEqual(d.termijnen, []);
    const post = require('../server/kern/onderneming/factuurposten')([f.f], 'S', 'inkomend')[0];
    assert.equal(post.regelingStand, 'herbeoordelen'); assert.equal(post.vervaldatum, '2026-12-15');
  }
});
test('wijzigen en stoppen behouden historie, bronwijziging en oude preview worden geweigerd', () => {
  const f = fixture(), p = f.k.regelingVoorbeeld(f.b); assert.equal(f.boek().ok, true);
  assert.equal(f.k.regelingInBundel({ ...f.b, akkoord: true, bronVersie: p.bronVersie }).status, 409);
  assert.equal(f.boek({ termijnen: [{ datum: '2027-02-01', bedragMinor: 12000 }] }).ok, true);
  const id = f.f.betaalregelingen[1].id; assert.equal(f.f.betaalregelingen[1].vervangt, f.f.betaalregelingen[0].id);
  const stop = f.boek({ soort: 'regeling-stop', reden: 'Klant wil in één keer betalen' });
  assert.equal(stop.betaalregeling.stand, 'gestopt'); assert.equal(stop.betaalregeling.historie.length, 3);
  assert.equal(stop.betaalregeling.afspraak.vervangt, id); assert.equal(f.boek({ soort: 'regeling-stop' }).status, 409);
  assert.equal(f.f.totaal, 120); assert.equal(f.f.vervaldatum, '2026-12-15');
});
test('input, huidige verkoper, actor en duurzame bundel worden vóór schrijven gecontroleerd', () => {
  const f = fixture();
  for (const b of [{ actor: null }, { verkoperCode: 'ander' }, { afgesprokenOp: '2026-12-13' }, { afgesprokenOp: '2026-02-31' },
    { klantBevestiging: '' }, { termijnen: [{ datum: '2027-01-01', bedragMinor: 11999 }] },
    { termijnen: [{ datum: '2027-01-01', bedragMinor: 6000 }, { datum: '2027-01-01', bedragMinor: 6000 }] },
    { termijnen: [{ datum: '2026-02-31', bedragMinor: 12000 }] }, { termijnen: [{ datum: '2026-12-20', bedragMinor: 12000.1 }] }]) assert.ok(f.boek(b).error);
  const p = f.k.regelingVoorbeeld(f.b); f.opgave();
  assert.equal(f.k.regelingInBundel({ ...f.b, akkoord: true, bronVersie: p.bronVersie }).status, 409);
  f.duurzaam(false); assert.equal(f.boek().status, 503);
  assert.equal(f.f.betaalregelingen, undefined); assert.equal(f.writes(), 1);
});

test('een betaalafspraak kan niet langs de oude betaaldknop worden omzeild; terugbetaling verandert geen afgewikkelde termijn', () => {
  const f = fixture(); f.boek(); let writes = 0;
  const oud = require('../server/kern/facturatie/afboeken')({ store: () => ({ facturen: [f.f] }), nu: () => '2026-12-12T12:00Z', factuurSave: () => { writes++; }, ctx: {} });
  assert.equal(oud.factuurBetaald('F', 'S', true).status, 409); assert.equal(f.f.betaald, false); assert.equal(writes, 0);
  f.opgave(); f.f.afwikkelingen.push({ id: 'C', soort: 'creditnota', bedragMinor: 12000 });
  assert.equal(f.opgave({ soort: 'terugbetaling', bedragMinor: 4000 }).ok, true);
  assert.equal(f.k.betaalregeling(f.f).stand, 'afgewikkeld');
  assert.equal(f.k.betaalregeling(f.f).resterendMinor, 0);
});
/* akkoord telt alleen als eigen veld van de invoer (kern/facturatie/
   betaalregeling.js). Een akkoord die ERBIJ hangt aan Object.prototype, als
   gewoon veld of als getter, legt geen betaalafspraak vast: 409, geen regel op
   de factuur en geen save. Een eigen 'ja' geeft hetzelfde; een eigen true legt
   hem wel vast. */
test('een akkoord die ERBIJ hangt aan Object.prototype legt geen betaalafspraak vast', () => {
  for (const vorm of [{ value: true, writable: true, enumerable: true }, { get: () => true }]) {
    const f = fixture(), invoer = { ...f.b, bronVersie: f.k.regelingVoorbeeld(f.b).bronVersie };
    Object.defineProperty(Object.prototype, 'akkoord', { configurable: true, ...vorm });
    let r;
    try { r = f.k.regelingInBundel(invoer); } finally { delete Object.prototype.akkoord; }
    assert.deepEqual([r.status, f.k.regelingInBundel({ ...invoer, akkoord: 'ja' }).status, f.f.betaalregelingen, f.writes()], [409, 409, undefined, 0]);
    assert.equal(f.k.regelingInBundel({ ...invoer, akkoord: true }).ok, true);
    assert.equal(f.f.betaalregelingen.length, 1);
  }
});
