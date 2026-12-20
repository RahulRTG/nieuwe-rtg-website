'use strict';
/* Een echte FULL-WAL-write bevestigt ook eerdere NORMAL-frames zonder een
   oude leessnapshot weg te wachten. De fysieke tik verandert geen collectie-
   versie. De bestaande meta-tabel en haar ver-rij blijven achterwaarts leesbaar.
   https://sqlite.org/wal.html#performance_considerations */
const SQL = "INSERT INTO meta(k,v) VALUES('_duurzaam',1) ON CONFLICT(k) DO UPDATE SET v=CASE WHEN v=0 THEN 1 ELSE 0 END";

function tikDuurzameBarriere(statement) {
  if (statement.run().changes !== 1) throw new Error('SQLite heeft de fysieke duurzaamheidsbarriere niet geschreven.');
}

function bevestigDuurzameBarriere(kv, statement) {
  if (![2, 3].includes(kv.prepare('PRAGMA synchronous').get().synchronous)) return false;
  kv.exec('BEGIN IMMEDIATE');
  try { tikDuurzameBarriere(statement); kv.exec('COMMIT'); return true; }
  catch (e) { try { kv.exec('ROLLBACK'); } catch (_) {} return false; }
}

module.exports = { SQL, tikDuurzameBarriere, bevestigDuurzameBarriere };
