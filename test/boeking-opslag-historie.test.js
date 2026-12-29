/* Historische boekingen buiten het geladen venster: echte tijdelijke SQLite
   KV + tx-ledger, daarna een vers proces via load/initLedgerSqlite/topup.
   De voorbereider bewaart uitdrukkelijk een oude ingekorte KV-snapshot nadat
   alle rijen via de bestaande ledger-eigenaar zijn geschreven. Dat stelt een
   historische opslagstand voor, niet de werking van de huidige retentiekap.
   Geen mocks, HTTP-, Pay-, PostgreSQL-, volledige serverboot- of crashbewijs.
   Draai: node --test test/boeking-opslag-historie.test.js */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { execFileSync } = require('node:child_process');
const ROOT = path.join(__dirname, '..'), KIND = '--boeking-historie-kind';
const ZAAK = 'HISTORIE-VAK', ANDERE_ZAAK = 'HISTORIE-ANDER';
const ACTIEF = 'RTG-B-OUD-ACTIEF', RECENT = 'RTG-B-RECENT-KLAAR', ANDER = 'RTG-B-ANDER-ACTIEF';
const kopie = x => JSON.parse(JSON.stringify(x));

function zaak(code) {
  return { code, name: code, type: 'wellness', timezone: 'Europe/Amsterdam',
    settings: { ordersOpen: true }, services: [{ id: 'uur', name: 'Behandeling', price: 25, duurMin: 60 }],
    vakUren: { dagen: [true, true, true, true, true, true, true], van: '09:00', tot: '10:00', capaciteit: 1 } };
}
function boeking(ref, code, status, datum, seconde) {
  return { ref, supplierCode: code, supplierName: code,
    customerKey: 'lid:' + ref, customerCodename: ref, customerTier: 'rtg',
    service: { id: 'uur', name: 'Behandeling', soort: 'dienst', duurMin: 60 },
    price: 25, wanneer: datum + ' 09:00', betaalMoment: 'achteraf', status, paid: false,
    at: new Date(Date.parse('2026-01-01T00:00:00Z') + seconde * 1000).toISOString() };
}

async function kind(rol, vorm, datum) {
  const opslag = require('../server/db'), tx = require('../server/db/tx');
  const ledger = require('../server/db/tx/ledger');
  const { db } = opslag, meldingen = [];
  assert.equal(opslag.STORE, 'sqlite');
  const rijen = [boeking(ANDER, ANDERE_ZAAK, 'bevestigd', datum, 3),
    boeking(RECENT, ZAAK, 'afgerond', datum, 2), boeking(ACTIEF, ZAAK, 'bevestigd', datum, 1)];
  const geladenRefs = vorm === 'vol' ? [ANDER, RECENT] : [ANDER];
  const volgendeDag = new Date(Date.parse(datum + 'T12:00:00Z') + 864e5).toISOString().slice(0, 10);
  if (rol === 'maak') {
    db.data = {};
    opslag.bewerkCollectie({ suppliers: 'lijst', boekingen: 'lijst' }, s => {
      assert.equal(s.suppliers.length, 0); assert.equal(s.boekingen.length, 0);
      s.suppliers.push(zaak(ZAAK), zaak(ANDERE_ZAAK)); s.boekingen.push(...rijen);
    }, { duurzaam: true });
  } else {
    assert.equal(rol, 'lees');
    // Leg de fysieke historische beginstand vast, onafhankelijk van waar een
    // latere reparatie binnen de bestaande bootroute de ontbrekende rij leest.
    const { DatabaseSync } = require('node:sqlite');
    const bestand = path.join(process.env.RTG_DATA_DIR, 'store.db');
    assert.equal(fs.existsSync(bestand), true);
    const kv = new DatabaseSync(bestand);
    try {
      const rij = kv.prepare('SELECT val,deleted FROM kv WHERE key=?').get('boekingen');
      assert.equal(rij.deleted, 0, 'dit geval is geen collectiegrafsteen');
      const inhoud = JSON.parse(require('../server/kluis').ontsleutel(rij.val));
      assert.deepEqual(inhoud.map(b => b.ref), geladenRefs);
    } finally { kv.close(); }
  }
  opslag.load();
  const vak = require('../server/kern/vakwerk').maakVakwerk({ db, save: opslag.save,
    findSupplier: code => db.data.suppliers.find(s => s.code === code),
    boekingenVanZaak: tx.boekingenVanZaak, ordersVanZaak: () => [] }).vakwerk;
  const tijden = (code, dag) => {
    const r = vak.slots(code, 'uur', dag);
    assert.equal(r.error, undefined); assert.equal(r.ok, true); return r.tijden;
  };
  function stand() {
    return kopie({ refs: db.data.boekingen.map(b => b.ref),
      eigen: { opRef: tx.boekingMetRef(ACTIEF) || null,
        viaZaak: tx.boekingenVanZaak(ZAAK).find(b => b.ref === ACTIEF) || null,
        tijden: tijden(ZAAK, datum), volgendeDag: tijden(ZAAK, volgendeDag) },
      ander: { refs: tx.boekingenVanZaak(ANDERE_ZAAK).map(b => b.ref),
        tijden: tijden(ANDERE_ZAAK, datum) } });
  }
  const voor = stand();
  await tx.initLedgerSqlite({ ...require('../server/db/opslag'),
    leesCollectieMeta: require('../server/db/sqlite').leesCollectieMeta,
    metBoekingenBron: require('../server/db/sqlite').metBoekingenBron }, { warn: m => meldingen.push(m) });
  assert.equal(tx.txLedgerActief(), true, 'de echte SQLite-ledger is aangesloten');
  if (rol === 'maak') for (const rij of rijen) await ledger.zet('boekingen', rij);
  const eigenHistorie = await tx.txLedgerVanZaak('boekingen', ZAAK, 25, 0);
  const andereHistorie = await tx.txLedgerVanZaak('boekingen', ANDERE_ZAAK, 25, 0);
  const oud = eigenHistorie.find(b => b.ref === ACTIEF);
  assert.deepEqual(oud, rijen[2], 'de oudere actieve afspraak staat compleet in de echte ledger');
  assert.equal(await tx.txLedgerTel('boekingen'), 3);
  assert.deepEqual(andereHistorie.map(b => b.ref), [ANDER], 'de ledger houdt beide zaken afzonderlijk');
  assert.equal(eigenHistorie.some(b => b.supplierCode !== ZAAK), false);

  if (rol === 'maak') {
    assert.deepEqual(voor.eigen.opRef, oud); assert.deepEqual(voor.eigen.viaZaak, oud);
    assert.deepEqual(voor.eigen.tijden, [], 'dezelfde echte agenda ziet de afspraak vóór de historische inkorting');
    // Alleen de fixture reconstrueert de oude KV-snapshot. De huidige
    // behoudregel wordt niet uitgeschakeld en de ledger blijft ongewijzigd.
    opslag.bewerkCollectie({ boekingen: 'lijst' }, s => {
      s.boekingen = s.boekingen.filter(b => geladenRefs.includes(b.ref));
    }, { duurzaam: true });
    tx.afrondLedger();
    return { voor, geladenRefs: db.data.boekingen.map(b => b.ref), oud, meldingen };
  }
  const verslag = await tx.vensterTopUp({ warn: m => meldingen.push(m) });
  const na = stand();
  assert.deepEqual((await tx.txLedgerVanZaak('boekingen', ZAAK, 25, 0)).find(b => b.ref === ACTIEF), oud);
  tx.afrondLedger();
  return { voor, na, oud, verslag, meldingen };
}

