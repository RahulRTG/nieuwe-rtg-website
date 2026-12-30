'use strict';
/* Brontoelating van de bestaande SQLite-eigenaar, vóór schema/seed/publicatie.
   Een ontbrekende store in een gebruikte datamap is geen verse installatie.
   Native betekent hier: de bestaande KV/audit-bron geheel leesbaar. Het zegt
   NIET dat alle historische ledgerregels in die bron aanwezig zijn. */
const fs = require('fs');
const path = require('path');
const { DATA_DIR, bestandsstand } = require('./opslag');
const bestand = path.join(DATA_DIR, 'store.db');
function fout(oorzaak) {
  if (oorzaak?.code === 'SQLITE_BRON_HERSTEL_NODIG') return oorzaak;
  return Object.assign(new Error('SQLite-bron vereist herstel; niet geladen of opnieuw gezaaid: ' +
    oorzaak.message), { code: 'SQLITE_BRON_HERSTEL_NODIG', cause: oorzaak });
}
/* Het certificaat voor lokale https (server/lokaal-tls.js) ligt er al voordat de
   eerste werker zijn opslag opent. Het bevat geen gegevens van de app, dus een map
   met alleen dat is nog steeds vers. Elke andere naam blijft een reden te stoppen. */
const eigenTls = naam => naam === 'tls' && !!bestandsstand(path.join(DATA_DIR, naam))?.isDirectory();
function onderzoek() {
  const map = bestandsstand(DATA_DIR);
  if (!map) return { vers: true };
  if (!map.isDirectory()) throw new Error('De datamap is geen gewone map.');
  // Een volledige lezing onderscheidt een lege map van een onleesbare map.
  const namen = fs.readdirSync(DATA_DIR);
  const store = bestandsstand(bestand);
  if (store) {
    if (!store.isFile() || store.size === 0) throw new Error('Bestaande store is leeg of geen gewoon bestand.');
    return { vers: false };
  }
  if (namen.some(naam => !eigenTls(naam))) throw new Error('Store ontbreekt naast bestaande opslaginhoud.');
  return { vers: true };
}
function open() {
  const stand = onderzoek();
  if (stand.vers) {
    fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
    if (!onderzoek().vers) throw new Error('De opslagbron veranderde vóór initialisatie.');
    // Exclusieve aanleg: geen bestaande, ook geen lege onderbroken store
    // overnemen. Bij een fout blijft dit bestand juist als herstelgrens staan.
    const fd = fs.openSync(bestand, 'wx', 0o600);
    fs.closeSync(fd);
    if (fs.readdirSync(DATA_DIR).some(naam => naam !== 'store.db' && !eigenTls(naam)))
      throw new Error('Andere opslaginhoud verscheen tijdens initialisatie.');
  }
  const { DatabaseSync } = require('node:sqlite');
  return { kv: new DatabaseSync(bestand), vers: stand.vers };
}
function schema(kv) {
  kv.exec('CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, val TEXT, ver INTEGER NOT NULL DEFAULT 0)');
  if (!kv.prepare('PRAGMA table_info(kv)').all().some(k => k.name === 'deleted'))
    kv.exec('ALTER TABLE kv ADD COLUMN deleted INTEGER NOT NULL DEFAULT 0');
  kv.exec('CREATE INDEX IF NOT EXISTS idx_kv_ver ON kv(ver)');
  kv.exec('CREATE TABLE IF NOT EXISTS kv_blok (key TEXT NOT NULL, naam TEXT NOT NULL, val TEXT NOT NULL, PRIMARY KEY(key,naam))');
  kv.exec('CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v INTEGER)');
  kv.exec("INSERT INTO meta(k,v) VALUES('ver',0) ON CONFLICT(k) DO NOTHING");
}
function initialiseer(kv, vers, lees) {
  kv.exec('PRAGMA busy_timeout=5000');
  // Ook bestaande schemamigraties blijven onder één schrijfslot. Een
  // onleesbare payload rolt die migratie terug vóór de bron wordt toegelaten.
  kv.exec('BEGIN IMMEDIATE');
  try {
    if (!vers) {
      const tabellen = new Set(kv.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(r => r.name));
      if (!tabellen.has('kv')) throw new Error('Bestaande store heeft geen KV-bron.');
      const kvRij = kv.prepare('SELECT key, val, ver FROM kv LIMIT 1').get();
      const auditRij = tabellen.has('audit_meta') && kv.prepare('SELECT naam FROM audit_meta LIMIT 1').get();
      if (!kvRij && !auditRij) throw new Error('Bestaande store bevat geen geladen bron; initialisatie is onbeslist.');
    }
    schema(kv);
    const beeld = lees(); // volledige bestaande KV/audit-laadweg, geen telling als inhoudsbewijs
    kv.exec('COMMIT');
    return beeld;
  } catch (e) {
    try { kv.exec('ROLLBACK'); } catch (rollbackFout) { /* oorspronkelijke fout blijft leidend */ }
    throw e;
  }
}
function bevestigSeed(seed, gelezen) {
  const namen = Object.keys(seed).sort(), terug = Object.keys(gelezen).sort();
  if (JSON.stringify(namen) !== JSON.stringify(terug) ||
      namen.some(k => JSON.stringify(seed[k]) !== JSON.stringify(gelezen[k])))
    throw new Error('De volledige seed is niet gecommit en herleesbaar.');
}
module.exports = { bestand, onderzoek, open, initialiseer, bevestigSeed, fout };
