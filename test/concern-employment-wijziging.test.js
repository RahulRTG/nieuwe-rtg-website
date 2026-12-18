'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const maak = require('../server/kern/concern/employment');
function omgeving() {
  const db = { data: {} }, vestigingen = { a: { id: 'a', entiteit: 'e' }, b: { id: 'b', entiteit: 'e' },
    vreemd: { id: 'vreemd', entiteit: 'ander' }, dicht: { id: 'dicht', entiteit: 'e', gesloten: '2026-01-01' } };
  let saves = 0;
  const K = maak({ db, save: () => { ++saves; }, crypto: require('node:crypto'),
    schoon: (v, n) => String(v || '').trim().slice(0, n), entiteitVind: id => ({ id, naam: id }),
    vestigingVind: id => vestigingen[id], tijdVandaag: () => '2026-12-08',
    opslag: require('../server/kern/concern/opslag')({ db }) });
  const r = K.employmentNieuw({ persoon: 'user-1', entiteit: 'e', vestiging: 'a', rol: 'projectleider', afdeling: 'werk' });
  return { K, e: K.employmentVind(r.employment.id), saves: () => saves };
}
for (const [vestiging, status] of [['onbekend', 404], ['vreemd', 400], ['dicht', 409]])
  test('afgewezen vestigingswijziging bewaart geen rol of scope: ' + vestiging, () => {
    const { K, e, saves } = omgeving(); const voor = JSON.stringify(e), aantal = saves();
    const r = K.employmentZet(e, { rol: 'directie', afdeling: 'bestuur', leidinggevende: 'ander',
      scope: { soort: 'entiteit', id: 'e' }, vestiging });
    assert.equal(r.status, status);
    assert.equal(JSON.stringify(e), voor, 'ook de levende bronrij blijft ongewijzigd');
    assert.equal(saves(), aantal, 'geen schrijfaanvraag voor afgewezen invoer');
  });
test('een geldige wijziging wordt gezamenlijk op dezelfde bronrij toegepast', () => {
  const { K, e, saves } = omgeving(); const aantal = saves();
  const r = K.employmentZet(e, { rol: 'directie', vestiging: 'b', scope: { soort: 'vestiging', id: 'b' } });
  assert.equal(r.ok, true); assert.equal(K.employmentVind(e.id), e);
  assert.equal(e.rol, 'directie'); assert.equal(e.vestiging, 'b'); assert.equal(e.scope.id, 'b');
  assert.equal(saves(), aantal + 1);
});
