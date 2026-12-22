'use strict';
/* NAAR BUITEN: elke plek die zelf TLS spreekt, belt onder het profiel `extern` van
   server/lib/tls-beleid.js. De bellers staan in ./lib/tls-bellers.js en bellen echte
   servers; de toets kijkt wie er doorkomt en wie het meldt. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { EXTERN, naam } = require('./lib/tls-bellers');
const { overkant } = require('./lib/tls-overkant');
const { ec, rsa, inKind } = require('./lib/tls-kind').vertrouwen(Object.keys(EXTERN).map(naam));

async function belAlle(tlsOpties, env) {
  const o = await overkant(tlsOpties);
  try {
    const { uit, regels } = await inKind(poorten => require('./test/lib/tls-bellers').belAlle(poorten), o.poorten, env);
    for (const k of Object.keys(uit)) uit[k].gemeld = regels.filter(r => r.includes('[tls] ' + naam(k) + ' ')).length;
    return uit;
  } finally { await o.sluit(); }
}

test('tegen een overkant die alleen hybride wil, komt iedereen door en is er niets te melden', async () => {
  const uit = await belAlle({ ...ec, minVersion: 'TLSv1.3', ecdhCurve: 'X25519MLKEM768' });
  for (const [k, r] of Object.entries(uit)) assert.deepEqual([k, r.ok, r.tekst, r.gemeld], [k, true, undefined, 0]);
});

test('een derde partij die het nog niet kan blijft bereikbaar, en elke beller meldt dat een keer', async () => {
  for (const [opties, protocol] of [[{ minVersion: 'TLSv1.3', ecdhCurve: 'X25519' }, 'TLSv1.3'],
    [{ maxVersion: 'TLSv1.2', ecdhCurve: 'prime256v1', ciphers: 'ECDHE-ECDSA-AES128-GCM-SHA256' }, 'TLSv1.2']]) {
    const uit = await belAlle({ ...ec, ...opties });
    for (const [k, r] of Object.entries(uit)) assert.deepEqual([k, r.ok, r.tekst, r.gemeld], [k, true, undefined, 1], protocol);
  }
});

test('zonder ECDHE of zonder AEAD komt er geen verbinding, bij geen enkele beller', async () => {
  /* Dit onderscheidt het beleid van de standaard van Node: die neemt beide aan. */
  for (const [cert, ciphers] of [[rsa, 'AES256-GCM-SHA384'], [ec, 'ECDHE-ECDSA-AES256-SHA384']]) {
    const uit = await belAlle({ ...cert, maxVersion: 'TLSv1.2', ciphers });
    for (const [k, r] of Object.entries(uit)) assert.equal(r.ok, false, k + ' nam ' + ciphers + ' aan');
  }
});

test('de instelling bereikt elke beller: klassiek is klassiek, en een onbekende waarde belt niet', async () => {
  const hybride = { ...ec, minVersion: 'TLSv1.3', ecdhCurve: 'X25519MLKEM768' };
  for (const [k, r] of Object.entries(await belAlle(hybride, { RTG_TLS_BELEID: 'klassiek' }))) assert.equal(r.ok, false, k);
  for (const [k, r] of Object.entries(await belAlle(hybride, { RTG_TLS_BELEID: 'streng' })))
    assert.deepEqual([k, r.ok, r.code || 'RTG_TLS_BELEID'], [k, false, 'RTG_TLS_BELEID'], r.tekst);
});
