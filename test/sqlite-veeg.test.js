/* ============================================================================
   WEG UIT DE RIJ IS NOG NIET WEG UIT HET BESTAND (server/db/sqlite-checkpoint.js).

   SQLite geeft de ruimte van een vervangen waarde vrij en laat de inhoud staan.
   Sinds 27 december 2026 wist server/db/sqlite.js die ruimte meteen
   (secure_delete). Een bestand van een oudere versie heeft de resten nog, en dat
   bootst de opstelling na.
   Voor de meeste waarden doet dat er niet toe; voor een geheim dat bij de start
   uit de opslag gaat wel (kern/sleutelwoorden-kluis.js). Deze toets leest de
   bytes van het echte bestand, en legt eerst vast dat de oude waarde er zonder
   vegen inderdaad nog in staat: anders bewijst de rest niets.
   Draai los: node --test test/sqlite-veeg.test.js
   ========================================================================== */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const proef = require('./lib/audit-rijen-fixture');

const GEHEIM = 'kale-waarde-die-weg-moet';
function opstelling(t) {
  const veel = Array.from({ length: 400 }, (_, i) => GEHEIM + '-' + i);
  const p = proef(t, { woorden: { veel }, blijft: { ja: true } });
  const inBestand = () => ['store.db', 'store.db-wal'].filter((f) => {
    try { return fs.readFileSync(path.join(p.dir, f)).includes(GEHEIM); } catch (e) { return false; }
  });
  p.db.data.woorden = { weinig: 1 }; p.save();
  assert.equal(p.checkpointSqlite(), true);
  assert.ok(!JSON.stringify(p.lees('woorden')).includes(GEHEIM), 'uit de rij is hij weg');
  assert.deepEqual(inBestand(), [], 'en bij deze versie meteen ook uit het bestand');
  // Zoals een oudere versie het achterliet.
  p.conn.exec('PRAGMA secure_delete=OFF; CREATE TABLE oud(v TEXT)');
  p.conn.prepare('INSERT INTO oud VALUES (?)').run(JSON.stringify(veel));
  p.conn.exec('DROP TABLE oud');
  assert.equal(p.checkpointSqlite(), true);
  assert.deepEqual(inBestand(), ['store.db'], 'maar daar staat hij nog in het bestand');
  return { ...p, inBestand, veeg: require('../server/db/sqlite').veegSqlite };
}

test('na het vegen staat de oude waarde ook niet meer in het bestand, en de rest nog wel', (t) => {
  const p = opstelling(t);
  assert.equal(p.veeg(), true);
  assert.deepEqual(p.inBestand(), []);
  assert.deepEqual([p.lees('woorden'), p.lees('blijft')], [{ weinig: 1 }, { ja: true }]);
  p.db.data.blijft.ja = 'later'; p.save();   // en er is daarna gewoon in te schrijven
  const vers = p.kind(`const s=require('./server/db/sqlite').loadSqlite();process.stdout.write(JSON.stringify([s.woorden,s.blijft]));`);
  assert.equal(vers.status, 0, vers.stderr);
  assert.deepEqual(JSON.parse(vers.stdout), [{ weinig: 1 }, { ja: 'later' }]);
});

test('houdt een ander proces het bestand vast, dan zegt hij dat het niet gelukt is', (t) => {
  const p = opstelling(t);
  p.conn.exec('BEGIN'); p.lees('blijft');
  try { assert.equal(p.veeg(), false); } finally { p.conn.exec('ROLLBACK'); }
  assert.equal(p.veeg(), true, 'en daarna lukt het alsnog');
  assert.deepEqual(p.inBestand(), []);
});

test('een opslag die niet op SQLite staat wordt er niet voor geopend', () => {
  const wal = require('../server/db/sqlite-checkpoint')({ verbinding: () => null, saveSqlite() { throw new Error('niet schrijven'); } });
  assert.equal(wal.veegSqlite(), true);
});
