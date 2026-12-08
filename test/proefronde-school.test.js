/* Behoudsproef voor de domeinscheiding, geen nieuwe idempotentiemeting.
   De schoolset moet volledig, uitsluitend school en zelfstandig laadbaar
   zijn; de bestaande 140 verklaringen blijven inhoudelijk exact gelijk. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const school = require('../server/lib/mutatiecontracten-proefronde-school');

test('school registreert uitsluitend haar 29 routes zonder gedeelde mutabele toestand', () => {
  function lees() {
    const uit = [];
    school({ gemerkt: (route, id) => uit.push({ route, id, soort: 'gemerkt' }),
      metSleutel: (route, id) => uit.push({ route, id, soort: 'metSleutel' }) });
    return uit;
  }
  const een = lees(), twee = lees();
  assert.deepEqual(een, twee);
  assert.equal(een.length, 29);
  assert.equal(new Set(een.map(x => x.route)).size, 29);
  assert.equal(een.filter(x => x.soort === 'gemerkt').length, 8);
  assert.equal(een.filter(x => x.soort === 'metSleutel').length, 21);
  for (const x of een) {
    assert.ok(x.route.startsWith('POST /api/foundation/school/'));
    assert.equal(x.id, x.route.slice('POST /api/'.length).replaceAll('/', '.'));
  }
  een[0].route = 'gewijzigd';
  assert.notDeepEqual(een, twee);
  assert.deepEqual(lees(), twee);
});

test('de samenstelling bewaart alle 140 oorspronkelijke contracten en hun bewijssterkte', () => {
  const c = require('../server/lib/mutatiecontracten-proefronde-lijst');
  const rijen = Object.entries(c).sort(([a], [b]) => a.localeCompare(b, 'en'));
  assert.equal(rijen.length, 140);
  // Vastgelegd vóór de herschikking op f47812d1f; omvat alle velden en teksten.
  assert.equal(crypto.createHash('sha256').update(JSON.stringify(rijen)).digest('hex'),
    '87882c1c5a24617f546b265f2adfd69a7550619dbb20a6be189adbe137af7503');
  for (const [route, contract] of rijen.filter(([p]) => p.startsWith('POST /api/foundation/school/'))) {
    assert.deepEqual(contract.toegang, { klasse: 'OBJECT_SCOPED', objectVeld: 'schoolCode' }, route);
    assert.equal(contract.stand, 'PROTECTED');
    assert.match(contract.afgetekend.door, /niet door een mens nagelezen/);
  }
  assert.match(c['POST /api/foundation/school/aandacht'].bewijs.gemeten, /GEEN uitspraak/);
  assert.match(c['POST /api/foundation/school/bijdrage/maak'].bewijs.gemeten, /herhaald: true/);
});
