/* Echte tijdelijke SQLite-opslag, accountkluis en verse workers. Dit toetst
   uitsluitend de historische testfixture: normale verse seed vóór accounts,
   behoud van bestaande bron en weigering zonder reparatie. Geen HTTP-, Pay-,
   PG-, concurrentie- of historische volledigheidsclaim. Geen opslagmocks. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { DatabaseSync } = require('node:sqlite');
const historischAccount = require('./lib/historisch-account');
const ROOT = path.join(__dirname, '..');
const KIND = '--historisch-account-fixture-kind';
const KEY = 'fixture-opslag-sleutel-20261220';
const HISTORIE = { geboren: '1985-04-04', invoices: [{ id: 'HISTORISCH-ONVERANDERD',
  bijdrage: 78.65, status: 'open', maand: '2026-09' }], eigen: { behouden: true } };
const invoer = email => ({ email, name: 'Historische fixture', password: 'fixture-wachtwoord',
  tier: 'rtg', memberState: HISTORIE });

function plek(t, prefix = 'rtg-historisch-fixture-') {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  t.after(() => fs.rmSync(map, { recursive: true, force: true }));
  return map;
}
function bytes(map) {
  const uit = {};
  for (const naam of fs.readdirSync(map).sort()) {
    const pad = path.join(map, naam);
    uit[naam] = fs.lstatSync(pad).isDirectory() ? bytes(pad) : fs.readFileSync(pad).toString('base64');
  }
  return uit;
}
function kind(map, rol, encKey = '', email = 'eerste@example.test') {
  const r = spawnSync(process.execPath, [__filename, KIND, rol, email], {
    cwd: ROOT, encoding: 'utf8', timeout: 30000, maxBuffer: 1024 * 1024,
    env: { ...process.env, RTG_DATA_DIR: map, RTG_STORE: 'sqlite', NODE_ENV: 'test',
      DATABASE_URL: '', PG_URL: '', REDIS_URL: '', RTG_ENC_KEY: encKey,
      RTG_MAGNAAT_TEST: '1', RTG_KLOK: '', RTG_ROL: '', RTG_VERRAAD: '', RTG_VERRAAD_DOEL: '',
      NODE_NO_WARNINGS: '1', RTG_SQLITE_VOLLEDIG_MS: '0', RTG_POLL_MS: '60000',
      TX_LEDGER_SQLITE: '1', TX_VEEG_MS: '3600000' }
  });
  assert.equal(r.status, 0, 'fixtureworker faalde:\n' + r.stderr + r.stdout);
  const regel = r.stdout.split('\n').find(s => s.startsWith('UIT='));
  assert.ok(regel, r.stdout);
  return JSON.parse(regel.slice(4));
}
function wijzigKv(map, werk) {
  const kv = new DatabaseSync(path.join(map, 'store.db'));
  try { werk(kv); } finally { kv.close(); }
}
async function kindWerk(rol, email) {
  if (rol === 'aanmaken-geerfd') return historischAccount(process.env.RTG_DATA_DIR, invoer(email));
  if (rol === 'alleen-account') {
    const accounts = require('../server/accounts'); accounts.init();
    const u = accounts.createUserSync({ email, realName: 'Bestaand', tier: 'rtg', password: 'fixture-wachtwoord' });
    accounts.checkpoint();
    return { id: u.id };
  }
  const opslag = require('../server/db');
  opslag.load();
  if (rol === 'verrijk') {
    opslag.db.data.facturen = [{ id: 'F-BESTAAND', nummer: 'RTG-2026-73', ref: 'BESTAANDE-BOEKING' }];
    opslag.db.data.factuurTeller = 73;
    opslag.db.data.fixtureEigen = { nooit: 'overschrijven' };
    opslag.db.data.fixtureGewist = { was: 'aanwezig' };
    opslag.save();
    opslag.save.audit.open('securityLog').append(() => ({ bron: 'bestaande-fixture-audit' }));
    delete opslag.db.data.fixtureGewist; opslag.save();
    assert.equal(opslag.checkpointSqlite(), true);
    return { bewaard: true };
  }
  const accounts = require('../server/accounts'); accounts.init();
  const u = accounts.findByLogin(email);
  assert.ok(u, 'het oorspronkelijke loginadres blijft bestaan');
  const gelezen = { id: u.id, tier: u.tier,
    wachtwoord: await accounts.verifyPassword('fixture-wachtwoord', u.password_hash),
    state: accounts.getMemberState(u.id), namen: Object.keys(opslag.db.data).sort(),
    facturen: opslag.db.data.facturen, teller: opslag.db.data.factuurTeller,
    eigen: opslag.db.data.fixtureEigen, gewist: !Object.hasOwn(opslag.db.data, 'fixtureGewist'),
    audit: opslag.db.data.securityLog };
  if (rol === 'herstart') {
    assert.equal(opslag.opslagKlaar(), false, 'een fixture-account is nog geen gereedheidsbewijs');
    await opslag.startSqliteSync();
    gelezen.klaar = opslag.opslagKlaar();
    await opslag.flushBijAfsluiten();
  }
  accounts.checkpoint();
  return gelezen;
}

if (process.argv[2] === KIND) {
  kindWerk(process.argv[3], process.argv[4]).then(r => { console.log('UIT=' + JSON.stringify(r)); process.exit(0); })
    .catch(e => { console.error(e.stack); process.exit(1); });
} else {
  for (const encKey of ['', KEY]) test('Historisch account: verse ' + (encKey ? 'versleutelde' : 'onversleutelde') +
    ' fixture start via de normale opslag en blijft na herstart leesbaar', t => {
    const map = plek(t);
    const eerste = encKey ? kind(map, 'aanmaken-geerfd', encKey)
      : historischAccount(map, invoer('eerste@example.test'), { encKey });
    assert.ok(fs.statSync(path.join(map, 'store.db')).size > 0);
    assert.ok(fs.statSync(path.join(map, 'rtg.db')).size > 0);
    for (let ronde = 0; ronde < 2; ronde++) {
      const r = kind(map, 'herstart', encKey);
      assert.equal(r.id, eerste.id); assert.equal(r.tier, 'rtg');
      assert.equal(r.wachtwoord, true); assert.equal(r.klaar, true);
      assert.ok(r.namen.includes('suppliers'), 'de bestaande volledige seed is geladen');
      for (const [k, v] of Object.entries(HISTORIE)) assert.deepEqual(r.state[k], v);
    }
  });

  test('Historisch account: toevoegen behoudt native bronbytes, audit, grafsteen en het oude account', t => {
    const map = plek(t), eerste = historischAccount(map, invoer('eerste@example.test'), { encKey: KEY });
    kind(map, 'verrijk', KEY);
    const bron = fs.readFileSync(path.join(map, 'store.db'));
    const tweede = historischAccount(map, invoer('tweede@example.test'), { encKey: KEY });
    assert.notEqual(tweede.id, eerste.id);
    assert.deepEqual(fs.readFileSync(path.join(map, 'store.db')), bron, 'geen save, hersleuteling of schemawijziging');
    const oud = kind(map, 'lees', KEY), nieuw = kind(map, 'lees', KEY, 'tweede@example.test');
    assert.equal(oud.id, eerste.id); assert.equal(nieuw.id, tweede.id);
    assert.equal(oud.wachtwoord, true); assert.equal(nieuw.wachtwoord, true);
    assert.deepEqual(oud.state, nieuw.state, 'dezelfde fixture-inhoud met afzonderlijke accountidentiteiten');
    assert.deepEqual(oud.state.invoices, HISTORIE.invoices);
    assert.deepEqual(oud.facturen, [{ id: 'F-BESTAAND', nummer: 'RTG-2026-73', ref: 'BESTAANDE-BOEKING' }]);
    assert.equal(oud.teller, 73); assert.deepEqual(oud.eigen, { nooit: 'overschrijven' });
    assert.equal(oud.gewist, true);
    assert.deepEqual(oud.audit, [{ bron: 'bestaande-fixture-audit' }]);
  });

  const defecten = {
    'accounts zonder hoofdstore': map => kind(map, 'alleen-account'),
    'nul-byte store': map => fs.writeFileSync(path.join(map, 'store.db'), ''),
    'beschadigde store': map => fs.writeFileSync(path.join(map, 'store.db'), 'geen SQLite-bron'),
    'oud onvolledig schema': map => wijzigKv(map, kv => {
      kv.exec('CREATE TABLE kv(key TEXT PRIMARY KEY, val TEXT, ver INTEGER NOT NULL)');
      kv.prepare('INSERT INTO kv VALUES(?,?,?)').run('behouden', '{"oud":true}', 7);
    }),
    'onleesbare collectie': map => {
      historischAccount(map, invoer('eerste@example.test'), { encKey: '' });
      wijzigKv(map, kv => kv.prepare("UPDATE kv SET val=? WHERE key='suppliers'").run('kapotte JSON'));
    },
    'onleesbare auditrij': map => {
      historischAccount(map, invoer('eerste@example.test'), { encKey: '' }); kind(map, 'verrijk');
      wijzigKv(map, kv => kv.prepare('UPDATE audit_rij SET waarde=?').run('kapotte audit-JSON'));
    }
  };
  for (const [naam, maak] of Object.entries(defecten)) test('Historisch account: ' + naam +
    ' weigert zonder accountaanmaak, seed of migratie', t => {
    const map = plek(t); maak(map); const voor = bytes(map);
    assert.throws(() => historischAccount(map, invoer('mag-niet@example.test'), { encKey: '' }), /SQLite-bron vereist herstel/);
    assert.deepEqual(bytes(map), voor, 'alle oorspronkelijke bestanden blijven bytegelijk; niets toegevoegd');
  });

  for (const encKey of ['', 'andere-fixturesleutel']) test('Historisch account: ' + (encKey ? 'verkeerde' : 'ontbrekende') +
    ' opslagsleutel weigert zonder bestaande bytes te herschrijven', t => {
    const map = plek(t);
    historischAccount(map, invoer('eerste@example.test'), { encKey: KEY });
    const voor = bytes(map);
    assert.throws(() => historischAccount(map, invoer('mag-niet@example.test'), { encKey }), /SQLite-bron vereist herstel/);
    assert.deepEqual(bytes(map), voor);
    assert.equal(kind(map, 'lees', KEY).state.invoices[0].id, HISTORIE.invoices[0].id);
  });

  test('Historisch account: de beperking tot een expliciete RTG-testmap blijft gelden', t => {
    const map = plek(t, 'geen-rtg-fixture-');
    assert.throws(() => historischAccount(map, invoer('mag-niet@example.test')), /alleen een expliciete RTG-testmap/);
    assert.deepEqual(fs.readdirSync(map), []);
  });
}
