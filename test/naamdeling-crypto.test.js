'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
require('../public/shared/naamdeling');
const N = globalThis.RTGNaamdeling;
const kader = () => ({ id: 'toestemming-1', van: 'a', naar: 'b', toestel: 'b1', tot: new Date(Date.now() + 60000).toISOString() });
test('sociale naam: ECDH transport, niet-exporteerbare sleutel en afzonderlijk herstel', async () => {
  const a = await N.maak('a'), b = await N.maak('b'), c = kader();
  const e = await N.versleutel(a, b.publieke, c, 'Rahul Imran Ismail');
  assert.equal(await N.ontsleutel(b, a.publieke, c, e), 'Rahul Imran Ismail');
  assert.ok(!JSON.stringify(e).includes('Rahul'));
  await assert.rejects(crypto.subtle.exportKey('jwk', b.privateKey));
  const hersteld = await N.openHerstel('b', b.herstel, b.herstelcode);
  assert.equal(await N.ontsleutel(hersteld, a.publieke, c, e), 'Rahul Imran Ismail');
  await assert.rejects(crypto.subtle.exportKey('jwk', hersteld.privateKey));
  await assert.rejects(N.openHerstel('ander', b.herstel, b.herstelcode));
  await assert.rejects(N.openHerstel('b', b.herstel, a.herstelcode));
  assert.equal(Object.hasOwn(hersteld, 'herstelcode'), false);
});
test('ieder contextveld en beide toestelsleutels zijn gebonden aan de versleutelde naam', async () => {
  const a = await N.maak('a'), b = await N.maak('b'), ander = await N.maak('c'), c = kader();
  const e = await N.versleutel(a, b.publieke, c, 'Naam');
  for (const k of Object.keys(c)) await assert.rejects(N.ontsleutel(b, a.publieke, { ...c, [k]: c[k] + 'x' }, e));
  await assert.rejects(N.ontsleutel(ander, a.publieke, c, e));
  await assert.rejects(N.ontsleutel(b, ander.publieke, c, e));
  await assert.rejects(N.ontsleutel(b, a.publieke, c, { ...e, iv: 'A'.repeat(16) }));
  await assert.rejects(N.ontsleutel(b, a.publieke, { ...c, tot: '2000-01-01' }, e));
  await assert.rejects(N.versleutel(a, b.publieke, c, 'X'.repeat(101)));
});
