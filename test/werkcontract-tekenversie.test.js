'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { beeld, monteer } = require('../server/bedrijf/contract-tekenen');
test('de versie bindt alle weergegeven voorwaarden maar niet latere verklaringen', () => {
  const c = { id: 'C', titel: 'Afspraak', wederpartij: 'Partner', waardeCenten: 60000,
    verplichtingen: ['Onderhoud'], handtekeningen: [], status: 'concept' };
  const b = beeld(c);
  for (const k of Object.keys(b.voorwaarden)) {
    const ander = { ...c, [k]: k === 'verplichtingen' ? ['Anders'] : 'gewijzigd' };
    assert.notEqual(beeld(ander).voorwaardenVersie, b.voorwaardenVersie, k);
  }
  assert.equal(beeld({ ...c, status: 'actief', handtekeningen: [{ partij: 'wij' }] }).voorwaardenVersie, b.voorwaardenVersie);
});
test('weigeringen laten contract en audit onaangeraakt, ook terminale legacy-records', () => {
  const c = { id: 'C', status: 'concept', handtekeningen: [], titel: 'Afspraak' };
  let handler, effecten = 0;
  monteer({ app: { post: (p, f) => { handler = f; } },
    werkPoort: () => ({ w: { contracten: { C: c } }, l: { naam: 'Mens' } }),
    eigenVeld: (o, k) => o[k], schoon: v => String(v || ''),
    save: () => effecten++, log: () => effecten++, regelHerzie: () => { effecten++; }
  }, () => ({}));
  function roep(voorwaardenVersie) {
    let status = 200;
    handler({ body: { contractId: 'C', naam: 'Mens', partij: 'wij', voorwaardenVersie } },
      { status(n) { status = n; return this; }, json() {} });
    return status;
  }
  const voor = structuredClone(c);
  assert.equal(roep(), 428); assert.equal(roep('oud'), 409);
  assert.deepEqual(c, voor);
  for (const status of ['opgezegd', 'verlopen']) {
    c.status = status;
    assert.equal(roep(beeld(c).voorwaardenVersie), 409);
    assert.equal(c.status, status);
  }
  assert.equal(effecten, 0); assert.deepEqual(c.handtekeningen, []);
});
