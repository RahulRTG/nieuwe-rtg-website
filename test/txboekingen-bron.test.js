/* Echte native SQLite-KV en ledger, met verse childworkers. Dit bewijst de
   lokale broncontrole en vrijgave van sloten; geen historische restauratie,
   PG, capaciteit over processen, crash of overige interne schrijvers.
   Alleen de topup-interleavings gebruiken een expliciete read-hook. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawnSync } = require('node:child_process');
const { DatabaseSync } = require('node:sqlite');
const ROOT = path.join(__dirname, '..'), KIND = '--boekingen-bron-kind';
const CODE = 'TX_BOEKINGEN_BRON_ONZEKER';
const boeking = (ref, dag) => ({ ref, customerKey: 'bron-lid', supplierCode: 'bron-zaak',
  status: 'bevestigd', total: 25, at: '2026-01-0' + dag + 'T09:00:00.000Z' });
const origineel = () => [boeking('OUD', 1), boeking('MIDDEN', 2), boeking('NIEUW', 3)];
function omgeving(map) {
  return { ...process.env, RTG_DATA_DIR: map, RTG_STORE: 'sqlite', NODE_ENV: 'test',
    DATABASE_URL: '', PG_URL: '', REDIS_URL: '', RTG_ENC_KEY: '', RTG_DEMO: '0',
    RTG_ROL: '', RTG_VERRAAD: '', RTG_VERRAAD_DOEL: '', NODE_NO_WARNINGS: '1',
    RTG_SQLITE_VOLLEDIG_MS: '0', RTG_POLL_MS: '3600000', TX_LEDGER_SQLITE: '1',
    TX_RAM_BOEKINGEN: '2', TX_TOPUP_BROK: '1', TX_VEEG_MS: '3600000' };
}
function kind(map, rol, vorm = 'volledig') {
  const r = spawnSync(process.execPath, [__filename, KIND, rol, vorm], {
    cwd: ROOT, env: omgeving(map), encoding: 'utf8', timeout: 20000, maxBuffer: 1024 * 1024
  });
  assert.equal(r.status, 0, 'boekingenbron-worker faalde:\n' + r.stderr + r.stdout);
  return JSON.parse(r.stdout.trim().split('\n').at(-1));
}
function plek(t, vorm) {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-boekingen-bron-'));
  t.after(() => fs.rmSync(map, { recursive: true, force: true }));
  if (vorm) kind(map, 'maak', vorm);
  return map;
}
function fysiek(map) {
  const kv = new DatabaseSync(path.join(map, 'store.db'));
  const ledger = new DatabaseSync(path.join(map, 'grootboek.db'));
  try {
    let rijen;
    try { rijen = ledger.prepare("SELECT ref,data FROM tx_ledger WHERE soort='boeking' ORDER BY ref").all(); }
    catch (e) { rijen = { onleesbaar: e.message }; }
    return { kv: kv.prepare("SELECT val,ver,deleted FROM kv WHERE key='boekingen'").get() || null, rijen };
  } finally { ledger.close(); kv.close(); }
}
function vrijeSloten(map) {
  const kv = new DatabaseSync(path.join(map, 'store.db'));
  const ledger = new DatabaseSync(path.join(map, 'grootboek.db'));
  let k = false, l = false;
  try {
    kv.exec('PRAGMA busy_timeout=0'); ledger.exec('PRAGMA busy_timeout=0');
    kv.exec('BEGIN IMMEDIATE'); k = true; ledger.exec('BEGIN IMMEDIATE'); l = true;
    return true;
  } finally {
    if (l) ledger.exec('ROLLBACK'); if (k) kv.exec('ROLLBACK');
    ledger.close(); kv.close();
  }
}
async function werk(rol, vorm) {
  const p = require('../server/db'), tx = require('../server/db/tx');
  const sqlite = require('../server/db/sqlite'), ledger = require('../server/db/tx/ledger');
  const { NAMEN } = require('../server/db/tx/collecties');
  const map = process.env.RTG_DATA_DIR;
  const montage = { ...require('../server/db/opslag'), leesCollectieMeta: sqlite.leesCollectieMeta,
    metBoekingenBron: sqlite.metBoekingenBron };
  if (rol === 'maak') {
    p.db.data = Object.fromEntries(NAMEN.map(n => [n, []]));
    p.db.data.boekingen = origineel(); p.save();
    await tx.initLedgerSqlite(montage);
    for (const b of origineel()) await ledger.zet('boekingen', b);
    if (vorm === 'buiten-venster') p.db.data.boekingen = origineel().slice(1);
    if (vorm === 'bekende-voorpagina') p.db.data.boekingen = origineel().slice(-1);
    if (vorm === 'gelijke-telling') p.db.data.boekingen = [boeking('ANDER', 1), ...origineel().slice(1)];
    if (vorm === 'huidige-status') p.db.data.boekingen[0].status = 'afgerond';
    if (vorm === 'dubbele-kv-ref') p.db.data.boekingen.push({ ...p.db.data.boekingen[0] });
    if (vorm === 'grafsteen') delete p.db.data.boekingen;
    p.save();
    if (vorm === 'payload' || vorm === 'sleutel') {
      const g = new DatabaseSync(path.join(map, 'grootboek.db'));
      try { g.prepare("UPDATE tx_ledger SET data=? WHERE soort='boeking' AND ref='OUD'")
        .run(vorm === 'payload' ? 'onleesbare fixturepayload' : '{"ref":"ANDERE-SLEUTEL"}'); }
      finally { g.close(); }
    }
    return fysiek(map);
  }
  p.load();
  const voorKlaar = p.opslagKlaar();
  await tx.initLedgerSqlite(montage); // aansluiting is nog geen bronbeoordeling
  if (vorm === 'ram-inhoud') p.db.data.boekingen[0].status = 'alleen-in-RAM';
  if (vorm === 'grafsteen-met-ram') p.db.data.boekingen = [];
  let slot = null;
  if (vorm === 'slot-kv' || vorm === 'slot-ledger') {
    slot = new DatabaseSync(path.join(map, vorm === 'slot-kv' ? 'store.db' : 'grootboek.db'));
    slot.exec('BEGIN IMMEDIATE');
  }
  if (vorm === 'leesfout') {
    const g = new DatabaseSync(path.join(map, 'grootboek.db'));
    try {
      g.exec('ALTER TABLE tx_ledger RENAME TO tx_ledger_fixture_bewaard');
      g.exec('CREATE TABLE tx_ledger(onvolledig TEXT)');
    } finally { g.close(); }
  }
  const voor = fysiek(map), ramVoor = JSON.stringify(p.db.data.boekingen);
  // Deze gecontroleerde wijziging valt in echte topup, na de eerste beoordeling.
  const waarnemer = new DatabaseSync(path.join(map, 'store.db'));
  const proto = Object.getPrototypeOf(waarnemer.prepare('SELECT 1')), all = proto.all;
  let geraakt = 0;
  if (vorm.startsWith('tijdens-')) proto.all = function(...args) {
    const r = all.apply(this, args);
    if (!geraakt && args.length === 3 && args[0] === 'order') {
      geraakt++;
      if (vorm === 'tijdens-wortel') p.db.data = { ...p.db.data };
      if (vorm === 'tijdens-inhoud') p.db.data.boekingen[0].status = 'andere-inhoud';
      if (vorm === 'tijdens-generatie') tx.resetLedgerStart();
      if (vorm === 'tijdens-kv-versie') waarnemer.exec("UPDATE kv SET ver=ver+1 WHERE key='boekingen'");
      if (vorm === 'tijdens-ledger') {
        const g = new DatabaseSync(path.join(map, 'grootboek.db'));
        try { g.prepare("UPDATE tx_ledger SET data=? WHERE soort='boeking' AND ref='OUD'").run('{"ref":"FOUT-NA-TOPUP"}'); }
        finally { g.close(); }
      }
    }
    return r;
  };
  let fout = null, direct;
  try {
    const taak = p.startSqliteSync(); direct = p.opslagKlaar();
    assert.equal(typeof taak?.then, 'function');
    try { await taak; } catch (e) { fout = { code: e.code || null, tekst: e.message }; }
  } finally {
    proto.all = all; waarnemer.close();
    if (slot) { slot.exec('ROLLBACK'); slot.close(); }
  }
  const na = fysiek(map), klaar = p.opslagKlaar(), vrij = vrijeSloten(map);
  const ramNa = JSON.stringify(p.db.data.boekingen), aanwezig = Object.hasOwn(p.db.data, 'boekingen');
  let herkansing = null;
  if (vorm === 'slot-kv' || vorm === 'slot-ledger') {
    await p.startSqliteSync(); herkansing = p.opslagKlaar();
  }
  return { voorKlaar, direct, klaar, fout, voor, na, ramVoor, ramNa, aanwezig, vrij, geraakt, herkansing };
}
if (process.argv[2] === KIND) {
  werk(process.argv[3], process.argv[4]).then(r => { console.log(JSON.stringify(r)); process.exit(0); })
    .catch(e => { console.error(e.stack); process.exit(1); });
} else {
  for (const vorm of ['volledig', 'huidige-status', 'grafsteen']) {
    test('SQLite-boekingenbron: ' + vorm + ' opent na volledige broncontrole zonder overschrijven', t => {
      const map = plek(t, vorm), r = kind(map, 'lees', vorm);
      assert.equal(r.voorKlaar, false); assert.equal(r.direct, false);
      assert.equal(r.fout, null); assert.equal(r.klaar, true); assert.equal(r.vrij, true);
      assert.deepEqual(r.na, r.voor); assert.equal(r.ramNa, r.ramVoor);
      if (vorm === 'huidige-status') assert.equal(JSON.parse(r.ramNa)[0].status, 'afgerond');
      if (vorm === 'grafsteen') { assert.equal(r.aanwezig, false); assert.equal(r.na.kv.deleted, 1); }
    });
  }
  test('SQLite-boekingenbron: echte verse seedcommit opent ook in de volgende worker', t => {
    const map = plek(t), eerste = kind(map, 'lees', 'vers');
    assert.equal(eerste.fout, null); assert.equal(eerste.klaar, true); assert.equal(eerste.vrij, true);
    const volgende = kind(map, 'lees', 'vers');
    assert.equal(volgende.fout, null); assert.equal(volgende.klaar, true);
    assert.deepEqual(volgende.voor, eerste.na);
  });
  for (const vorm of ['buiten-venster', 'bekende-voorpagina', 'gelijke-telling', 'payload', 'sleutel', 'dubbele-kv-ref', 'ram-inhoud', 'grafsteen-met-ram', 'leesfout']) {
    test('SQLite-boekingenbron: ' + vorm + ' sluit readiness zonder restauratie of schrijfmutatie', t => {
      const bron = vorm === 'grafsteen-met-ram' ? 'grafsteen' : vorm;
      const map = plek(t, bron), r = kind(map, 'lees', vorm);
      assert.equal(r.voorKlaar, false); assert.equal(r.direct, false);
      assert.equal(r.fout?.code, CODE); assert.equal(r.klaar, false); assert.equal(r.vrij, true);
      assert.deepEqual(r.na, r.voor); assert.equal(r.ramNa, r.ramVoor);
      if (vorm === 'gelijke-telling') assert.equal(JSON.parse(r.voor.kv.val).length, r.voor.rijen.length);
      if (vorm === 'buiten-venster') assert.equal(JSON.parse(r.voor.kv.val).length, 2);
      if (vorm === 'bekende-voorpagina') assert.equal(JSON.parse(r.voor.kv.val).at(-1).ref, 'NIEUW');
    });
  }
  for (const vorm of ['slot-kv', 'slot-ledger']) {
    test('SQLite-boekingenbron: echte ' + vorm + ' weigert, geeft eigen sloten vrij en kan herkansen', t => {
      const map = plek(t, 'volledig'), r = kind(map, 'lees', vorm);
      assert.equal(r.fout?.code, CODE); assert.equal(r.klaar, false);
      assert.deepEqual(r.na, r.voor); assert.equal(r.vrij, true); assert.equal(r.herkansing, true);
    });
  }
  for (const vorm of ['wortel', 'inhoud', 'generatie', 'kv-versie', 'ledger']) {
    test('SQLite-boekingenbron: ' + vorm + ' tijdens echte topup kan geen oude ready publiceren', t => {
      const map = plek(t, 'volledig'), r = kind(map, 'lees', 'tijdens-' + vorm);
      assert.equal(r.geraakt, 1, 'de injectie moet daadwerkelijk tussen de bronbeoordelingen vallen');
      assert.equal(r.fout?.code, vorm === 'generatie' ? 'TX_START_ACHTERHAALD' : CODE);
      assert.equal(r.klaar, false); assert.equal(r.vrij, true);
      if (!['kv-versie', 'ledger'].includes(vorm)) assert.deepEqual(r.na, r.voor);
      if (vorm === 'kv-versie') assert.deepEqual(r.na,
        { ...r.voor, kv: { ...r.voor.kv, ver: r.voor.kv.ver + 1 } });
      if (vorm === 'ledger') assert.deepEqual(r.na, { ...r.voor,
        rijen: r.voor.rijen.map(x => x.ref === 'OUD' ? { ...x, data: '{"ref":"FOUT-NA-TOPUP"}' } : x) });
    });
  }
}
