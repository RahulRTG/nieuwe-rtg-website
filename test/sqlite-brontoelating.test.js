/* Echte tijdelijke SQLite-bestanden en verse childworkers. Dit toetst uitsluitend
   lokale brontoelating, fysieke schrijfweigering en seedcommit/herlezing. Geen
   historische ledgerdekking, importmigratie, PG of crashgarantie. Eén aparte
   positieve HTTP-start gebruikt de bestaande volledige serverhelper.
   Alleen de twee seed-foutgevallen injecteren een fout: vóór echte COMMIT,
   respectievelijk via de bestaande schrijf-verloren-motor. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const { DatabaseSync } = require('node:sqlite');
const ROOT = path.join(__dirname, '..');
const KIND = '--sqlite-brontoelating-kind';
const CODE = 'SQLITE_BRON_HERSTEL_NODIG';
const REF = 'BRON-NATIVE-BOEKING';

function bestanden(map) {
  const uit = {};
  function lees(f, naam) {
    let s;
    try { s = fs.lstatSync(f); }
    catch (e) { if (e.code === 'ENOENT') return; throw e; }
    if (s.isSymbolicLink()) { uit[naam] = { link: fs.readlinkSync(f) }; return; }
    if (s.isDirectory()) {
      uit[naam] = { map: true };
      for (const n of fs.readdirSync(f).sort()) lees(path.join(f, n), path.join(naam, n));
      return;
    }
    try { uit[naam] = { sha: crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex') }; }
    catch (e) { uit[naam] = { fout: e.code, bytes: s.size, mode: s.mode }; }
  }
  lees(map, '.');
  return uit;
}
function omgeving(map) {
  return { ...process.env, RTG_DATA_DIR: map, RTG_STORE: 'sqlite', NODE_ENV: 'test',
    DATABASE_URL: '', PG_URL: '', REDIS_URL: '', RTG_ENC_KEY: '', RTG_DEMO: '0', RTG_MAGNAAT_TEST: '0',
    RTG_ROL: '', RTG_VERRAAD: '', RTG_VERRAAD_DOEL: '', NODE_NO_WARNINGS: '1',
    RTG_SQLITE_VOLLEDIG_MS: '5', RTG_POLL_MS: '60000', TX_LEDGER_SQLITE: '1',
    TX_VEEG_MS: '3600000' };
}
function kind(map, rol) {
  const r = spawnSync(process.execPath, [__filename, KIND, rol], {
    cwd: ROOT, env: omgeving(map), encoding: 'utf8', timeout: 20000, maxBuffer: 1024 * 1024
  });
  assert.equal(r.status, 0, 'brontoelating-worker faalde:\n' + r.stderr + r.stdout);
  return JSON.parse(r.stdout.trim().split('\n').at(-1));
}
function plek(t) {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-sqlite-bron-'));
  t.after(() => fs.rmSync(map, { recursive: true, force: true }));
  return map;
}
function kvFixture(map, payload, deleted = true) {
  const kv = new DatabaseSync(path.join(map, 'store.db'));
  try {
    kv.exec('CREATE TABLE kv(key TEXT PRIMARY KEY, val TEXT, ver INTEGER NOT NULL' +
      (deleted ? ', deleted INTEGER NOT NULL DEFAULT 0' : '') + ')');
    if (payload !== undefined) kv.prepare('INSERT INTO kv(key,val,ver) VALUES(?,?,?)').run('boekingen', payload, 7);
  } finally { kv.close(); }
}
async function kindWerk(rol) {
  if (rol === 'seed-verloren') process.env.RTG_VERRAAD = 'schrijf-verloren';
  const p = require('../server/db');
  const sqlite = require('../server/db/sqlite');
  const map = process.env.RTG_DATA_DIR;
  if (rol === 'maak-native') {
    // De echte bestaande schrijver levert native KV, een grafsteen en auditrijen.
    p.db.data = { __schema: 1, boekingen: [{ ref: REF, status: 'bevestigd' }],
      extra: { eigen: 'blijft' }, weg: ['gewist'], securityLog: [] };
    p.save();
    p.save.audit.open('securityLog').append(() => ({ bron: 'native-audit' }));
    delete p.db.data.weg; p.save();
    await p.flushBijAfsluiten();
    return { gemaakt: true };
  }
  if (rol === 'native-herlaad') {
    p.load();
    const audit = p.save.audit.open('securityLog');
    p.load();
    audit.append(() => ({ bron: 'na-herlaad' }));
    const gelezen = p.db.data.securityLog;
    await p.flushBijAfsluiten();
    return { audit: gelezen };
  }
  if (rol === 'goed') {
    p.load();
    const direct = p.opslagKlaar();
    const taak = p.startSqliteSync();
    assert.equal(typeof taak?.then, 'function');
    await taak;
    const klaar = p.opslagKlaar();
    const gelezen = { namen: Object.keys(p.db.data).sort(),
      boekingen: (p.db.data.boekingen || []).map(b => b.ref), extra: p.db.data.extra || null,
      gewist: !Object.hasOwn(p.db.data, 'weg'), audit: p.db.data.securityLog || null };
    await p.flushBijAfsluiten();
    return { direct, klaar, gelezen };
  }

  let oudeAudit = null;
  if (rol === 'herlaad') {
    p.load();
    oudeAudit = p.save.audit.open('securityLog');
    const kv = new DatabaseSync(path.join(map, 'store.db'));
    try { kv.prepare("UPDATE kv SET val=?,ver=ver+1 WHERE key='boekingen'").run('onleesbare-native-rij'); }
    finally { kv.close(); }
  } else p.db.data = { boekingen: [{ ref: 'VEROUDERDE-WERKKOPIE' }] };

  let injectie = 0;
  const exec = DatabaseSync.prototype.exec;
  if (rol === 'seed-commitfout') DatabaseSync.prototype.exec = function (sql) {
    if (sql === 'COMMIT' && this.prepare('SELECT key FROM kv LIMIT 1').get()) {
      injectie++;
      throw new Error('fixture: seed-COMMIT niet uitgevoerd');
    }
    return exec.call(this, sql);
  };
  if (rol === 'seed-verloren') require('../server/lib/verraadfase').zetVerkeerAan();
  let fout = null;
  try { p.load(); }
  catch (e) { fout = { code: e.code, tekst: e.message }; }
  finally { DatabaseSync.prototype.exec = exec; }
  const naLoad = { leeg: p.db.data === null, klaar: p.opslagKlaar() };
  if (rol === 'seed-verloren') {
    await p.flushBijAfsluiten();
    return { fout, naLoad, toegediend: require('../server/lib/verraad').telling()['schrijf-verloren'] };
  }
  const voor = bestanden(map);
  let collectieWerk = 0, geldWerk = 0, auditWerk = 0;
  const pogingen = {};
  async function probeer(naam, werk) {
    try { const r = await werk(); pogingen[naam] = { geweigerd: false, duurzaam: r?.duurzaam === true }; }
    catch (e) { pogingen[naam] = { geweigerd: true, code: e.code || null }; }
  }
  // Expliciete tegenfixture: zelfs als een latere interne caller weer RAM zet,
  // mag de geweigerde fysieke bron niet via een andere schrijver native worden.
  p.db.data = { boekingen: [{ ref: 'MAG-NIET-BEWAARD' }], paySaldi: {}, payBoekingen: [] };
  await probeer('save', () => p.save());
  await probeer('selectief', () => p.save.sleutels(['boekingen']));
  await probeer('duurzaam', () => p.saveDuurzaam());
  await probeer('collectie', () => p.bewerkCollectie('boekingen', x => { collectieWerk++; x.push({ ref: 'VERBODEN' }); }));
  await probeer('economie', () => p.economischeBoekingEenmaal({
    sleutel: 'pay-handeling:' + 'a'.repeat(64), afdruk: 'b'.repeat(64),
    collecties: ['paySaldi', 'payBoekingen'], identiteit: { domein: 'pay', van: 'a', naar: 'b',
      centen: 100, soort: 'test', ref: 'BRON-GELD' }
  }, () => { geldWerk++; return { ok: true }; }));
  await probeer('audit', () => p.save.audit.open('securityLog').append(() => { auditWerk++; return { bron: 'verboden' }; }));
  if (oudeAudit) await probeer('oudeAudit', () => oudeAudit.append(() => { auditWerk++; return { bron: 'oude-handle' }; }));
  await probeer('start', () => p.startSqliteSync());

  // Observeer het echte vangrailcallback; de timer is geen bewijs op zichzelf.
  let vangrail = false;
  const warn = console.warn;
  await new Promise((resolve, reject) => {
    const grens = setTimeout(() => reject(new Error('Geen uitgevoerde vangrailweigering gezien.')), 2000);
    console.warn = (...args) => {
      warn(...args);
      if (String(args[0]).includes('SQLite-vangrail mislukt')) {
        vangrail = true; clearTimeout(grens); resolve();
      }
    };
    sqlite.planVangrail();
  }).finally(() => { console.warn = warn; });
  await p.flushBijAfsluiten();
  const na = bestanden(map);
  // Een expliciete herlaadpoging beoordeelt opnieuw; geen latch als bewijs.
  let opnieuw = null;
  try { p.load(); } catch (e) { opnieuw = e.code; }
  return { fout, injectie, naLoad, pogingen, collectieWerk, geldWerk, auditWerk, vangrail,
    fysiekGelijk: JSON.stringify(voor) === JSON.stringify(na), opnieuw,
    einde: { leeg: p.db.data === null, klaar: p.opslagKlaar() } };
}

if (process.argv[2] === KIND) {
  kindWerk(process.argv[3]).then(r => { console.log(JSON.stringify(r)); process.exit(0); })
    .catch(e => { console.error(e.stack); process.exit(1); });
} else {
  function geweigerd(r) {
    assert.equal(r.fout?.code, CODE);
    assert.deepEqual(r.naLoad, { leeg: true, klaar: false }, 'ook de oude werkkopie moet weg');
    for (const [naam, uit] of Object.entries(r.pogingen))
      assert.equal(uit.geweigerd, true, naam + ' mag een geweigerde bron niet bewaren');
    assert.equal(r.collectieWerk, 0); assert.equal(r.geldWerk, 0); assert.equal(r.auditWerk, 0);
    assert.equal(r.vangrail, true, 'de echte uitgestelde schrijfpoging is gezien');
    assert.equal(r.fysiekGelijk, true, 'schrijvers en afsluiten veranderen de geweigerde bron niet');
    assert.equal(r.opnieuw, CODE);
    assert.deepEqual(r.einde, { leeg: true, klaar: false });
  }
  for (const ontbreekt of [false, true]) test('SQLite-bron: verse ' + (ontbreekt ? 'ontbrekende' : 'lege') + ' map commit seed vóór succesvolle load', t => {
    let map = plek(t);
    if (ontbreekt) map = path.join(map, 'nieuw');
    const eerste = kind(map, 'goed'), tweede = kind(map, 'goed');
    assert.equal(eerste.direct, false, 'ledgerstart blijft zijn eigen gereedheidsgrens');
    assert.equal(eerste.klaar, true); assert.equal(tweede.klaar, true);
    assert.ok(eerste.gelezen.namen.includes('trip'), 'echte seed is gecommit en herlezen');
    assert.deepEqual(tweede.gelezen, eerste.gelezen, 'de volgende worker leest dezelfde native bron');
  });
  test('SQLite-bron: echte servervolgorde bereikt ready vanuit een verse datamap', async t => {
    const map = plek(t);
    const { startServer, stopNet } = require('./helper');
    const server = await startServer({ env: { ...omgeving(map), RTG_AI_UIT: '1',
      RTG_EXTERNE_AI_UIT: '1', RTG_SQLITE_VOLLEDIG_MS: '0' } });
    try {
      const r = await fetch(server.base + '/api/ready');
      assert.equal(r.status, 200, 'normale pre-load modules mogen verse toelating niet onmogelijk maken');
    } finally { await stopNet(server.child); }
    assert.equal(kind(map, 'goed').klaar, true, 'ook de volgende worker kan de gecommitte bron laden');
  });
  test('SQLite-bron: volledige native KV, auditrijen en grafsteen blijven bruikbaar', t => {
    const map = plek(t); kind(map, 'maak-native');
    const r = kind(map, 'goed');
    assert.equal(r.klaar, true);
    assert.deepEqual(r.gelezen.boekingen, [REF]);
    assert.deepEqual(r.gelezen.extra, { eigen: 'blijft' });
    assert.equal(r.gelezen.gewist, true);
    assert.deepEqual(r.gelezen.audit, [{ bron: 'native-audit' }]);
    const kv = new DatabaseSync(path.join(map, 'store.db'));
    try { assert.equal(kv.prepare("SELECT deleted FROM kv WHERE key='weg'").get().deleted, 1); }
    finally { kv.close(); }
  });
  test('SQLite-bron: bestaande auditpoort blijft werken na geslaagde native herlaad', t => {
    const map = plek(t); kind(map, 'maak-native');
    const r = kind(map, 'native-herlaad');
    assert.deepEqual(r.audit.map(x => x.bron), ['na-herlaad', 'native-audit']);
    assert.deepEqual(kind(map, 'goed').gelezen.audit, r.audit, 'de hergebonden poort commit naar de huidige bron');
  });
  test('SQLite-bron: bestaande native schema-uitbreiding houdt de oorspronkelijke collectie', t => {
    const map = plek(t); kvFixture(map, JSON.stringify([{ ref: REF }]), false);
    const r = kind(map, 'goed');
    assert.equal(r.klaar, true); assert.deepEqual(r.gelezen.boekingen, [REF]);
  });
  test('SQLite-bron: alleen het lokale certificaat is nog een verse map; met iets ernaast niet meer', t => {
    const map = plek(t); fs.mkdirSync(path.join(map, 'tls', 'ca'), { recursive: true });
    const r = kind(map, 'goed'); assert.equal(r.klaar, true);
  });
  const bronnen = {
    'tls-met-iets-ernaast': map => { fs.mkdirSync(path.join(map, 'tls')); fs.writeFileSync(path.join(map, 'rtg.db'), 'x'); },
    'tls-is-bestand': map => fs.writeFileSync(path.join(map, 'tls'), 'x'),
    snapshot: map => fs.writeFileSync(path.join(map, 'db.json'), JSON.stringify({ boekingen: [{ ref: REF }] })),
    backup: map => {
      const dir = path.join(map, 'backups', '2026-12-01'); fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, 'db.json'), JSON.stringify({ boekingen: [{ ref: REF }] }));
    },
    ledger: map => {
      const g = new DatabaseSync(path.join(map, 'grootboek.db'));
      try { g.exec('CREATE TABLE tx_ledger(ref TEXT, data TEXT)');
        g.prepare('INSERT INTO tx_ledger VALUES(?,?)').run(REF, JSON.stringify({ ref: REF })); }
      finally { g.close(); }
    },
    'lege-store': map => fs.writeFileSync(path.join(map, 'store.db'), ''),
    'onderbroken-schema': map => kvFixture(map),
    'store-zonder-kv': map => {
      const kv = new DatabaseSync(path.join(map, 'store.db'));
      try { kv.exec('CREATE TABLE nog_geen_bron(x TEXT)'); } finally { kv.close(); }
    },
    'kapotte-store': map => fs.writeFileSync(path.join(map, 'store.db'), 'geen SQLite-bron'),
    'onleesbare-kv': map => kvFixture(map, 'geen JSON-collectie'),
    'store-is-map': map => fs.mkdirSync(path.join(map, 'store.db')),
    'gebroken-bronlink': map => fs.symlinkSync('ontbreekt.db', path.join(map, 'store.db')),
    'onderbroken-sidecar': map => fs.writeFileSync(path.join(map, 'store.db-wal'), 'restant'),
    'onbekende-import': map => fs.writeFileSync(path.join(map, 'oude-import.json'), '{}')
  };
  for (const [naam, maak] of Object.entries(bronnen)) test('SQLite-bron: ' + naam + ' wordt vóór publicatie geweigerd en niet witgeschreven', t => {
    const map = plek(t); maak(map); const voor = bestanden(map);
    geweigerd(kind(map, 'weiger'));
    assert.deepEqual(bestanden(map), voor, 'ook de laadpoging behoudt alle oorspronkelijke bronbytes');
    geweigerd(kind(map, 'weiger'));
    assert.deepEqual(bestanden(map), voor, 'een volgende worker krijgt geen kunstmatig native bron');
  });
  test('SQLite-bron: echte rollback vóór seed-COMMIT blijft leeg en vraagt herstel bij volgende worker', t => {
    const map = plek(t), r = kind(map, 'seed-commitfout');
    assert.equal(r.injectie, 1, 'fout is vóór de echte seedcommit geïnjecteerd');
    geweigerd(r);
    const kv = new DatabaseSync(path.join(map, 'store.db'));
    try { assert.deepEqual(kv.prepare('SELECT key FROM kv').all(), [], 'de echte transactie rolde terug'); }
    finally { kv.close(); }
    geweigerd(kind(map, 'weiger'));
  });
  test('SQLite-bron: verloren save is geen geslaagde verse load', t => {
    const map = plek(t), r = kind(map, 'seed-verloren');
    assert.equal(r.fout?.code, CODE);
    assert.deepEqual(r.naLoad, { leeg: true, klaar: false });
    assert.equal(r.toegediend, 1, 'de echte save heeft de verloren write ondergaan');
    assert.equal(fs.existsSync(path.join(map, 'store.db')), false, 'verloren save heeft geen bron gecreëerd');
    assert.equal(kind(map, 'goed').klaar, true, 'de aantoonbaar nog verse plek kan later werkelijk initialiseren');
  });
  test('SQLite-bron: mislukte herlaad wist oude RAM en sluit ook een eerder geopende auditpoort', t => {
    const map = plek(t); kind(map, 'maak-native');
    const r = kind(map, 'herlaad'); geweigerd(r);
    assert.equal(r.pogingen.oudeAudit.geweigerd, true);
    geweigerd(kind(map, 'weiger'));
  });
}
