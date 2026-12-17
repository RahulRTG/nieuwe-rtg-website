'use strict';
/* De ene lezer van een kv-sleutel buiten de opslagmotor.

   Een omgezette collectie (./deelrijen.js) heeft als val een kopregel en haar
   inhoud in kv_deel. Wie 'SELECT val FROM kv' rechtstreeks leest en
   ontsleutelt, krijgt dan geen JSON maar een kopregel. Elk script en elke toets
   die zo een registreerbare sleutel leest, gaat daarom hierdoorheen: een
   kopregel wordt samengesteld, elke andere val alleen ontsleuteld.

   dbOrPad is een open DatabaseSync of het pad van store.db; een pad wordt
   alleen-lezen geopend en weer gesloten. null bij geen rij of een grafsteen. */
const kluis = require('../kluis');
const deelrijen = require('./deelrijen');

// Een al gelezen kv-val van `sleutel` als leesbare tekst.
function kvTekst(db, sleutel, val) {
  if (val == null) return null;
  // De rijen komen samen met de kop uit een momentopname, dus opnieuw gelezen.
  return deelrijen.isKop(val) ? deelrijen.lees(db, sleutel)?.tekst ?? null : kluis.ontsleutel(val);
}

function leesKvTekst(dbOrPad, sleutel) {
  const eigen = typeof dbOrPad === 'string';
  const db = eigen ? new (require('node:sqlite').DatabaseSync)(dbOrPad, { readOnly: true }) : dbOrPad;
  try {
    const r = db.prepare('SELECT val, deleted FROM kv WHERE key = ?').get(sleutel);
    return !r || r.deleted ? null : kvTekst(db, sleutel, r.val);
  } finally { if (eigen) db.close(); }
}

module.exports = { leesKvTekst, kvTekst };
