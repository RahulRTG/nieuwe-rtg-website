/* Kindproces voor de killproef op het snelpad van de collectiepoort
   (test/collectie-snelpad.test.js). Het laadt een bestaande SQLite-opslag,
   zet een nieuw en een gewijzigd record in betaalWaarheid klaar zonder save,
   en ververst dan langs het gevraagde pad. Op de COMMIT van die verversing
   meet het de synchronisatiestand en stopt het zichzelf met SIGKILL: ervoor
   (de COMMIT loopt nooit) of erna (de COMMIT is echt uitgevoerd).

   node collectie-snelpad-killkind.js <snel|traag> <voor-commit|na-commit> <ja|nee>

   De melding gaat synchroon naar het bestand in KILL_UIT, zodat zij er ook na
   de kill staat. Geen productaanroeper: het pad wordt hier alleen gemeten. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { DatabaseSync } = require('node:sqlite');
const [pad, moment, duurzaam] = process.argv.slice(2);
assert.ok(['snel', 'traag'].includes(pad) && ['voor-commit', 'na-commit'].includes(moment) && ['ja', 'nee'].includes(duurzaam));

const dbm = require('../../server/db');
const snelpad = require('../../server/db/collectie-snelpad');
dbm.load();
const waarheid = dbm.db.data.betaalWaarheid;
assert.deepEqual(Object.keys(waarheid), ['BW-1', 'BW-2'], 'het kind begint op de opslag die de toets klaarzette');
waarheid['BW-3'] = { id: 'BW-3', actor: 'acc:1', centen: 1003, valuta: 'eur', status: 'AANGEMAAKT',
  gebeurtenissen: [{ nr: 1, soort: 'AANGEMAAKT', zegel: 'z3' }], terugbetaaldCenten: 0 };
waarheid['BW-1'].status = 'BEVESTIGD';

const meld = extra => fs.writeFileSync(process.env.KILL_UIT, JSON.stringify({ ...snelpad.meting(), ...extra }));
const stand = kv => kv.prepare('PRAGMA synchronous').get().synchronous;
const echt = DatabaseSync.prototype.exec;
/* `staand` is de synchronisatiestand van de opslag voordat de verversing iets
   deed: de eerste aanraking van de verbinding leest hem, nog voor zij loopt. */
let staand = null;
DatabaseSync.prototype.exec = function (sql) {
  if (staand === null) staand = stand(this);
  if (sql !== 'COMMIT') return echt.call(this, sql);
  const bijCommit = stand(this);
  if (moment === 'na-commit') echt.call(this, sql);
  meld({ staand, bijCommit });
  process.kill(process.pid, 'SIGKILL');
};
dbm.bewerkCollectie({ betaalWaarheid: 'kaart' }, pad === 'snel' ? dbm.bewerkCollectie.alleenVerversen : () => {},
  duurzaam === 'ja' ? { duurzaam: true } : undefined);
// Hier hoort het kind nooit te komen: de verversing eindigt altijd in een COMMIT.
meld({ teruggekeerd: true });
process.exit(3);
