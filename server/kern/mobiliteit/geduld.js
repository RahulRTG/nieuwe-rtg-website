/* EVEN WACHTEN ALS DE OPSLAG DICHT IS. Bewaart een klus op de achtergrond iets, of ging er
   een commit mis, dan neemt PostgreSQL een tel niets aan (../../db/postgres-verzoeken.js) en
   geeft een vastlegging PG_ONGEZOND. Er is dan nog niets gebeurd, dus dezelfde stap mag nog
   eens. Wie een keer iets vastlegt, kan het zelf opnieuw doen. Een hele reis en een kaartje
   bestaan uit veel stappen achter elkaar, en strandden daardoor halverwege.

   HET GEDULD GELDT PER STORING en niet per stap. Is de opslag drie seconden weg, dan wacht
   niemand meer: elke volgende stap geeft meteen de fout, zoals zonder dit bestand. Lukt er
   weer een stap, dan is die storing voorbij, ook als de volgende er vlak op volgt. */
'use strict';
const GEDULD_MS = 3000, PAUZE_MS = 100, NIEUW_NA_MS = 1000;
let sinds = 0, laatst = -Infinity;

function wachtNog() {
  const nu = performance.now();
  if (nu - laatst > NIEUW_NA_MS) sinds = nu;   // een tijd niets gemerkt: dit is een nieuwe keer
  laatst = nu;
  return nu - sinds < GEDULD_MS;
}

module.exports = stap => async (...wat) => {
  for (;;) {
    try { const uit = await stap(...wat); laatst = -Infinity; return uit; }
    catch (e) { if (!e || e.code !== 'PG_ONGEZOND' || !wachtNog()) throw e; }
    await new Promise(klaar => setTimeout(klaar, PAUZE_MS));
  }
};
