'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const maak = require('../server/kern/werkvormen');
function wereld() {
  const db = { data: { supplierTypes: { hotel: { caps: ['bookings', 'doors'] } }, thuisHuizen: {} } };
  const zaak = { code: 'A', org: 'ORG-A', type: 'hotel', staff: [{}, {}], settings: { extraVormen: [] } };
  const kern = maak({ db }).werkvormen;
  return { db, zaak, kern, body: extraVormen => ({ profielVersie: kern.overzicht(zaak).profiel.versie, extraVormen }) };
}
test('samengesteld bedrijfsvoorstel toont echte verschillen zonder iets te activeren', () => {
  const { db, zaak, kern, body } = wereld(), voor = JSON.stringify([db, zaak]);
  const r = kern.voorstel(zaak, body(['horeca', 'vervoer']));
  assert.equal(r.ok, true);
  assert.equal(r.preview, true);
  assert.equal(r.geactiveerd, false);
  assert.equal(r.voorstel.bevoegdheidsclaim, false);
  assert.deepEqual(r.verschil.activiteitenToegevoegd, ['vervoer', 'horeca']);
  assert.ok(r.verschil.capabilitiesToegevoegd.includes('rides'));
  assert.ok(r.verschil.capabilitiesToegevoegd.includes('menu'));
  assert.equal(JSON.stringify([db, zaak]), voor);
  assert.deepEqual(kern.voorstel(zaak, body(['vervoer', 'horeca'])), r, 'volgorde is geen andere inrichting');
});
test('stoppen met handmatig toevoegen wist geen automatisch afgeleide activiteit of gedeelde capability', () => {
  const { zaak, kern, body } = wereld();
  zaak.settings.extraVormen = ['verblijf', 'horeca', 'tickets'];
  zaak.menu = [{ id: 'm1' }];
  const r = kern.voorstel(zaak, body([]));
  assert.deepEqual(r.verschil.activiteitenVerwijderd, ['tickets']);
  assert.deepEqual(r.verschil.activiteitenGewijzigd, ['horeca', 'verblijf']);
  assert.deepEqual(r.verschil.capabilitiesVerwijderd, ['tickets']);
  assert.ok(r.voorstel.kandidaatCaps.includes('bookings'));
  assert.ok(r.voorstel.kandidaatCaps.includes('menu'));
});
test('ontbrekende, vreemde of verouderde versie geeft geen voorstel', () => {
  const { zaak, kern, body } = wereld(), oud = body(['horeca']);
  assert.equal(kern.voorstel(zaak, { extraVormen: [] }).status, 428);
  assert.equal(kern.voorstel({ ...zaak, org: 'ORG-B' }, oud).status, 409);
  zaak.fleet = [{}];
  assert.equal(kern.voorstel(zaak, oud).status, 409);
  assert.equal(kern.voorstel(null, oud).status, 403);
});
test('invoer is begrensd en gesloten; geen rollen, rechten of andere bedrijfscontext uit het verzoek', () => {
  const { zaak, kern, body } = wereld();
  for (const extra of [null, 'horeca', ['onbekend'], ['__proto__'], ['horeca', 'horeca'], Array(10).fill('horeca'), [1]])
    assert.equal(kern.voorstel(zaak, body(extra)).status, 400);
  for (const veld of ['org', 'code', 'type', 'caps', 'staff', 'settings', 'activeer'])
    assert.equal(kern.voorstel(zaak, { ...body([]), [veld]: 'VREEMD' }).status, 400);
});
