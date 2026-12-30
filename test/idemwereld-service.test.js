/* De serviceproef moet een bestaand dossier van de gemeten actor lezen.
   Het bestaande voorwerkkanaal maakt dit langs de gewone route, vóór de
   herhaalmeting. Deze gerichte proef vervangt geen volledige registerronde. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { voorzieningVoor } = require('../scripts/lib/idemwereld');
const { draaiIdemproef } = require('../scripts/lib/idemproef');
const { startServer, stopNet } = require('./helper');
const staatlog = require('../server/staatlog');
const PAD = '/api/service/zaak';
const voorziening = () => {
  const fn = voorzieningVoor(PAD);
  assert.equal(typeof fn, 'function', 'De servicelezing moet een eigen dossier voorbereiden.');
  return fn;
};

test('servicevoorwerk gebruikt de gemeten pas en uitsluitend een bevestigd dossier-ID', async () => {
  const fn = voorziening(), gezien = [];
  const ctx = { rol: 'lid-lifestyle', tokenVoor: rol => rol === 'lid-lifestyle' ? 'eigen-token' : 'verkeerd',
    post: async (...args) => { gezien.push(args); return { status: 200, data: { ok: true, zaak: { id: 'SUP-EIGEN' } } }; } };
  assert.deepEqual(await fn(ctx), { id: 'SUP-EIGEN' });
  assert.equal(gezien[0][0], '/api/service/open');
  assert.equal(gezien[0][2], 'eigen-token');
  assert.equal(gezien[0][1].melder, undefined);
  for (const r of [null, { status: 403, data: { ok: true, zaak: { id: 'SUP-NEP' } } },
    { status: 200, data: { error: 'geweigerd', zaak: { id: 'SUP-NEP' } } },
    { status: 200, data: { ok: false, zaak: { id: 'SUP-NEP' } } },
    { status: 200, data: { ok: true, zaak: { id: '' } } },
    { status: 200, data: { ok: true, zaak: { id: 17 } } }]) {
    const uit = await fn({ ...ctx, post: async () => r });
    assert.equal(typeof uit.fout, 'string', 'Onbevestigd voorwerk mag geen meetbaar dossier beloven.');
    assert.equal(uit.id, undefined);
  }
  let calls = 0;
  assert.ok((await fn({ tokenVoor: () => null, post: async () => { calls++; } })).fout);
  assert.equal(calls, 0, 'Geen opbouw zonder actorsessie.');
});

test('de echte herhaalproef leest het voorbereide dossier zonder servicewijziging', async () => {
  voorziening();
  const srv = await startServer({ env: { RTG_STAATLOG: '2', SMTP_URL: '',
    BANK_OPDRACHT_RONDE_MS: '86400000', BANK_RONDE_MS: '86400000', RTG_COMMERCIE_RONDE_MS: '86400000' } });
  const gezien = [];
  const post = async (pad, body, token, koppen = {}) => {
    const r = await fetch(srv.base + pad, { method: 'POST', headers: {
      'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}), ...koppen
    }, body: JSON.stringify(body || {}) });
    const uit = { status: r.status, data: await r.json(), staat: staatlog.lees(r.headers.get('x-rtg-staat')) };
    gezien.push({ pad, body, ...uit });
    return uit;
  };
  try {
    const registreer = async n => (await post('/api/auth/register', { name: 'Proef ' + n,
      email: 'idem-service-' + n + '@voorbeeld.test', password: 'geheim123',
      geboortedatum: '1990-01-01', pasApp: 'rtg' })).data.token;
    const eigen = await registreer('eigen'), ander = await registreer('ander');
    assert.ok(eigen && ander);
    let vorige = (await post('/api/service/mijn', {}, eigen)).staat;
    const voorwerk = vorige;
    const uit = await draaiIdemproef({ post, routes: [{ methode: 'POST', pad: PAD, rol: 'member' }],
      tokenVoor: () => eigen, rolVoor: () => 'member', lijfVoor: () => ({ id: 'bestaat-niet' }),
      voorzieningVoor, metenZonderSleutel: true,
      herijk: r => { vorige = r.staat; },
      staatVan: r => { const delta = staatlog.verschil(vorige, r.staat); vorige = r.staat; return delta; } });
    const rij = uit.perRoute['POST ' + PAD];
    assert.equal(rij.voorziening.stand, 'gelukt');
    assert.deepEqual(rij.statussen, [200, 200, 200]);
    const opbouw = gezien.find(r => r.pad === '/api/service/open');
    assert.ok(opbouw.data.zaak.id);
    assert.ok(Object.hasOwn(staatlog.verschil(voorwerk, opbouw.staat), 'serviceZaken'),
      'Het meetpunt moet de echte dossieropbouw eerst zien.');
    const lezingen = gezien.filter(r => r.pad === PAD && r.status === 200);
    assert.ok(lezingen.length >= 5, 'Ook de twee lezingen zonder sleutel moeten slagen.');
    for (const r of lezingen) {
      assert.equal(r.data.zaak.id, opbouw.data.zaak.id);
      assert.equal(Object.hasOwn(staatlog.verschil(opbouw.staat, r.staat), 'serviceZaken'), false,
        'Herhaalde lezing mag de gemeten servicecollectie niet veranderen.');
    }
    assert.equal((await post(PAD, { id: opbouw.data.zaak.id }, ander)).status, 404);
  } finally { await stopNet(srv.child); }
});
