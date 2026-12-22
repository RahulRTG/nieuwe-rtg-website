'use strict';
/* TUSSEN EIGEN MACHINES: de ankerpost, de anker-sink en de motor. Beide kanten zijn
   van RTG, dus hier geldt het profiel `intern` van server/lib/tls-beleid.js: een
   hybride sleuteluitwisseling of geen verbinding. De noodserver heeft een eigen toets
   (nood.test.js). */
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { INTERN, naam } = require('./lib/tls-bellers');
const { overkant } = require('./lib/tls-overkant');
const { luister, sluit } = require('./lib/handdruk');
const { ec, inKind } = require('./lib/tls-kind').vertrouwen(Object.keys(INTERN).map(naam));

const KLASSIEK = [{ minVersion: 'TLSv1.3', ecdhCurve: 'X25519:prime256v1:secp384r1' }, { maxVersion: 'TLSv1.2' }];
async function belAlle(tlsOpties, env) {
  const o = await overkant({ ...ec, ...tlsOpties });
  try {
    return await inKind(poorten => { const b = require('./test/lib/tls-bellers'); return b.belAlle(poorten, b.INTERN); }, o.poorten, env);
  } finally { await o.sluit(); }
}

test('elke eigen lijn komt hybride tot stand, en dan is er niets te melden', async () => {
  const { uit, regels } = await belAlle({ minVersion: 'TLSv1.3', ecdhCurve: 'X25519MLKEM768' });
  for (const [k, r] of Object.entries(uit)) assert.deepEqual([k, r.ok, r.tekst], [k, true, undefined]);
  assert.deepEqual(regels, []);
});

test('kan de eigen overkant het niet, dan is er geen verbinding, en elke beller zegt waarom', async () => {
  for (const tls of KLASSIEK) {
    const { uit } = await belAlle(tls);
    for (const [k, r] of Object.entries(uit)) {
      assert.equal(r.ok, false, k + ' viel terug op ' + JSON.stringify(tls));
      assert.match(r.tekst, /geen TLS 1\.3 met een hybride groep.*RTG_TLS_INTERN_VOORKEUR/, k);
    }
  }
});

test('alleen een met name genoemde host mag terugvallen, en dat staat in het log', async () => {
  const { uit, regels } = await belAlle(KLASSIEK[0], { RTG_TLS_INTERN_VOORKEUR: Object.keys(INTERN).filter(k => k !== 'sink').map(naam).join(',') });
  for (const [k, r] of Object.entries(uit)) assert.equal(r.ok, k !== 'sink', k + ' ' + r.tekst);
  for (const k of Object.keys(INTERN)) assert.equal(regels.filter(r => r.includes('[tls] ' + naam(k) + ' koos')).length, k === 'sink' ? 0 : 1, k);
});

test('de motor mag op het eigen netwerk zonder TLS, en nooit naar een openbaar adres', async () => {
  const gezien = [];
  const plat = http.createServer((q, a) => { gezien.push(q.headers.host + q.url); q.resume(); a.end('{"ok":true,"som":0}'); });
  const poort = await luister(plat);
  try {
    const { uit } = await inKind(async poort => {
      const S = './server/', uit = {}, wacht = ms => new Promise(r => setTimeout(r, ms));
      for (const host of ['motor', 'motor.toetsbedrijf.nl']) {
        const url = 'http://' + host + ':' + poort;
        Object.assign(process.env, { RTG_MOTOR_REKEN_URL: url, RTG_MOTOR_SHADOW: url, RTG_MAGNAAT_RUST: 'motor' });
        const geld = await require(S + 'kern/motorzekering')({ url, koppen: () => ({}), timeoutMs: 4000 }).verstuur('/geld', {});
        const spiegel = require(S + 'kern/pay/schaduw')();
        const schaduw = await spiegel.stand(0);
        spiegel.spiegel({ van: 'a', naar: 'b', centen: 1 });
        await wacht(400);                          // de spiegel stuurt elke 200 ms wat er ligt
        const reken = await require(S + 'kern/magnaat-motorklant')().markt({}).catch(e => ({ fout: e.message }));
        uit[host] = [geld.fout ? geld.fout.error : geld.http, schaduw.fout || schaduw.gelijk, reken.fout || reken.ok];
      }
      // en het anker alleen als de beheerder dat zelf heeft gezegd
      const post = () => require(S + 'lib/ankerpost').maakAnkerpost({ ankerdienst: { blok: () => ({ zegel: 'z' }) },
        omgeving: { RTG_ANKERPOST_URL: 'http://anker.local:' + poort } }).post();
      uit.anker = [(await post()).reden];
      process.env.RTG_ANKERPOST_ONVEILIG = '1';
      uit.anker.push((await post()).ok);
      return uit;
    }, poort);
    assert.deepEqual(uit.motor, [200, true, true]);
    for (const reden of uit['motor.toetsbedrijf.nl']) assert.match(String(reden), /motor\.toetsbedrijf\.nl:\d+ staat als http ingesteld/);
    assert.deepEqual(gezien.map(g => g.replace(/:\d+/, '')), ['motor/geld', 'motor/api/motor/status', 'motor/api/pay/boekbatch', 'motor/api/reken/magnaat/markt', 'anker.local/anker']);
    assert.match(uit.anker[0], /onversleuteld/);
    assert.equal(uit.anker[1], true);
  } finally { await sluit(plat); }
});
