'use strict';
/* De lezer van kv buiten de opslagmotor. Omgezet (./deelrijen.js): de val is
   een kopregel en de inhoud staat in kv_deel. Wie een registreerbare of
   willekeurige sleutel leest, doet dat hier (de poort:
   test/deelrijen-opslag.test.js). De soort van een deel komt uit het skelet.
   dbOrPad: een DatabaseSync of het pad van store.db. k: de kluis. null: geen
   rij of een grafsteen. */
const kluis = require('../kluis');
const { LEES, aad, isKop, leesKop } = require('./deelrijen');
const { samenstel } = require('./deelrijen-plan');

// Een val als tekst; een kopregel opnieuw, met de rijen.
function kvTekst(db, sleutel, val, k = kluis) {
  if (!isKop(val)) return k.ontsleutel(val);
  const rijen = db.prepare(LEES).all(sleutel), i = rijen.findIndex(r => r.deel === null);
  if (i < 0 || rijen[i].volg) return null;
  const [kv] = rijen.splice(i, 1);
  return !isKop(kv.val) ? k.ontsleutel(kv.val) : samenstel(sleutel, leesKop(kv.val), null, rijen,
    (d, id, v) => k.ontsleutelGebonden(v, aad(sleutel, d, id))).tekst;
}

// Een eigen leestransactie (een lezer commit niets), tenzij er al een loopt.
function metDb(dbOrPad, werk) {
  const pad = typeof dbOrPad == 'string', db = pad ? new (require('node:sqlite').DatabaseSync)(dbOrPad, { readOnly: true }) : dbOrPad, eigen = !db.isTransaction;
  try { if (eigen) db.exec('BEGIN'); return werk(db); } finally { if (pad) db.close(); else if (eigen) db.exec('ROLLBACK'); }
}

const leesKvTekst = (dbOrPad, sleutel, k) => metDb(dbOrPad, db => {
  const r = db.prepare('SELECT val, deleted FROM kv WHERE key = ?').get(sleutel);
  return !r || r.deleted ? null : kvTekst(db, sleutel, r.val, k);
});

// Alle rijen, op sleutel: { key, ver, deleted, tekst }.
const kvTeksten = (dbOrPad, k) => metDb(dbOrPad, db => db.prepare('SELECT key, ver, deleted, val FROM kv ORDER BY key')
  .all().map(({ val, ...r }) => ({ ...r, tekst: r.deleted ? null : kvTekst(db, r.key, val, k) })));

module.exports = { leesKvTekst, kvTekst, kvTeksten };
