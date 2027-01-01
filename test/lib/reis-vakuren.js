/* Reisproeven bieden hun exacte aansluiting via de echte managerdeur aan.
   Geen aannames over weekdagen en geen omzeiling van boekbaarheid. */
'use strict';
const assert = require('node:assert/strict');
module.exports = async function zetVakuren(base, code, van, tot) {
  const post = async (pad, body, token) => {
    const r = await fetch(base + pad, { method: 'POST', headers: { 'Content-Type': 'application/json',
      ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body) });
    const uit = await r.json(); assert.equal(r.status, 200, pad + ': ' + JSON.stringify(uit)); return uit;
  };
  const rooster = await post('/api/supplier/roster', { code });
  const manager = rooster.staff.find(x => x.role === 'manager');
  assert.ok(manager, 'een echte manager voor ' + code);
  const login = await post('/api/supplier/login', { code, staffId: manager.id, pin: '1234' });
  assert.ok(login.token);
  const uit = await post('/api/supplier/vak/uren-zet', {
    dagen: [true, true, true, true, true, true, true], van, tot, capaciteit: 1
  }, login.token);
  assert.equal(uit.uren.van, van); assert.equal(uit.uren.tot, tot);
};
