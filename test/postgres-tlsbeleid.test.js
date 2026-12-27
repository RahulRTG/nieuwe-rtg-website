'use strict';
/* DE LIJN NAAR POSTGRESQL onder het TLS-beleid: `tlsbeleid` in de connection string.
   Echte handdrukken tegen een server die zich als PostgreSQL gedraagt; de ketencontrole
   zelf staat in postgres-transport.test.js. Draait in een kindproces, want alleen daar
   heeft de database een naam die niet van onszelf is (./lib/tls-kind.js). */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Pool, Client } = require('../server/pgwire');
const { keurOpslag } = require('../server/config/productie-opslag');
const { pgTlsServer } = require('./lib/pg-tls');
const { NOEMT_GROEP } = require('./lib/handdruk');
const { inKind } = require('./lib/tls-kind').vertrouwen(['localhost']);

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-pgbeleid-'));
test.after(() => fs.rmSync(TMP, { recursive: true, force: true }));
const huis = require('../server/lib/ca').maakCA({ dataDir: TMP, naam: 'RTG PostgreSQL Test CA' });
const CA = path.join(TMP, 'pg-ca.pem');
fs.writeFileSync(CA, huis.caCertPem);
const DB = 'db.toetsbedrijf.nl';
const blad = huis.geefUitServer({ names: [DB, 'localhost'] });

const HYBRIDE = { minVersion: 'TLSv1.3', ecdhCurve: 'X25519MLKEM768' };
const KLASSIEK = { minVersion: 'TLSv1.3', ecdhCurve: 'X25519' };
const OUD = { maxVersion: 'TLSv1.2' };

/* Elk geval is [toevoeging aan de URL, losse ssl-opties, host]. Terug komt per geval
   wat er is afgesproken, of de foutmelding. */
async function bel(server, gevallen, env) {
  const s = await pgTlsServer(blad.chainPem, blad.keyPem, server);
  try {
    return await inKind(async ({ poort, ca, db, gevallen }) => {
      const { Pool } = require('./server/pgwire'), { uitkomst } = require('./server/lib/tls-beleid'), uit = [];
      for (const [extra, ssl, host] of gevallen) {
        const p = new Pool({ max: 1, ssl: ssl || undefined, connectionString: 'postgresql://rtg@' + (host || db) + ':' + poort +
          '/rtg?sslmode=verify-full&sslrootcert=' + encodeURIComponent(ca) + extra });
        p.on('error', () => {});
        try { const c = await p.connect(); uit.push(uitkomst(c.sock)); c.release(); } catch (e) { uit.push(e.message); }
        await p.end();
      }
      return uit;
    }, { poort: s.port, ca: CA, db: DB, gevallen }, env);
  } finally { await s.sluit(); }
}
const GOED = { protocol: 'TLSv1.3', groep: NOEMT_GROEP ? 'X25519MLKEM768' : null, hybride: NOEMT_GROEP ? true : null };
const X25519 = { protocol: 'TLSv1.3', groep: 'X25519', hybride: false };

test('een database die hybride kan, krijgt hybride, en dan is er niets te melden', async () => {
  const { uit, regels } = await bel(HYBRIDE, [[''], ['&tlsbeleid=voorkeur'], ['&tlsbeleid=hybride'], ['&tlsbeleid=klassiek']]);
  assert.deepEqual(uit.slice(0, 3), [GOED, GOED, GOED]);
  assert.match(String(uit[3]), /handshake failure/i, 'klassiek is echt klassiek');
  assert.deepEqual(regels, []);
});

test('kan zij het niet, dan blijft zij bereikbaar met een melding, en onder hybride niet', async () => {
  const { uit, regels } = await bel(KLASSIEK, [[''], ['&tlsbeleid=klassiek'], ['', null, 'localhost'],
    ['&tlsbeleid=hybride'], ['&tlsbeleid=hybride', { ecdhCurve: 'X25519', minVersion: 'TLSv1.2' }], ['', { ecdhCurve: 'secp384r1' }]]);
  assert.deepEqual(uit.slice(0, 3), [X25519, X25519, X25519]);
  for (const i of [3, 4]) assert.match(uit[i], /pg: de server biedt geen hybride groep aan/, 'losse opties draaien het niet terug');
  assert.match(uit[5], /handshake failure/i, 'zonder die belofte bereikt een eigen groep de handdruk wel');
  assert.equal(regels.length, 1, regels.join('\n'));
  assert.match(regels[0], /PostgreSQL op db\.toetsbedrijf\.nl koos TLSv1\.3 met een klassieke sleuteluitwisseling \(X25519\)/);
});

test('TLS 1.2 komt er alleen in als de connection string dat zegt, en dan zonder oude suites', async () => {
  const terug = '&ssl_min_protocol_version=TLSv1.2';
  const { uit, regels } = await bel(OUD, [[''], ['&tlsbeleid=hybride'], [terug], ['', { minVersion: 'TLSv1.2' }]]);
  assert.match(uit[0], /pg: de server spreekt geen TLS 1\.3; alleen ssl_min_protocol_version=TLSv1\.2/);
  assert.match(uit[1], /geen hybride groep/);
  for (const i of [2, 3]) assert.deepEqual([uit[i].protocol, uit[i].hybride], ['TLSv1.2', false]);
  assert.match(regels.join('\n'), /koos TLSv1\.2 met een klassieke sleuteluitwisseling/);
  const cbc = await bel({ ...OUD, ciphers: 'ECDHE-ECDSA-AES256-SHA384' }, [[terug]]);
  assert.match(String(cbc.uit[0]), /handshake failure/i);
});

test('een Node zonder hybride groep belooft niets wat hij niet kan', async () => {
  const { uit } = await bel({}, [['&tlsbeleid=hybride'], ['']], { NODE_OPTIONS: '--require ' + path.join(__dirname, 'lib', 'node-zonder-mlkem.cjs') });
  assert.match(uit[0], /kent de groep X25519MLKEM768 niet/);
  assert.deepEqual(uit[1], X25519);
});

test('een onbekende of tegenstrijdige waarde is een fout, in de driver en bij de start', () => {
  const basis = '?sslmode=verify-full&sslrootcert=' + encodeURIComponent(CA);
  for (const [staart, reden] of [[basis + '&tlsbeleid=streng', /tlsbeleid="streng" bestaat niet/],
    [basis + '&ssl_min_protocol_version=TLSv1', /ssl_min_protocol_version="TLSv1" kan niet/],
    [basis + '&tlsbeleid=hybride&ssl_min_protocol_version=TLSv1.2', /tlsbeleid=hybride kan alleen over TLS 1\.3/],
    ['?tlsbeleid=hybride', /tlsbeleid=hybride kan alleen over TLS 1\.3/], ['?sslmode=disable&tlsbeleid=hybride', /tlsbeleid=hybride kan alleen over TLS 1\.3/]]) {
    const connectionString = 'postgresql://rtg@' + DB + '/rtg' + staart, fouten = [];
    assert.throws(() => new Pool({ connectionString }), reden);
    assert.throws(() => new Client({ connectionString }), reden);
    keurOpslag({ DATABASE_URL: connectionString }, fouten, []);
    assert.ok(fouten.some(f => reden.test(f)), fouten.join('; '));
  }
});
