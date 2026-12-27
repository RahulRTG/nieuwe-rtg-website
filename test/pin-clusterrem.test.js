/* DE GEDEELDE PINREM HEEFT EEN ECHTE SLEUTEL NODIG (server/kern/sociaal/pin-clusterrem.js).

   In Redis staan geen leden en geen adressen maar HMAC-afdrukken daarvan. Dat is
   alleen iets waard zolang de sleutel geheim is: zonder ingestelde sleutel viel hij
   terug op een vast woord uit de broncode, en dan zijn alle adressen gewoon na te
   rekenen.

   1. Productie zonder sleutel weigert, met de naam van wat er ontbreekt.
   2. Met een van beide sleutels, of buiten productie, werkt hij.
   3. Wat er over de lijn naar Redis gaat, is niet met dat vaste woord na te
      rekenen.

   Draai los: node --test test/pin-clusterrem.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const net = require('node:net');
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

/* Een Redis die alleen opschrijft wat hij krijgt: dat is precies wat een dief van de
   opslag zou zien, en daar is geen echte server voor nodig. */
function luisteraar(t) {
  const namen = [], lijnen = [];
  const deur = net.createServer(lijn => {
    let rest = '';
    lijnen.push(lijn);
    lijn.on('error', () => {});
    lijn.on('data', stuk => {
      rest += stuk.toString('latin1');
      for (let m; (m = /^\*(\d+)\r\n/.exec(rest));) {
        const woorden = []; let p = m[0].length;
        while (woorden.length < Number(m[1])) {
          const kop = /^\$(\d+)\r\n/.exec(rest.slice(p));
          if (!kop || rest.length < p + kop[0].length + Number(kop[1]) + 2) return;
          p += kop[0].length; woorden.push(rest.slice(p, p + Number(kop[1]))); p += Number(kop[1]) + 2;
        }
        rest = rest.slice(p);
        const wat = woorden[0].toUpperCase();
        if (wat === 'EVAL') namen.push(...woorden.slice(3, 3 + Number(woorden[2])));
        lijn.write(wat === 'EVAL' ? ':1\r\n' : wat === 'GET' ? '$-1\r\n' : '+OK\r\n');
      }
    });
  });
  t.after(() => { deur.close(); lijnen.forEach(l => l.destroy()); });
  return new Promise(klaar => deur.listen(0, '127.0.0.1', () => klaar({ url: 'redis://127.0.0.1:' + deur.address().port, namen })));
}

test('3. de afdrukken in Redis zijn niet na te rekenen met wat in de broncode staat', async (t) => {
  const { url, namen } = await luisteraar(t);
  const afdruk = (sleutel, waarde) => crypto.createHmac('sha256', sleutel).update(waarde).digest('hex').slice(0, 32);
  const geheim = crypto.randomBytes(32).toString('hex');
  const proef = async (env) => {
    await met({ ...env, REDIS_URL: url }, async () => assert.deepEqual(await maak({ crypto }).voor({ actor: 'user-1', bron: '192.0.2.7' }), { ok: true, gedeeld: true }));
    return namen.splice(0).sort();
  };
  const verwacht = (s) => ['rtg:pin:bron:' + afdruk(s, '192.0.2.7'), 'rtg:pin:lid:' + afdruk(s, 'user-1')];
  assert.deepEqual(await proef({ NODE_ENV: 'production', RTG_SECRET_KEY: geheim }), verwacht(geheim));
  // de tegenproef: zonder sleutel, buiten productie, zijn ze dat wel. Daarom weigert productie.
  assert.deepEqual(await proef({}), verwacht('rtg-pin-local-development'));
});
