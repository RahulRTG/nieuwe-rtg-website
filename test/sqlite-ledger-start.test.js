/* BEWIJS: echte tijdelijke SQLite KV + tx-ledger, een seedproces en verse
   workers met de bestaande load/startSqliteSync/opslagKlaar-montage. Alleen
   req/res voor opslagPoort zijn fixtures: geen HTTP-server, autorisatie, Pay,
   PostgreSQL, crash, gelijktijdige schrijver of historische volledigheid.
   De echte start-Promise bepaalt de grens; geen slaap als gereedbewijs. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { DatabaseSync } = require('node:sqlite');

const ROOT = path.join(__dirname, '..');
const KIND = '--sqlite-ledger-start-kind';
const REF = 'LEDGER-START-BOEKING';
const ZAAK = 'ledger-start-zaak';

function omgeving(map) {
  return { ...process.env, RTG_DATA_DIR: map, RTG_STORE: 'sqlite', NODE_ENV: 'test',
    DATABASE_URL: '', PG_URL: '', REDIS_URL: '', RTG_ENC_KEY: '', NODE_NO_WARNINGS: '1',
    RTG_ROL: '', RTG_VERRAAD: '', RTG_VERRAAD_DOEL: '', RTG_SQLITE_VOLLEDIG_MS: '0',
    TX_LEDGER_SQLITE: '1', TX_RAM_BOEKINGEN: '3', TX_TOPUP_BROK: '1',
    TX_VEEG_MS: '3600000', RTG_POLL_MS: '60000' };
}

function kind(map, rol) {
  const uit = spawnSync(process.execPath, [__filename, KIND, rol], {
    cwd: ROOT, env: omgeving(map), encoding: 'utf8', timeout: 15000, maxBuffer: 1024 * 1024
  });
  assert.equal(uit.status, 0, 'start-kindproces faalde:\n' + uit.stderr + uit.stdout);
  const regels = uit.stdout.trim().split('\n').filter(Boolean);
  assert.ok(regels.length, 'kindproces moet een uitkomst melden');
  return { ...JSON.parse(regels.at(-1)), log: regels.slice(0, -1), waarschuwingen: uit.stderr };
}

function fixture(t, gewist = false, alleenLedger = false) {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-sqlite-ledger-start-'));
  t.after(() => fs.rmSync(map, { recursive: true, force: true }));
  const gemaakt = kind(map, gewist ? 'maak-wis' : alleenLedger ? 'maak-ledger-only' : 'maak');
  assert.deepEqual(gemaakt.ledger, [REF], 'voorbereiding heeft een echte leesbare ledgerregel');
  assert.deepEqual(gemaakt.kv, gewist || alleenLedger ? [] : [REF],
    'een positieve start heeft complete actuele KV; wis en ledger-only zijn afzonderlijke grenzen');
  assert.equal(gemaakt.meta.deleted, gewist ? 1 : 0, 'een lege levende KV is geen grafsteen');
  return { map, gemaakt };
}

async function kindWerk(rol) {
  const db = require('../server/db');
  const tx = require('../server/db/tx');
  const ledger = require('../server/db/tx/ledger');
  const { NAMEN } = require('../server/db/tx/collecties');
  const { opslagPoort } = require('../server/middleware/remmen');
  const map = process.env.RTG_DATA_DIR;
  function meta() {
    const kv = new DatabaseSync(path.join(map, 'store.db'));
    try {
      const r = kv.prepare("SELECT ver, deleted FROM kv WHERE key='boekingen'").get();
      return { ver: Number(r.ver), deleted: Number(r.deleted) };
    } finally { kv.close(); }
  }
  function fysiek() {
    const kv = new DatabaseSync(path.join(map, 'store.db'));
    const g = new DatabaseSync(path.join(map, 'grootboek.db'));
    try {
      const tabellen = g.prepare("SELECT name,sql FROM sqlite_master WHERE type='table' AND name IN ('tx_ledger','tx_ledger_fixture_bewaard') ORDER BY name").all();
      const rijen = Object.fromEntries(tabellen.map(t => [t.name,
        g.prepare('SELECT * FROM ' + t.name + ' ORDER BY rowid').all()]));
      return { kv: kv.prepare("SELECT val,ver,deleted FROM kv WHERE key='boekingen'").get(), tabellen, rijen };
    } finally { g.close(); kv.close(); }
  }
  function moment() {
    const poort = { door: false, status: null, retryAfter: null };
    const res = {
      set(k, v) { if (k === 'Retry-After') poort.retryAfter = v; return this; },
      status(v) { poort.status = v; return this; }, json() { return this; }
    };
    opslagPoort(db.opslagKlaar)({ path: '/api/agenda' }, res, () => { poort.door = true; });
    return { klaar: db.opslagKlaar(), poort,
      ref: tx.boekingMetRef(REF)?.ref || null,
      zaak: tx.boekingenVanZaak(ZAAK).map(b => b.ref),
      collectieAanwezig: Object.hasOwn(db.db.data, 'boekingen') };
  }
  async function start() {
    const taak = db.startSqliteSync();
    const direct = moment();
    const promise = !!taak && typeof taak.then === 'function';
    let fout = null;
    try { await taak; } catch (e) { fout = { naam: e.name, code: e.code || null, tekst: e.message }; }
    return { promise, direct, fout, na: moment() };
  }

  if (rol === 'maak' || rol === 'maak-wis' || rol === 'maak-ledger-only') {
    // Lifecycle-positieven hebben dezelfde boeking al in de actuele KV en ledger.
    // Alleen de negatieve ledger-only fixture laat haar bewust buiten KV.
    db.db.data = Object.fromEntries(NAMEN.map(naam => [naam, []]));
    const boeking = { ref: REF, supplierCode: ZAAK, customerKey: 'ledger-start-lid',
      status: 'bevestigd', total: 25, at: '2026-01-01T10:00:00.000Z' };
    if (rol !== 'maak-ledger-only') db.db.data.boekingen.push(boeking);
    db.save();
    await tx.initLedgerSqlite({ ...require('../server/db/opslag'),
      leesCollectieMeta: require('../server/db/sqlite').leesCollectieMeta });
    await ledger.zet('boekingen', boeking);
    if (rol === 'maak-wis') { delete db.db.data.boekingen; db.save(); }
    const rijen = await tx.txLedgerVanZaak('boekingen', ZAAK);
    tx.afrondLedger();
    return { ledger: rijen.map(b => b.ref), kv: (db.db.data.boekingen || []).map(b => b.ref), meta: meta() };
  }

  // Fouten zijn echte SQLite-bronnen. De originele tabel/rij blijft uitsluitend
  // in deze tijdelijke fixture bewaard om expliciet dezelfde worker te herkansen.
  let g = null, origineel = null;
  if (rol === 'schemafout' || rol === 'leesfout') {
    g = new DatabaseSync(path.join(map, 'grootboek.db'));
    if (rol === 'schemafout') {
      g.exec('ALTER TABLE tx_ledger RENAME TO tx_ledger_fixture_bewaard');
      g.exec('CREATE TABLE tx_ledger(onvolledig TEXT)');
    } else {
      origineel = g.prepare("SELECT data FROM tx_ledger WHERE soort='boeking' AND ref=?").get(REF).data;
      g.prepare("UPDATE tx_ledger SET data=? WHERE soort='boeking' AND ref=?")
        .run('fixture: onleesbare ledgerinhoud', REF);
    }
  }
  try {
    db.load();
    const voor = moment(), metaVoor = meta(), fysiekVoor = fysiek();
    const eerste = await start();
    const fysiekNaEerste = fysiek();
    if (g) {
      if (rol === 'schemafout') {
        g.exec('DROP TABLE tx_ledger');
        g.exec('ALTER TABLE tx_ledger_fixture_bewaard RENAME TO tx_ledger');
      } else {
        g.prepare("UPDATE tx_ledger SET data=? WHERE soort='boeking' AND ref=?").run(origineel, REF);
      }
      const voorHerkansing = moment();
      const tweede = await start();
      const bewaard = await tx.txLedgerVanZaak('boekingen', ZAAK);
      return { voor, eerste, voorHerkansing, tweede, ledger: bewaard.map(b => b.ref), metaVoor, metaNa: meta(),
        fysiekVoor, fysiekNaEerste, fysiekNa: fysiek() };
    }
    const rijen = await tx.txLedgerVanZaak('boekingen', ZAAK);
    if (rol === 'wis') db.save();
    return { voor, eerste, ledger: rijen.map(b => b.ref), metaVoor, metaNa: meta(), naSave: moment(),
      fysiekVoor, fysiekNaEerste, fysiekNa: fysiek() };
  } finally { if (g) g.close(); }
}

if (process.argv[2] === KIND) {
  kindWerk(process.argv[3]).then(uit => {
    console.log(JSON.stringify(uit)); process.exit(0);
  }).catch(e => { console.error(e.stack); process.exit(1); });
} else {
  const DICHT = { door: false, status: 503, retryAfter: '2' };
  const OPEN = { door: true, status: null, retryAfter: null };
  test('SQLite-ledgerstart: complete KV blijft gesloten tot broncontrole en topup klaar zijn', t => {
    const { map } = fixture(t);
    const uit = kind(map, 'goed');
    t.diagnostic(JSON.stringify(uit));
    assert.equal(uit.voor.ref, REF, 'load leest de bestaande actuele KV-boeking');
    assert.deepEqual(uit.voor.zaak, [REF], 'de geladen index is nog geen toegelaten opslagpoort');
    assert.equal(uit.voor.klaar, false, 'load alleen mag de opslagpoort niet vrijgeven');
    assert.deepEqual(uit.voor.poort, DICHT);
    assert.equal(uit.eerste.direct.klaar, false, 'de lopende start moet nog gesloten zijn');
    assert.deepEqual(uit.eerste.direct.poort, DICHT);
    assert.equal(uit.eerste.promise, true, 'de echte opstart geeft een observeerbare Promise');
    assert.equal(uit.eerste.fout, null);
    assert.equal(uit.eerste.na.klaar, true);
    assert.deepEqual(uit.eerste.na.poort, OPEN);
    assert.equal(uit.eerste.na.ref, REF, 'de geslaagde start behoudt dezelfde actuele KV-boeking');
    assert.deepEqual(uit.eerste.na.zaak, [REF]);
    assert.deepEqual(uit.ledger, [REF]);
    assert.deepEqual(uit.fysiekNaEerste, uit.fysiekVoor, 'beoordeling herschrijft KV noch ledger');
    assert.deepEqual(uit.fysiekNa, uit.fysiekVoor);
  });

  for (const rol of ['schemafout', 'leesfout']) {
    test('SQLite-ledgerstart: echte ' + rol + ' houdt dicht en herkanst met ongewijzigde KV', t => {
      const { map } = fixture(t);
      const uit = kind(map, rol);
      t.diagnostic(JSON.stringify(uit));
      assert.equal(uit.eerste.promise, true);
      assert.ok(uit.eerste.fout?.tekst, 'de echte init-/leesfout moet de start-Promise afwijzen');
      assert.equal(uit.eerste.na.klaar, false);
      assert.deepEqual(uit.eerste.na.poort, DICHT);
      assert.equal(uit.voor.ref, REF, 'de actuele KV was vóór de start compleet');
      assert.equal(uit.eerste.na.ref, REF, 'de mislukte start wijzigt de geladen boeking niet');
      assert.deepEqual(uit.eerste.na.zaak, [REF]);
      assert.deepEqual(uit.fysiekNaEerste, uit.fysiekVoor, 'de mislukte start wijzigt geen fysieke bron');
      assert.equal(uit.voorHerkansing.klaar, false, 'alleen de bron herstellen is nog geen geslaagde start');
      assert.deepEqual(uit.voorHerkansing.poort, DICHT);
      assert.equal(uit.tweede.promise, true);
      assert.equal(uit.tweede.direct.klaar, false);
      assert.deepEqual(uit.tweede.direct.poort, DICHT);
      assert.equal(uit.tweede.fout, null);
      assert.equal(uit.tweede.na.klaar, true);
      assert.deepEqual(uit.tweede.na.poort, OPEN);
      assert.equal(uit.tweede.na.ref, REF);
      assert.deepEqual(uit.tweede.na.zaak, [REF], 'herkansing maakt geen dubbele operationele boeking');
      assert.deepEqual(uit.ledger, [REF]);
      assert.deepEqual(uit.metaNa, uit.metaVoor, 'herstelstart herschrijft de KV-bron niet');
      assert.deepEqual(uit.fysiekNa.kv, uit.fysiekVoor.kv, 'ook de volledige KV-inhoud blijft dezelfde');
    });
  }

  test('SQLite-ledgerstart: onverklaarde ledger-only boeking blijft gesloten zonder bronmutatie', t => {
    const { map } = fixture(t, false, true);
    const uit = kind(map, 'goed');
    assert.equal(uit.voor.ref, null); assert.deepEqual(uit.voor.zaak, []);
    assert.equal(uit.voor.klaar, false); assert.deepEqual(uit.voor.poort, DICHT);
    assert.equal(uit.eerste.promise, true); assert.equal(uit.eerste.direct.klaar, false);
    assert.deepEqual(uit.eerste.direct.poort, DICHT);
    assert.equal(uit.eerste.fout?.code, 'TX_BOEKINGEN_BRON_ONZEKER');
    assert.equal(uit.eerste.na.klaar, false); assert.deepEqual(uit.eerste.na.poort, DICHT);
    assert.equal(uit.eerste.na.ref, null); assert.deepEqual(uit.eerste.na.zaak, []);
    assert.deepEqual(uit.ledger, [REF], 'de oudere ledgerregel blijft beschikbaar voor afzonderlijk herstel');
    assert.deepEqual(uit.fysiekNaEerste, uit.fysiekVoor);
    assert.deepEqual(uit.fysiekNa, uit.fysiekVoor, 'geen herstel, wissing of herschrijving van beide bronnen');
  });

  test('SQLite-ledgerstart: geldige collectiegrafsteen blokkeert geen geslaagde start', t => {
    const { map, gemaakt } = fixture(t, true);
    const uit = kind(map, 'wis');
    t.diagnostic(JSON.stringify(uit));
    assert.equal(uit.voor.klaar, false);
    assert.equal(uit.eerste.promise, true);
    assert.equal(uit.eerste.fout, null, 'een gerespecteerde grafsteen is geen mislukte start');
    assert.equal(uit.eerste.na.klaar, true);
    assert.deepEqual(uit.eerste.na.poort, OPEN);
    assert.equal(uit.eerste.na.collectieAanwezig, false);
    assert.equal(uit.eerste.na.ref, null);
    assert.deepEqual(uit.eerste.na.zaak, []);
    assert.deepEqual(uit.ledger, [REF], 'de proef houdt de oudere ledgerkopie aanwezig');
    assert.deepEqual(uit.metaNa, gemaakt.meta, 'gewone save bewaart de collectiegrafsteen en versie');
    assert.equal(uit.naSave.collectieAanwezig, false);
  });
}
