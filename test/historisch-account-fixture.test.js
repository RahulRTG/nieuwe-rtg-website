/* Echte tijdelijke SQLite-opslag, accountkluis en verse workers. Dit toetst
   uitsluitend de historische testfixture: normale verse seed vóór accounts,
   behoud van bestaande bron en weigering zonder reparatie. Geen HTTP-, Pay-,
   PG- of historische volledigheidsclaim. WAL-proeven houden een echte writer
   open. Eén gecontroleerde onderbreking plaatst een echte SQLite-commit tijdens
   de bestandscontrole; geen opslagdouble en geen algemene concurrencyclaim. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createHash } = require('node:crypto');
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
    if (fs.lstatSync(pad).isDirectory()) uit[naam] = bytes(pad);
    else {
      const inhoud = fs.readFileSync(pad);
      uit[naam] = { bytes: inhoud.length, sha256: createHash('sha256').update(inhoud).digest('hex') };
    }
  }
  return uit;
}
function kind(map, rol, encKey = '', email = 'eerste@example.test', extraEnv = {}) {
  const r = spawnSync(process.execPath, [__filename, KIND, rol, email], {
    cwd: ROOT, encoding: 'utf8', timeout: 30000, maxBuffer: 1024 * 1024,
    env: { ...process.env, RTG_DATA_DIR: map, RTG_STORE: 'sqlite', NODE_ENV: 'test',
      DATABASE_URL: '', PG_URL: '', REDIS_URL: '', RTG_ENC_KEY: encKey,
      RTG_MAGNAAT_TEST: '1', RTG_KLOK: '', RTG_ROL: '', RTG_VERRAAD: '', RTG_VERRAAD_DOEL: '',
      NODE_NO_WARNINGS: '1', RTG_SQLITE_VOLLEDIG_MS: '0', RTG_POLL_MS: '60000',
      TX_LEDGER_SQLITE: '1', TX_VEEG_MS: '3600000', ...extraEnv }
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
  if (rol === 'poging') {
    try { return { account: historischAccount(process.env.RTG_DATA_DIR, invoer(email), { pogingen: Number(process.env.FIXTURE_POGINGEN || 1) }) }; }
    catch (e) { return { fout: e.message }; }
  }
  if (rol === 'wijzig-bron') {
    wijzigKv(process.env.RTG_DATA_DIR, kv => {
      kv.exec('BEGIN IMMEDIATE');
      kv.exec("UPDATE meta SET v=v+1 WHERE k='ver'");
      const ver = kv.prepare("SELECT v FROM meta WHERE k='ver'").get().v;
      kv.prepare('INSERT OR REPLACE INTO kv(key,val,ver,deleted) VALUES(?,?,?,0)').run('fixtureWijziging', '{"actueel":true}', ver);
      kv.exec('COMMIT');
      kv.exec('PRAGMA wal_checkpoint(TRUNCATE)');
    });
    return { gewijzigd: true };
  }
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

  test('Historisch account: onleesbare actuele WAL weigert en laat alle gedeelde bronbestanden bytegelijk', t => {
    const map = plek(t);
    historischAccount(map, invoer('eerste@example.test'), { encKey: '' });
    const store = path.join(map, 'store.db'), main = fs.readFileSync(store);
    const writer = new DatabaseSync(store);
    try {
      writer.exec('PRAGMA journal_mode=WAL; PRAGMA wal_autocheckpoint=0');
      writer.prepare("UPDATE kv SET val=? WHERE key='suppliers'").run('onleesbaar uitsluitend in WAL');
      assert.deepEqual(fs.readFileSync(store), main, 'de oudere hoofdstore bleef geldig en ongewijzigd');
      assert.ok(fs.statSync(store + '-wal').size > 32, 'de nieuwe commit staat in WAL');
      const voor = bytes(map);
      assert.throws(() => historischAccount(map, invoer('mag-niet@example.test'), { encKey: '' }), /SQLite-bron vereist herstel/);
      assert.deepEqual(bytes(map), voor, 'ook de bestaande WAL en SHM blijven bytegelijk');
      assert.equal(writer.prepare("SELECT val FROM kv WHERE key='suppliers'").get().val, 'onleesbaar uitsluitend in WAL');
    } finally { writer.close(); }
  });

  test('Historisch account: actuele geldige WAL telt mee terwijl de oudere hoofdstore onleesbaar is', t => {
    const map = plek(t);
    const eerste = historischAccount(map, invoer('eerste@example.test'), { encKey: '' });
    let geldig;
    wijzigKv(map, kv => {
      geldig = kv.prepare("SELECT val FROM kv WHERE key='suppliers'").get().val;
      kv.prepare("UPDATE kv SET val=? WHERE key='suppliers'").run('onleesbaar in de oudere hoofdstore');
    });
    const store = path.join(map, 'store.db'), main = fs.readFileSync(store);
    const writer = new DatabaseSync(store);
    try {
      writer.exec('PRAGMA journal_mode=WAL; PRAGMA wal_autocheckpoint=0');
      writer.prepare("UPDATE kv SET val=? WHERE key='suppliers'").run(geldig);
      assert.deepEqual(fs.readFileSync(store), main, 'de correctie is nog niet gecheckpoint');
      assert.ok(fs.statSync(store + '-wal').size > 32);
      const voor = bytes(map);
      const tweede = historischAccount(map, invoer('tweede@example.test'), { encKey: '' });
      assert.notEqual(tweede.id, eerste.id);
      const na = bytes(map);
      for (const naam of ['store.db', 'store.db-wal', 'store.db-shm']) assert.deepEqual(na[naam], voor[naam], naam);
      assert.equal(writer.prepare("SELECT val FROM kv WHERE key='suppliers'").get().val, geldig);
    } finally { writer.close(); }
    assert.equal(kind(map, 'lees', '', 'tweede@example.test').state.invoices[0].id, HISTORIE.invoices[0].id);
  });

  for (const grens of ['tijdens-kopie', 'na-validatie']) test('Historisch account: echte broncommit ' + grens +
    ' weigert vóór accountaanmaak en behoudt de externe commit', t => {
    const map = plek(t), instrument = plek(t);
    historischAccount(map, invoer('eerste@example.test'), { encKey: '' });
    const voor = bytes(map), controle = path.join(instrument, 'na-writer.json');
    const preload = path.join(instrument, 'interleave.cjs');
    // Alleen schedulinginstrumentatie: beide wrappers gebruiken de echte fs-
    // operatie en veranderen geen resultaat. Een apart proces doet de echte
    // SQLite-commit; de helper zelf krijgt geen hook of verruimd contract.
    // De helper geeft de echte map door; os.tmpdir kan via een symlink lopen.
    const bron = path.join(fs.realpathSync(map), 'store.db');
    fs.writeFileSync(preload, `
      const fs = require('node:fs'), path = require('node:path');
      const { spawnSync } = require('node:child_process');
      const { createHash } = require('node:crypto');
      const bron = ${JSON.stringify(bron)};
      const grens = ${JSON.stringify(grens)};
      let gedaan = false;
      function wissel() {
        if (gedaan || fs.existsSync(${JSON.stringify(controle)})) return;
        gedaan = true;
        const r = spawnSync(process.execPath, [${JSON.stringify(__filename)}, ${JSON.stringify(KIND)}, 'wijzig-bron'], {
          cwd: ${JSON.stringify(ROOT)}, encoding: 'utf8', timeout: 10000,
          env: { ...process.env, NODE_OPTIONS: '' }
        });
        if (r.status !== 0) throw new Error('Echte writer faalde: ' + r.stderr + r.stdout);
        const stand = {};
        for (const naam of fs.readdirSync(path.dirname(bron)).sort()) {
          const b = fs.readFileSync(path.join(path.dirname(bron), naam));
          stand[naam] = { bytes: b.length, sha256: createHash('sha256').update(b).digest('hex') };
        }
        fs.writeFileSync(${JSON.stringify(controle)}, JSON.stringify(stand));
      }
      const lees = fs.readFileSync, wis = fs.rmSync;
      fs.readFileSync = function(p, ...args) {
        const r = lees.call(this, p, ...args);
        if (grens === 'tijdens-kopie' && String(p) === bron) wissel();
        return r;
      };
      fs.rmSync = function(p, ...args) {
        const r = wis.call(this, p, ...args);
        if (grens === 'na-validatie' && path.basename(String(p)).startsWith('rtg-historisch-leeskopie-')) wissel();
        return r;
      };
    `);
    const r = kind(map, 'poging', '', 'mag-niet@example.test', { NODE_OPTIONS: '--require=' + JSON.stringify(preload) });
    assert.ok(fs.existsSync(controle), 'de echte writer heeft de gekozen grens bereikt');
    assert.match(r.fout || '', /opslagbron veranderde tijdens de fixturecontrole/);
    assert.equal(r.account, undefined);
    const naWriter = JSON.parse(fs.readFileSync(controle, 'utf8'));
    assert.deepEqual(bytes(map), naWriter, 'na de externe commit schrijft de geweigerde helper niets');
    assert.deepEqual(naWriter['rtg.db'], voor['rtg.db'], 'geen accountmutatie');
    wijzigKv(map, kv => assert.deepEqual(JSON.parse(kv.prepare("SELECT val FROM kv WHERE key='fixtureWijziging'").get().val), { actueel: true }));
    const accounts = new DatabaseSync(path.join(map, 'rtg.db'), { readOnly: true });
    try { assert.equal(accounts.prepare('SELECT count(*) AS aantal FROM users').get().aantal, 1); }
    finally { accounts.close(); }

    // een draaiende server schrijft even en is dan klaar: een nieuwe poging op de verse stand lukt
    fs.rmSync(controle);
    const weer = kind(map, 'poging', '', 'mag-niet@example.test', { FIXTURE_POGINGEN: '2', NODE_OPTIONS: '--require=' + JSON.stringify(preload) });
    assert.ok(fs.existsSync(controle), 'de eerste poging botste opnieuw');
    assert.equal(weer.fout, undefined); assert.ok(weer.account.id);
  });
}