if (process.argv[2] === KIND) {
  kind(process.argv[3], process.argv[4], process.argv[5]).then(r => {
    process.stdout.write(JSON.stringify(r) + '\n', () => process.exit(0));
  }).catch(e => { console.error(e.stack); process.exit(1); });
} else {
  const test = require('node:test');
  function draai(rol, vorm, datum, map) {
    const env = { ...process.env, RTG_STORE: 'sqlite', RTG_DATA_DIR: map, RTG_ENC_KEY: '',
      DATABASE_URL: '', PG_URL: '', REDIS_URL: '', NODE_ENV: 'test', NODE_NO_WARNINGS: '1',
      RTG_ROL: '', RTG_VERRAAD: '', RTG_VERRAAD_DOEL: '', RTG_SQLITE_VOLLEDIG_MS: '0',
      TX_LEDGER_SQLITE: '1', TX_RAM_BOEKINGEN: vorm === 'vol' ? '2' : '3',
      TX_BOEKINGEN_CAP: '100', TX_TOPUP_BROK: '1', TX_VEEG_MS: '3600000' };
    const uit = execFileSync(process.execPath, [__filename, KIND, rol, vorm, datum],
      { cwd: ROOT, env, encoding: 'utf8', timeout: 10000, killSignal: 'SIGKILL', maxBuffer: 1024 * 1024 });
    return JSON.parse(uit.trim().split('\n').at(-1));
  }
  for (const [vorm, naam] of [['vol', 'exact vol geladen venster'], ['bekend', 'ruimte achter een bekende eerste ledgerpagina']]) {
    test('Boekinghistorie: verse worker weigert een gat in de oudere actieve afspraken bij ' + naam, { timeout: 30000 }, t => {
      const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-boeking-historie-'));
      t.after(() => fs.rmSync(map, { recursive: true, force: true }));
      const datum = new Date(Date.now() + 14 * 864e5).toISOString().slice(0, 10);
      const gemaakt = draai('maak', vorm, datum, map);
      assert.equal(fs.existsSync(path.join(map, 'store.db')), true);
      assert.equal(fs.existsSync(path.join(map, 'grootboek.db')), true);
      assert.equal(gemaakt.geladenRefs.includes(ACTIEF), false);
      assert.equal(gemaakt.geladenRefs.length, vorm === 'vol' ? 2 : 1);
      /* Een actieve afspraak die alleen nog in het grootboek staat, is een
         onverklaard gat (server/db/tx/boekingenbron.js). Een verse worker vult
         dat niet stil aan en begint er ook niet omheen: hij weigert te starten
         met de reden, en laat beide bronnen byte voor byte staan. */
      const lees = () => {
        const { DatabaseSync } = require('node:sqlite'), uit = {};
        for (const [bestand, sql] of [['store.db', "SELECT val,ver,deleted FROM kv WHERE key='boekingen'"], ['grootboek.db', 'SELECT * FROM tx_ledger ORDER BY 1,2']]) {
          const db = new DatabaseSync(path.join(map, bestand), { readOnly: true });
          try { uit[bestand] = db.prepare(sql).all().map(r => ({ ...r })); } finally { db.close(); }
        }
        return uit;
      };
      const voor = lees();
      assert.equal(voor['grootboek.db'].length, 3, 'de oudere afspraak staat er nog');
      assert.throws(() => draai('lees', vorm, datum, map), e => /ledgerref ontbreekt onverklaard in KV/.test(String(e.stderr)));
      assert.deepEqual(lees(), voor, 'de weigering verandert geen van beide bronnen');
    });
  }
}
