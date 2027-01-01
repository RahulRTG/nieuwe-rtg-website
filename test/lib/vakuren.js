'use strict';
const assert = require('node:assert/strict');

async function zetVakuren(post, base, code, van, tot) {
  // De aansluitingen hieronder blijven exact gelijk. De echte manager biedt
  // die uren aan, ook wanneer morgen in het weekend valt; Move beslist niets.
  const roster = await post(base, '/api/supplier/roster', { code });
  assert.equal(roster.status, 200);
  const manager = (roster.data.staff || []).find(x => x.role === 'manager');
  assert.ok(manager, 'een echte manager voor ' + code);
  const login = await post(base, '/api/supplier/login', { code, staffId: manager.id, pin: '1234' });
  assert.equal(login.status, 200); assert.ok(login.data.token);
  const uren = await post(base, '/api/supplier/vak/uren-zet', {
    dagen: [true, true, true, true, true, true, true], van, tot, capaciteit: 1
  }, login.data.token);
  assert.equal(uren.status, 200);
  assert.equal(uren.data.uren.van, van); assert.equal(uren.data.uren.tot, tot);
}

module.exports = { zetVakuren };
