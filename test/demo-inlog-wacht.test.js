'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const loginNaDemoherstart = require('./lib/login-na-demoherstart');

test('fixture wacht alleen op het inlopen van een demo-accountwijziging', async () => {
  let pogingen = 0;
  const goed = { status: 200, body: { token: 'synthetisch' } };
  const uit = await loginNaDemoherstart(async () => ++pogingen === 1
    ? { status: 401, body: { error: 'Uw account is tijdens het inloggen gewijzigd. Log opnieuw in.' } }
    : goed);
  assert.equal(pogingen, 2);
  assert.equal(uit, goed);
});

test('fixture verbergt geen verkeerde credentials, ingetrokken toegang of transportfout', async () => {
  for (const antwoord of [
    { status: 401, body: { error: 'Onjuiste inloggegevens.' } },
    { status: 401, body: { error: 'Sessie ingetrokken.' } },
    { status: 403, body: { error: 'Account uitgezet.' } },
    { status: 503, body: { error: 'Opslag niet gereed.' } }
  ]) {
    let pogingen = 0;
    assert.equal(await loginNaDemoherstart(async () => { pogingen++; return antwoord; }), antwoord);
    assert.equal(pogingen, 1);
  }
  const fout = new Error('verbinding verbroken');
  let pogingen = 0;
  await assert.rejects(loginNaDemoherstart(async () => { pogingen++; throw fout; }), e => e === fout);
  assert.equal(pogingen, 1);
});
