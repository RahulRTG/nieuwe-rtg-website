'use strict';
/* DE NOODSERVER (server/nood.js), als het losse proces dat hij is. Hij staat bij een
   andere hoster en geeft alle API-verkeer door; deze toets kijkt of die lijn hybride
   is of er niet is, en of de noodserver dat dan zelf zegt. */
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const https = require('node:https');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { luister, sluit, NOEMT_GROEP } = require('./lib/handdruk');
const { vrijePoort, stopHard } = require('./helper');
const { ec, ca } = require('./lib/tls-kind').vertrouwen(['localhost']);

const NOOD = path.join(__dirname, '..', 'server', 'nood.js');
async function start(env) {
  const poort = await vrijePoort();
  const kind = spawn(process.execPath, [NOOD], { env: { PATH: process.env.PATH, NODE_EXTRA_CA_CERTS: ca, RTG_NOOD_POORT: String(poort), ...env } });
  let log = '', op;
  const klaar = new Promise(r => { op = r; });
  for (const s of [kind.stdout, kind.stderr]) s.on('data', d => { log += d; if (/luistert op poort/.test(log)) op(true); });
  kind.on('exit', code => op(code));
  const t = setTimeout(() => op('te laat'), 20000);
  const stand = await klaar; clearTimeout(t);
  return { stand, log: () => log, kind, basis: 'http://127.0.0.1:' + poort };
}
/* Een hoofdingang die teruggeeft wat hij kreeg. */
async function metHoofd(tls, werk) {
  const app = (q, a) => { let l = ''; q.on('data', d => { l += d; }); q.on('end', () => {
    if (q.url === '/api/health') return a.end('{}');
    a.writeHead(201, { 'content-type': 'application/json', 'x-hoofd': 'ja' });
    a.end(JSON.stringify({ methode: q.method, pad: q.url, token: q.headers.authorization, host: q.headers.host, lijf: l }));
  }); };
  const s = tls ? https.createServer({ ...ec, ...tls }, app) : http.createServer(app);
  s.on('tlsClientError', () => {});
  const poort = await luister(s, 'localhost');
  try { return await werk((tls ? 'https' : 'http') + '://localhost:' + poort, 'localhost:' + poort); } finally { await sluit(s); }
}
const stuur = basis => fetch(basis + '/api/login?x=1', { method: 'POST', headers: { authorization: 'Bearer lid' }, body: 'geheim' });
const gezond = async basis => (await fetch(basis + '/nood/health')).json();

test('over een hybride lijn gaat alles door, en de stand zegt wat er is afgesproken', async () => {
  await metHoofd({ minVersion: 'TLSv1.3', ecdhCurve: 'X25519MLKEM768' }, async (url, host) => {
    const n = await start({ RTG_HOOFD_URL: url });
    try {
      assert.equal(n.stand, true, n.log());
      const r = await stuur(n.basis);
      assert.deepEqual([r.status, r.headers.get('x-hoofd')], [201, 'ja']);
      assert.deepEqual(await r.json(), { methode: 'POST', pad: '/api/login?x=1', token: 'Bearer lid', host, lijf: 'geheim' });
      const g = await gezond(n.basis);
      assert.equal(g.hoofd, true);
      assert.deepEqual(g.lijn, { protocol: 'TLSv1.3', groep: NOEMT_GROEP ? 'X25519MLKEM768' : null, hybride: NOEMT_GROEP ? true : null });
    } finally { await stopHard(n.kind); }
  });
});

test('kan de hoofdingang niet hybride, dan gaat er niets door en staat de reden erbij', async () => {
  for (const tls of [{ ecdhCurve: 'X25519' }, { maxVersion: 'TLSv1.2' }]) await metHoofd(tls, async url => {
    const n = await start({ RTG_HOOFD_URL: url });
    try {
      const r = await stuur(n.basis);
      assert.equal(r.status, 503);
      assert.equal((await r.json()).nood, true);
      assert.equal((await fetch(n.basis + '/apps/app.html')).status, 200, 'de pagina’s blijven het doen');
      const g = await gezond(n.basis);
      assert.equal(g.hoofd, false);
      assert.match(g.reden, /geen TLS 1\.3 met een hybride groep.*RTG_TLS_INTERN_VOORKEUR/);
      assert.equal((n.log().match(/GEEN DOORGIFTE/g) || []).length, 1, 'een keer, en niet per verzoek:\n' + n.log());
    } finally { await stopHard(n.kind); }
  });
});

test('de uitgesproken uitzondering laat hem terugvallen, en dat is te zien', async () => {
  await metHoofd({ ecdhCurve: 'X25519' }, async url => {
    const n = await start({ RTG_HOOFD_URL: url, RTG_TLS_INTERN_VOORKEUR: 'localhost' });
    try {
      assert.equal((await stuur(n.basis)).status, 201);
      assert.deepEqual((await gezond(n.basis)).lijn, { protocol: 'TLSv1.3', groep: 'X25519', hybride: false });
      assert.match(n.log(), /RTG_TLS_INTERN_VOORKEUR: localhost mag terugvallen/);
      assert.match(n.log(), /localhost koos TLSv1\.3 met een klassieke sleuteluitwisseling \(X25519\)/);
    } finally { await stopHard(n.kind); }
  });
});

test('een hoofdingang die er niet is heet niet bereikbaar, en geen TLS-kwestie', async () => {
  const n = await start({ RTG_HOOFD_URL: 'https://localhost:1' });
  try {
    assert.match((await gezond(n.basis)).reden, /^niet bereikbaar \(ECONNREFUSED\)$/);
    assert.doesNotMatch(n.log(), /GEEN DOORGIFTE/);
    assert.match(n.log(), /de hoofdingang antwoordt nu niet/, 'dat staat er al bij de start');
  } finally { await stopHard(n.kind); }
});

test('onversleuteld alleen naar deze machine; anders start hij niet', async () => {
  await metHoofd(null, async url => {
    const n = await start({ RTG_HOOFD_URL: url, NODE_ENV: 'production' });
    try { assert.equal((await stuur(n.basis)).status, 201); assert.equal((await gezond(n.basis)).lijn.protocol, null); } finally { await stopHard(n.kind); }
  });
  for (const env of [{ RTG_HOOFD_URL: 'http://hoofd.toetsbedrijf.nl' }, { RTG_HOOFD_URL: 'http://10.0.0.4:3000', NODE_ENV: 'production' }]) {
    const n = await start(env);
    try { assert.equal(n.stand, 1, n.log()); assert.match(n.log(), /is onversleuteld; naar een andere machine/); } finally { await stopHard(n.kind); }
  }
});

test('een TLS-instelling die niet bestaat houdt hem tegen, en in productie ook een uitgezette certificaatcontrole', async () => {
  for (const [env, reden] of [[{ RTG_TLS_BELEID: 'streng' }, /RTG_TLS_BELEID="streng" bestaat niet/],
    [{ NODE_ENV: 'production', NODE_TLS_REJECT_UNAUTHORIZED: '0' }, /zet de certificaatcontrole uit voor het hele proces/]]) {
    const n = await start({ RTG_HOOFD_URL: 'https://localhost:1', ...env });
    try { assert.equal(n.stand, 1, n.log()); assert.match(n.log(), reden); } finally { await stopHard(n.kind); }
  }
});
