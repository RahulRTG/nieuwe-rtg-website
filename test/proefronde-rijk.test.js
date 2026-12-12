/* Domeinregistratie, geen nieuwe gedragsclassificatie. De historische
   bewijssterkte en aftekening blijven behouden; horeca is geen overheid. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const rijk = require('../server/lib/mutatiecontracten-proefronde-rijk');

test('rijk registreert alleen 25 overheidsroutes in de meegegeven bouwers', () => {
  function lees() {
    const uit = [];
    rijk({ gemerkt: (route, id) => uit.push({ route, id, sterkte: 'eigen' }),
      metSleutel: (route, id) => uit.push({ route, id, sterkte: 'platform' }) });
    return uit;
  }
  const een = lees(), twee = lees();
  assert.equal(een.length, 25);
  assert.equal(new Set(een.map(x => x.route)).size, 25);
  assert.deepEqual(een, twee);
  assert.equal(een.filter(x => x.sterkte === 'eigen').length, 3);
  assert.equal(een.filter(x => x.sterkte === 'platform').length, 22);
  for (const x of een) {
    assert.ok(x.route.startsWith('POST /api/overheid/'), x.route);
    assert.equal(x.id, x.route.slice('POST /api/'.length).replaceAll('/', '.'));
  }
  een[0].route = 'gewijzigd';
  assert.deepEqual(lees(), twee);
});

test('horeca blijft in de samenstelling en behoudt dezelfde bewijssterkte', () => {
  const c = require('../server/lib/mutatiecontracten-proefronde-lijst');
  const deur = c['POST /api/supplier/horeca/club/deur'];
  assert.equal(deur.mutatieId, 'supplier.horeca.club.deur');
  assert.equal(deur.stand, 'PROTECTED');
  assert.deepEqual(deur.toegang, { klasse: 'AUTHENTICATED' });
  assert.match(deur.bewijs.gemeten, /herhaald: true/);
  assert.match(deur.afgetekend.door, /niet door een mens nagelezen/);
});
