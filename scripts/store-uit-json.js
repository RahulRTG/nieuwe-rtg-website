#!/usr/bin/env node
/* EEN db.json OMZETTEN NAAR EEN NIEUWE store.db, met de app stil.

   Draai (met dezelfde sleutels en datamap als de app):
     npm run store:uit-json

   WAAROM DIT EEN LOS COMMANDO IS. De start weigert een datamap waar store.db
   ontbreekt en wel iets anders ligt (server/db/sqlite-bron.js): dat kan een
   verloren opslag zijn, en stil opnieuw beginnen zou die verbergen. Wie bewust
   overstapt van json, of de kopie van voor een upgrade terugzet, zegt het hier.

   Het bouwt de opslag in een eigen map en zet haar pas neer als alles erin staat
   en terugleest. Een bestaande store.db wordt nooit vervangen, ook niet als die er
   intussen bij komt. db.json blijft liggen: start de app met RTG_STORE=sqlite,
   anders kiest zij opnieuw dat bestand. */
'use strict';
const fs = require('node:fs');
const path = require('node:path');

class Stop extends Error {}
function hoofd() {
  if (process.env.RTG_ENV_FILE) require('./docker/start').bouwOmgeving(process.env);
  const map = path.resolve(process.env.RTG_DATA_DIR || path.join(__dirname, '..', 'server', 'data'));
  const bron = path.join(map, 'db.json'), doel = path.join(map, 'store.db');
  if (!fs.existsSync(bron)) throw new Stop('Er ligt geen db.json in ' + map + '.');
  for (const naam of ['store.db', 'store.db-wal', 'store.db-shm']) {
    let is = true;
    try { fs.lstatSync(path.join(map, naam)); } catch (e) { if (e.code !== 'ENOENT') throw e; is = false; }
    if (is) throw new Stop('Er ligt al een ' + naam + ' in ' + map + '. Die blijft staan; zet hem zelf opzij als dat de bedoeling is.');
  }
  const vreemd = require('./lib/datamap-eigenaar')(map);
  if (vreemd) throw new Stop(vreemd);
  const inhoud = JSON.parse(require('../server/kluis').ontsleutel(fs.readFileSync(bron, 'utf8')));
  if (!inhoud || typeof inhoud !== 'object' || Array.isArray(inhoud) || !Object.keys(inhoud).length)
    throw new Stop('db.json bevat geen kast met collecties.');

  // Binnen de datamap: alleen op hetzelfde bestandssysteem is neerzetten een enkele stap.
  const bouw = fs.mkdtempSync(path.join(map, '.store-uit-json-'));
  try {
    // De opslagmodules lezen hun map bij het laden; dit proces doet verder niets.
    Object.assign(process.env, { RTG_DATA_DIR: path.join(bouw, 'data'), RTG_STORE: 'sqlite', DATABASE_URL: '', PG_URL: '' });
    const state = require('../server/db/state'), sqlite = require('../server/db/sqlite');
    // Dezelfde weg als een verse installatie: vastleggen, teruglezen en vergelijken.
    sqlite.loadSqlite(() => { state.db.data = inhoud; sqlite.saveSqlite(); return inhoud; });
    sqlite.afrondSqlite();
    const klaar = path.join(bouw, 'data', 'store.db');
    const { DatabaseSync } = require('node:sqlite'), db = new DatabaseSync(klaar);
    try {
      if (db.prepare('PRAGMA wal_checkpoint(TRUNCATE)').get().busy) throw new Error('de nieuwe opslag is nog in gebruik.');
      if (db.prepare('PRAGMA integrity_check').get().integrity_check !== 'ok') throw new Error('de nieuwe opslag is niet heel.');
    } finally { db.close(); }
    const fd = fs.openSync(klaar, 'r+');
    try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
    fs.linkSync(klaar, doel); // faalt als er intussen een store.db is
    const dir = fs.openSync(map, 'r');
    try { fs.fsyncSync(dir); } finally { fs.closeSync(dir); }
  } finally { fs.rmSync(bouw, { recursive: true, force: true }); }
  console.log('\n  store.db staat klaar met ' + Object.keys(inhoud).length + ' collecties uit db.json.\n  Start de app met RTG_STORE=sqlite.\n');
}
try { hoofd(); } catch (e) {
  console.error('\n  ' + (e instanceof Stop ? '' : 'GESTOPT: ') + e.message + '\n  Er is geen store.db neergezet.\n');
  process.exitCode = e instanceof Stop ? 64 : 1;
}
