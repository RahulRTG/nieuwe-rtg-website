'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const maakOpstartToegang = require('../server/db/opstarttoegang');

test('operationele opslag volgt de actuele verzoekstaat en begrenst elke afnemer', () => {
  const data = () => ({ suppliers: [], notifications: { 'user-1': [{ id: 'm1' }] },
    pushSubs: {}, pushSubsUser: {}, techniek: { functies: { 'dom-eigendomein': true } },
    geheim: { token: 'buiten-deze-poort' } });
  const db = { data: data() }, deuren = maakOpstartToegang(db);
  assert.equal(deuren.beschikbaar(), true);
  assert.deepEqual(deuren.meldingen('user-1'), [{ id: 'm1' }]);
  assert.equal(deuren.functiestaat(), db.data.techniek.functies);
  assert.deepEqual(Object.keys(deuren.demopersoneel).sort(), ['leveranciers', 'netwerk']);
  assert.deepEqual(Object.keys(deuren.push).sort(), ['voorLid', 'voorPas']);
  assert.equal(Object.isFrozen(deuren), true);
  assert.equal(Object.isFrozen(deuren.push), true);
  assert.equal(Object.isFrozen(deuren.demopersoneel), true);
  assert.equal(deuren.db, undefined);
  assert.equal(deuren.data, undefined);
  assert.equal(deuren.geheim, undefined);
  const oud = deuren.aanwezigheid('ZAAK');
  oud.man = 4;
  deuren.push.voorLid(1).push({ endpoint: 'eerste-verzoek' });
  const oudeData = db.data;
  db.data = data();
  assert.equal(deuren.aanwezigheid('ZAAK').man, 0, 'geen verwijzing naar de vorige verzoekstaat');
  assert.deepEqual(deuren.push.voorLid(1), []);
  assert.equal(oudeData.aanwezig.ZAAK.man, 4);
  assert.equal(oudeData.pushSubsUser[1][0].endpoint, 'eerste-verzoek');
  deuren.demopersoneel.leveranciers().push({ code: 'DEMO' });
  deuren.demopersoneel.netwerk().links.push({ a: 'A', b: 'B' });
  assert.equal(db.data.suppliers.length, 1);
  assert.equal(db.data.supplierNet.links.length, 1);
  assert.equal(oudeData.suppliers.length, 0);
});
