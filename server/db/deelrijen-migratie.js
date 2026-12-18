'use strict';
/* DE OPSTARTMIGRATIE NAAR DEELRIJEN (./deelrijen.js).

   Bij het laden zet een schrijvend proces elke geregistreerde collectie die
   nog als hele blob in kv staat om, in EEN transactie per collectie via
   ./sqlite-duurzaam.js (FULL voor die commit):
   1. het skelet en de rijen schrijven (deelrijen.schrijf; een plan zonder
      memo zet de sleutel daarbij in kv_deel_merk);
   2. ze teruglezen, ontsleutelen en samenstellen met de kopregel die we
      gaan zetten;
   3. eisen dat dat letterlijk de ontsleutelde blob is. Anders ROLLBACK: de
      blob blijft staan, met een waarschuwing en een tel in `teller`;
   4. de kopregel zetten met een verse versie, zodat een ander proces de
      omzetting in zijn poll ziet en zijn memo uit de rijen laadt;
   5. COMMIT.
   Elke fout in die transactie geldt als mislukt: liever een blob die blijft
   dan een opstart die stopt. Een collectie die als blob blijft staan, blijft
   in dit proces ook als blob bewaard (zie ./sqlite-saveplan.js), tot een
   volgende opstart haar wel kan omzetten.

   Twee processen die tegelijk opstarten: de tweede wacht op het schrijfslot
   en ziet in zijn eigen transactie dat de kopregel er al staat. Zonder
   registratie doet dit bestand niets. */
const kluis = require('../kluis');
const deelrijen = require('./deelrijen');
const duurzaam = require('./sqlite-duurzaam');

const teller = { omgezet: 0, mislukt: 0 };
const nogBlob = r => !!r && !r.deleted && r.val != null && !deelrijen.isKop(r.val);

function zetOm(kvdb, k, { lees, bump, huidig, up }) {
  kvdb.exec('BEGIN IMMEDIATE');
  try {
    const rij = lees.get(k);
    if (!nogBlob(rij)) { kvdb.exec('ROLLBACK'); return { committed: false }; }
    const blob = kluis.ontsleutel(rij.val);
    const p = deelrijen.plan(k, JSON.parse(blob), null);
    bump.run();
    const v = huidig.get().v, kop = deelrijen.maakKop(v, p.delen);
    deelrijen.schrijf(kvdb, p);
    if (deelrijen.samenstel(k, kop, deelrijen.rijen(kvdb, k)).tekst !== blob) throw new Error('teruggelezen tekst wijkt af van de blob');
    up.run(k, kop, v);
    kvdb.exec('COMMIT');
    return { committed: true };
  } catch (e) {
    try { kvdb.exec('ROLLBACK'); } catch (x) { /* de transactie was al weg */ }
    teller.mislukt++;
    console.warn('[db] deelrijen: ' + k + ' blijft een blob, migratie teruggedraaid: ' + e.message);
    return { committed: false };
  }
}

/* `statements` zijn die van ./sqlite.js. Een no-op vraagt geen barriere:
   er is niets dat duurzaam moet. Wat er gebeurde, telt `teller`. */
function migreer(kvdb, statements) {
  for (const k of deelrijen.namen()) {
    // Eerst goedkoop kijken: geen FULL-commit voor wat al om is.
    if (!nogBlob(statements.lees.get(k))) continue;
    let uit;
    try { uit = duurzaam(kvdb, () => zetOm(kvdb, k, statements), () => false); }
    catch (e) {
      teller.mislukt++;
      console.warn('[db] deelrijen: ' + k + ' blijft een blob: ' + e.message);
      continue;
    }
    if (uit.committed) teller.omgezet++;
  }
}

module.exports = { migreer, teller };
