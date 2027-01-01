'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const maak = require('../server/opzet/push');
for (const scope of [undefined, 'orders', 'travel', 'payroll', 'identiteit', 'metier', 'care', 'fluister', 'nieuw-domein']) {
  test('externe push bevat uitsluitend een neutraal signaal: ' + scope, () => {
    const uit = [];
    const k = maak({ webpush: { sendNotification(s, payload) { uit.push(JSON.parse(payload)); return Promise.resolve(); } },
      gebruikers: { lees: () => [{}] }, passen: { lees: () => [{}] } });
    const note = { scope, title: 'PRIVE-NAAM', body: 'PRIVE-REIS', tag: 'PRIVE-ID', id: 'PRIVE-ID', url: '/PRIVE-PAD' };
    k.sendPushToUser('1', note); k.sendPush('rtg', note);
    assert.equal(uit.length, 2);
    for (const payload of uit) {
      assert.doesNotMatch(JSON.stringify(payload), /PRIVE-|payroll|care|travel/);
      assert.deepEqual(Object.keys(payload).sort(), ['body', 'icon', 'title']);
    }
  });
}
