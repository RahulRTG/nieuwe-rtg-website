#!/usr/bin/env node
/* ============================================================================
   DEELRIJEN TERUG NAAR HELE BLOBS -- OFFLINE.

   Een omgezette collectie (server/db/deelrijen.js) staat als kopregel in kv
   plus een rij per lid in kv_deel. Oudere software kan dat niet lezen, en
   dat is met opzet: haar lader gooit op de kopregel in plaats van stil een
   lege collectie te zien. Wie terug wil naar zulke software, draait eerst dit.

   In EEN transactie onder FULL (server/db/sqlite-duurzaam.js), per omgezette
   collectie:
   1. kopregel en rijen samenstellen. De soort van elk deel komt uit het
      skelet zelf (daar staat het als lege container), niet uit een
      registratie in code: de terugrol werkt dus ook als die registratie er
      niet meer is;
   2. eisen dat JSON.stringify(JSON.parse(t)) letterlijk t is;
   3. haar uit kv_deel_merk halen (anders weigert de trigger de blob), haar
      rijen wissen en de tekst als hele blob terugzetten met kluis.versleutel,
      met een verse versie.
   Een grafsteen verliest alleen zijn merk. Faalt er iets, dan ROLLBACK: dan
   staat alles nog zoals het stond, nooit half terug. De tabellen kv_deel en
   kv_deel_merk en de triggers blijven staan; leeg doen ze niets.

   OFFLINE: geen server mag tegelijk op deze datamap draaien. Draai met
   dezelfde RTG_ENC_KEY als de server.

   Draai:  node scripts/deelrijen-terug.js <datamap>
   ========================================================================== */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const kluis = require('../server/kluis');
const deelrijen = require('../server/db/deelrijen');
const P = require('../server/db/deelrijen-plan');
const duurzaam = require('../server/db/sqlite-duurzaam');

const { SKELET, aad } = deelrijen;

// Elk deel uit de kopregel staat in het skelet als lege container van zijn soort.
function delenUitSkelet(sleutel, kop, rijen) {
  const sk = rijen.find(r => r.deel === SKELET && r.id === SKELET);
  if (!sk) throw new Error(sleutel + ': geen skelet');
  const w = Object.create(null);
  w[''] = JSON.parse(kluis.ontsleutelGebonden(sk.val, aad(sleutel, SKELET, SKELET)));
  return kop.delen.map(naam => {
    const pad = naam === '' ? [] : naam.split('.');
    return { naam, pad, soort: P.vormVan(P.plek(w, pad)?.c) };
  });
}

function samenstel(db, sleutel, kopTekst) {
  const kop = deelrijen.leesKop(kopTekst);
  const rijen = db.prepare('SELECT deel, id, volg, val FROM kv_deel WHERE sleutel = ?').all(sleutel);
  return P.samenstel(sleutel, kop, delenUitSkelet(sleutel, kop, rijen), rijen,
    (deel, id, val) => kluis.ontsleutelGebonden(val, aad(sleutel, deel, id))).tekst;
}

function terugInTransactie(db, namen) {
  const uit = { teruggezet: [], opgeruimd: [] };
  db.exec('BEGIN IMMEDIATE');
  try {
    for (const k of namen()) {
      const rij = db.prepare('SELECT val, deleted FROM kv WHERE key = ?').get(k);
      let blob = null;
      if (rij && !rij.deleted && deelrijen.isKop(rij.val)) {
        const t = samenstel(db, k, rij.val);
        if (JSON.stringify(JSON.parse(t)) !== t) throw new Error(k + ': de samengestelde tekst is niet exact');
        blob = kluis.versleutel(t);
      }
      db.prepare('DELETE FROM kv_deel_merk WHERE sleutel = ?').run(k);
      db.prepare('DELETE FROM kv_deel WHERE sleutel = ?').run(k);
      if (blob === null) { uit.opgeruimd.push(k); continue; }
      db.exec("UPDATE meta SET v = v + 1 WHERE k = 'ver'");
      const v = db.prepare("SELECT v FROM meta WHERE k = 'ver'").get().v;
      db.prepare('UPDATE kv SET val = ?, ver = ? WHERE key = ?').run(blob, v, k);
      uit.teruggezet.push(k);
    }
    db.exec('COMMIT');
    return { ...uit, committed: true };
  } catch (e) {
    try { db.exec('ROLLBACK'); } catch (x) { /* de transactie was al weg */ }
    throw e;
  }
}

function terug(map) {
  const bestand = path.join(map, 'store.db');
  if (!fs.existsSync(bestand)) throw new Error('geen store.db in ' + map);
  const db = new DatabaseSync(bestand);
  try {
    db.exec('PRAGMA busy_timeout=5000');
    const tabellen = db.prepare("SELECT count(*) AS n FROM sqlite_master WHERE type = 'table' AND name IN ('kv_deel', 'kv_deel_merk')").get().n;
    if (tabellen !== 2) return { teruggezet: [], opgeruimd: [] };
    // Gemerkt, met rijen of met een kopregel: alles wat niet als hele blob staat.
    const namen = () => [...new Set([
      ...db.prepare('SELECT sleutel FROM kv_deel_merk').all().map(r => r.sleutel),
      ...db.prepare('SELECT DISTINCT sleutel FROM kv_deel').all().map(r => r.sleutel),
      ...db.prepare('SELECT key FROM kv WHERE substr(val, 1, ?) = ?').all(deelrijen.KOP.length, deelrijen.KOP).map(r => r.key)
    ])];
    if (!namen().length) return { teruggezet: [], opgeruimd: [] };
    const uit = duurzaam(db, () => terugInTransactie(db, namen), () => false);
    if (uit.duurzaam !== true) throw new Error('de terugrol is niet duurzaam bevestigd');
    return { teruggezet: uit.teruggezet, opgeruimd: uit.opgeruimd };
  } finally { db.close(); }
}

if (require.main === module) {
  const map = process.argv[2];
  if (!map) {
    console.error('Gebruik: node scripts/deelrijen-terug.js <datamap>');
    process.exit(2);
  }
  try {
    const uit = terug(path.resolve(map));
    console.log('deelrijen terug: ' + uit.teruggezet.length + ' collectie(s) weer als hele blob' +
      (uit.teruggezet.length ? ' (' + uit.teruggezet.join(', ') + ')' : '') +
      (uit.opgeruimd.length ? '; merk opgeruimd: ' + uit.opgeruimd.join(', ') : ''));
  } catch (e) {
    console.error('deelrijen terug mislukt, er is niets veranderd: ' + e.message);
    process.exit(1);
  }
}

module.exports = { terug };
