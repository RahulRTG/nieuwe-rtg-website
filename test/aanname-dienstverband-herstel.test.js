/* Een onderbroken aanname bewaart dienstverband en bronbewijs samen. Herhaling
   maakt geen tweede relatie en opent een beëindigde relatie niet opnieuw. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const crypto = require('node:crypto');

function wereld() {
  const db = { data: {}, capsVan: () => [] };
  const s = { fout: false };
  const laad = () => require('../server/kern/concern')({ db, save() {}, crypto,
    schoon: (v, n) => String(v == null ? '' : v).trim().slice(0, n),
    findSupplier: code => ({ code, name: code }), beheertZaak: () => true, vandaag: () => '2026-12-12',
    bewerkCollectie: (typen, werk, opties) => {
      assert.deepEqual(typen, { concern: 'kaart', staffInvites: 'kaart' });
      assert.equal(opties.duurzaam, true);
      const kopie = structuredClone({ concern: db.data.concern, staffInvites: db.data.staffInvites || {} });
      const r = werk(kopie);
      if (s.fout) throw new Error('test: commit geweigerd');
      Object.assign(db.data, kopie);
      return r;
    } });
  const K = laad();
  const e = K.entiteitVind(K.entiteitNieuw('user-1', { naam: 'Werkgever', land: 'NL' }).entiteit.id);
  const v = K.vestigingVind(K.vestigingNieuw(e, { naam: 'Hier' }).vestiging.id);
  assert.ok(K.vestigingUnit(v, 'ZAAK', () => true).ok);
  const args = { zaak: 'ZAAK', persoon: 'user-7', rol: 'Kok' };
  const opdracht = () => ({ ...args, aanname: { id: 'sinv-1234567890abcdef',
    bron: K.dienstverbandBronVoorAanname(args), controleer: () => true } });
  return { s, db, K, e, v, laad, args, opdracht };
}

test('een lege werkpleklezing en bronvoorbereiding schrijven niets', () => {
  const { db, K, opdracht } = wereld(), voor = structuredClone(db.data);
  assert.equal(K.werkOverzicht('user-7').werkplekken.length, 0);
  assert.ok(opdracht().aanname.bron.entiteit);
  assert.deepEqual(db.data, voor);
  delete db.data.concern;
  assert.equal(K.werkOverzicht('user-7').werkplekken.length, 0);
  assert.ok(opdracht().aanname.bron.reden, 'zonder Concern geen gegiste werkgever');
  assert.equal(Object.hasOwn(db.data, 'concern'), false);
});

test('een gewijzigde of ontbrekende broncontrole kan geen arbeidsrelatie toevoegen', async () => {
  for (const controleer of [undefined, () => false, () => Promise.resolve(true)]) {
    const { K, opdracht } = wereld(), a = opdracht();
    a.aanname.controleer = controleer;
    const r = await K.dienstverbandUitAanname(a);
    assert.equal(r.gemaakt, false);
    assert.ok(r.reden);
    assert.equal(K.employmentAlle().length, 0);
  }
  const { K, db, opdracht } = wereld(), a = opdracht();
  db.data.staffInvites = { ingetrokken: true };
  a.aanname.controleer = bron => !bron.ingetrokken;
  assert.equal((await K.dienstverbandUitAanname(a)).gemaakt, false, 'de toets ontvangt de collectie uit de transactie');
  assert.equal(K.employmentAlle().length, 0);
});

test('hervatten na herladen vindt hetzelfde dienstverband, ook na beëindiging', async () => {
  const { K, laad, opdracht } = wereld(), a = opdracht();
  const eerste = await K.dienstverbandUitAanname(a);
  assert.equal(eerste.gemaakt, true);
  const opnieuw = laad();
  const tweede = await opnieuw.dienstverbandUitAanname(a);
  assert.equal(tweede.employment, eerste.employment);
  assert.equal(tweede.herhaald, true);
  const e = opnieuw.employmentVind(eerste.employment);
  assert.ok(opnieuw.employmentBeeindig(e, '2026-12-12').ok);
  const voor = structuredClone(e);
  const na = await laad().dienstverbandUitAanname(a);
  assert.equal(na.employment, eerste.employment);
  assert.equal(na.beeindigd, true);
  assert.deepEqual(opnieuw.employmentVind(e.id), voor, 'geen herstel van een beëindigde arbeidsrelatie');
  assert.equal(opnieuw.employmentAlle().length, 1);
  assert.equal('aannamebronnen' in opnieuw.employmentBeeld(e), false, 'bronbinding blijft intern');
});

test('een weigering van de commit bewaart noch dienstverband noch bronbewijs', async () => {
  const { s, db, K, laad, opdracht } = wereld(), a = opdracht();
  const voor = structuredClone(db.data);
  s.fout = true;
  await assert.rejects(async () => K.dienstverbandUitAanname(a), /commit geweigerd/);
  assert.deepEqual(db.data, voor);
  s.fout = false;
  const r = await laad().dienstverbandUitAanname(a);
  assert.equal(r.gemaakt, true);
  assert.equal(K.employmentAlle().length, 1);
  assert.equal(K.employmentVind(r.employment).aannamebronnen.length, 1);
});

test('een bron zonder werkgever of met veranderde werkgever kiest nooit zelf een nieuwe', async () => {
  const { K, e, v, args, opdracht } = wereld(), a = opdracht();
  const los = { ...args, zaak: 'LOS' };
  const zonder = { ...los, aanname: { id: 'sinv-0000000000000001', bron: K.dienstverbandBronVoorAanname(los) } };
  assert.ok(K.vestigingUnit(v, 'LOS', () => true).ok);
  assert.equal((await K.dienstverbandUitAanname(zonder)).gemaakt, false, 'latere koppeling is geen eerdere toestemming');
  assert.ok(K.vestigingUnitLos(v, 'ZAAK').ok);
  const ander = K.vestigingVind(K.vestigingNieuw(e, { naam: 'Elders' }).vestiging.id);
  assert.ok(K.vestigingUnit(ander, 'ZAAK', () => true).ok);
  const r = await K.dienstverbandUitAanname(a);
  assert.equal(r.gemaakt, false);
  assert.match(r.reden, /gewijzigd/);
  assert.equal(K.employmentAlle().length, 0);
});

test('bron, persoon en zaak zijn gebonden; een bestaande arbeidsrelatie krijgt hetzelfde herstelbewijs', async () => {
  const { K, args, opdracht } = wereld(), a = opdracht();
  const oud = K.dienstverbandUitAanname(args);
  const eerste = await K.dienstverbandUitAanname(a);
  assert.equal(eerste.bestond, true);
  assert.equal(eerste.employment, oud.employment);
  for (const wijziging of [{ persoon: 'user-8' }, { zaak: 'ANDER' }, { rol: 'Directeur' }]) {
    const r = await K.dienstverbandUitAanname({ ...a, ...wijziging });
    assert.equal(r.gemaakt, false);
    assert.ok(r.reden);
  }
  const vervalst = { ...a, aanname: { ...a.aanname, bron: { ...a.aanname.bron, van: '2026-12-11' } } };
  assert.equal((await K.dienstverbandUitAanname(vervalst)).gemaakt, false);
  assert.equal(K.employmentAlle().length, 1);
  assert.equal(K.employmentVind(oud.employment).aannamebronnen.length, 1);
});
