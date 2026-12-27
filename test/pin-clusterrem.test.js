/* DE GEDEELDE PINREM HEEFT EEN ECHTE SLEUTEL NODIG (server/kern/sociaal/pin-clusterrem.js).

   In Redis staan geen leden en geen adressen maar HMAC-afdrukken daarvan. Dat is
   alleen iets waard zolang de sleutel geheim is: zonder ingestelde sleutel viel hij
   terug op een vast woord uit de broncode, en dan zijn alle adressen gewoon na te
   rekenen.

   1. Productie zonder sleutel weigert, met de naam van wat er ontbreekt.
   2. Met een van beide sleutels, of buiten productie, werkt hij.
   3. Wat er werkelijk in een echte Redis komt, is niet met dat vaste woord na te
      rekenen.

   Draai los: node --test test/pin-clusterrem.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { spawn, spawnSync } = require('node:child_process');
const { vereist } = require('./infra');
const { vrijePoort } = require('./helper');
const { createClient } = require('../server/redis');
const maak = require('../server/kern/sociaal/pin-clusterrem');

const NAMEN = ['NODE_ENV', 'RTG_CLUSTER_KEY', 'RTG_SECRET_KEY', 'REDIS_URL', 'RTG_PIN_ENTERPRISE'];
async function met(env, werk) {
  const oud = Object.fromEntries(NAMEN.map(n => [n, process.env[n]]));
  const zet = (n, v) => { if (v === undefined) delete process.env[n]; else process.env[n] = v; };
  NAMEN.forEach(n => zet(n, env[n]));
  try { return await werk(); } finally { NAMEN.forEach(n => zet(n, oud[n])); }
}
const KEY = 'k'.repeat(64);

test('1. productie zonder sleutel: geen rem op een woord uit de broncode', async () => {
  for (const extra of [{}, { REDIS_URL: 'redis://127.0.0.1:1' }, { RTG_CLUSTER_KEY: '', RTG_SECRET_KEY: '' }])
    await met({ NODE_ENV: 'production', ...extra }, () =>
      assert.throws(() => maak({ crypto }), /PIN-rem heeft geen sleutel.*RTG_CLUSTER_KEY of RTG_SECRET_KEY/));
});

test('2. met een van beide sleutels, of buiten productie, werkt hij', async () => {
  for (const env of [{ NODE_ENV: 'production', RTG_CLUSTER_KEY: KEY }, { NODE_ENV: 'production', RTG_SECRET_KEY: KEY }, {}, { NODE_ENV: 'test' }])
    await met(env, async () => assert.deepEqual(await maak({ crypto }).voor({ actor: 'user-1', bron: '192.0.2.7' }), { ok: true, gedeeld: false }));
});

test('3. de afdrukken in Redis zijn niet na te rekenen met wat in de broncode staat', async (t) => {
  // Zonder redis-server is dit geen overgeslagen maar een gezakte toets: het bewijs gaat over een echte Redis.
  vereist('redis-server', spawnSync('sh', ['-c', 'command -v redis-server']).status === 0, 'redis-server is niet geinstalleerd', { RTG_EIS_INFRA: 'redis-server' });
  const poort = await vrijePoort(), url = 'redis://127.0.0.1:' + poort;
  const kind = spawn('redis-server', ['--bind', '127.0.0.1', '--port', String(poort), '--save', '', '--appendonly', 'no'], { stdio: ['ignore', 'pipe', 'ignore'] });
  t.after(() => kind.kill('SIGKILL'));
  await new Promise((klaar, mis) => { let uit = ''; const klok = setTimeout(() => mis(new Error('redis-server start niet: ' + uit)), 10000);
    kind.stdout.on('data', d => { uit += d; if (/Ready to accept connections/.test(uit)) { clearTimeout(klok); klaar(); } }); });
  const kijker = createClient({ url });
  kijker.on('error', () => {});
  await kijker.connect();
  t.after(() => kijker.disconnect());

  const afdruk = (sleutel, waarde) => crypto.createHmac('sha256', sleutel).update(waarde).digest('hex').slice(0, 32);
  const geheim = crypto.randomBytes(32).toString('hex');
  const proef = async (env) => {
    await met({ ...env, REDIS_URL: url }, async () => assert.deepEqual(await maak({ crypto }).voor({ actor: 'user-1', bron: '192.0.2.7' }), { ok: true, gedeeld: true }));
    const namen = (await kijker.scan('0', 'rtg:pin:*', 1000))[1].map(String).sort();
    for (const n of namen) await kijker.del(n);
    return namen;
  };
  const verwacht = (s) => ['rtg:pin:bron:' + afdruk(s, '192.0.2.7'), 'rtg:pin:lid:' + afdruk(s, 'user-1')];
  assert.deepEqual(await proef({ NODE_ENV: 'production', RTG_SECRET_KEY: geheim }), verwacht(geheim));
  // de tegenproef: zonder sleutel, buiten productie, zijn ze dat wel. Daarom weigert productie.
  assert.deepEqual(await proef({}), verwacht('rtg-pin-local-development'));
});
