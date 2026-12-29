'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { kas13Weken } = require('../server/kern/onderneming/kas')({ save() { throw new Error('lezing schrijft'); } });
const t = Date.parse('2026-12-12T12:00:00Z'), dag = 86400000;
const post = (totaal, dagenOver) => ({ totaal, dagenOver });
const bron = alle => ({ alle, posten: alle.slice(0, 50) });
test('een factuurvervaldag valt voor en na de middag in dezelfde week', () => {
  const { dagenOver } = require('../server/kern/onderneming/ouderdom');
  for (const uur of ['00:01', '10:00', '23:59']) {
    const nu = Date.parse('2026-12-12T' + uur + ':00+01:00'); // de factuur rekent in Nederlandse dagen
    assert.equal(dagenOver({ vervaldatum: '2026-12-26' }, nu), -14);
    assert.equal(dagenOver({ vervaldatum: '2026-12-12' }, nu), 0);
    assert.equal(dagenOver({ vervaldatum: '2026-02-31' }, nu), null);
  }
  assert.equal(dagenOver({ vervaldatum: '2026-12-12' }, Date.parse('2026-12-12T23:30:00Z')), 1, 'na middernacht hier is hij een dag te laat, ook al is het in UTC nog de twaalfde');
});
test('dertien weken tellen elke vervaldatum eenmaal, onzeker geld apart en btw slechts eenmaal', () => {
  const deb = bron([post(7, -7), post(8, -8), post(91, -91), post(92, -92), post(1000, 1), post(2000, null)]);
  const cred = bron([post(5, 2), post(11, -7), post(13, -8)]);
  const k = kas13Weken({}, deb, cred, { btw: { afTeDragen: 3 } }, t);
  assert.equal(k.weken.length, 13); assert.equal(k.stand, null);
  assert.deepEqual(k.weken.slice(0, 2).map(w => [w.inkomend, w.uitgaand, w.btwReservering, w.beweging]), [[7,16,3,-12],[8,13,0,-5]]);
  assert.equal(k.weken[12].inkomend, 91);
  assert.equal(k.weken.reduce((n,w) => n+w.beweging, 0), k.beweging);
  assert.equal(k.weken.reduce((n,w) => n+w.btwReservering, 0), 3);
  assert.equal(k.onzeker.bedrag, 1000);
  assert.equal(k.weken.every(w => w.eindSaldo === null), true);
});
test('hele bron telt mee, ook voorbij vijftig schermregels; saldo moet geldig en actueel zijn', () => {
  const deb = bron(Array.from({ length: 60 }, () => post(10, -14))), cred = bron([]);
  const neem = at => kas13Weken({ kasSaldo: { bedrag: 100, at } }, deb, cred, null, t);
  const k = neem(new Date(t).toISOString());
  assert.equal(k.weken[1].inkomend, 600); assert.equal(k.weken[1].eindSaldo, 700);
  assert.equal(k.belastingGemeten, false);
  for (const at of [undefined, null, 123, 'onbekend', new Date(t+dag).toISOString(), new Date(t-32*dag).toISOString()]) {
    const oud = neem(at); assert.equal(oud.stand, null); assert.equal(oud.saldoActueel, false);
    assert.equal(oud.weken.every(w => w.eindSaldo === null), true);
  }
  assert.equal(kas13Weken({}, null, cred, null, t), null);
  assert.equal(kas13Weken({}, deb, null, null, t), null);
});
