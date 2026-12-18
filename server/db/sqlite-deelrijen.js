'use strict';
/* De deelrijenkant van de SQLite-save (./sqlite-save.js) voor een
   geregistreerde collectie (./deelrijen.js).

   SAMENVOEGEN bij een externe wijziging: een ander proces schreef de collectie
   sinds onze laatste versie (rij.ver > toegepast). Net als bij een blob voegen
   we per item samen met merge3, in hetzelfde BEGIN IMMEDIATE-schrijfslot. De
   basis is wat wij het laatst op schijf wisten: het memo bij een omgezette
   collectie, laatsteJson bij een blob. Die van hen komt uit de rijen (of uit
   hun blob), in een momentopname. Het plan daarna rekent tegen wat er NU op
   schijf staat, dus tegen het memo uit die rijen; staat er bij hen een blob,
   dan is het een plan zonder memo, dat alles opnieuw schrijft. Zette een ander
   proces de collectie om terwijl wij haar als blob kenden, dan volgen wij:
   een blob over hun kopregel zou de trigger toch weigeren.
   Na de samenvoeging is de collectie een ANDER object: de voorcheck krijgt de
   maten van de nieuwe inhoud. Geeft { p, m } bij deelrijen, of { j } als het
   een blob blijft.

   NA DE COMMIT krijgt het memo het plan, in ./sqlite-save.js meteen naast
   laatsteJson (een ROLLBACK komt daar nooit). Als laatste kijkt het
   toetsorakel of de schijf de bedoelde tekst samenstelt. */
const deelrijen = require('./deelrijen');
const { melder } = require('./botsing'); // C6: een botsing is hoorbaar

function samenvoeg({ kvdb, db, k, p, m, laatsteJson, merge3, ser, voorcheck }) {
  const hun = deelrijen.lees(kvdb, k);
  const base = p ? m && deelrijen.memoTekst(k, m) : laatsteJson.get(k);
  const samen = merge3(base === undefined ? undefined : JSON.parse(base), db.data[k], JSON.parse(hun.tekst), melder(k));
  db.data[k] = samen;
  if (!p && !hun.memo) {
    const j = JSON.stringify(samen);
    voorcheck.onthoud(k, j.length, samen);
    return { j };
  }
  const uit = { m: hun.memo, p: deelrijen.plan(k, samen, hun.memo, ser) };
  voorcheck.onthoud(k, uit.p.lengte, samen);
  return uit;
}

// vastgelegd: [k, kopregel of json, versie, plan, memo] uit de save
function orakel(vastgelegd, kvdb, db, mutaties) {
  for (const [k, , , p] of vastgelegd) if (p) deelrijen.orakel(kvdb, k, () => mutaties.serialiseerVoorOpslag(db.data[k], k), p.lengte);
}

module.exports = { samenvoeg, orakel };
