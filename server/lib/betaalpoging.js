/* EEN BETAALPOGING ONTHOUDEN TOT ER UITSLUITSEL IS (nalezen van 31 december 2026).

   Valt het antwoord van RTG Pay weg, dan weet de rij niet of er is betaald. `poging` staat
   erop voor er geld beweegt en gaat er pas af als RTG Pay ja of nee zegt. Zolang hij er
   staat zegt geen scherm dat er niets is afgeschreven, en vraagt de ronde van dat domein om
   het bewijs, ook als de bestelling, het verblijf of de rit al is gestopt.

   Een weggevallen antwoord eindigt voor het lid in een 5xx, en op PostgreSQL bewaart zo'n
   verzoek niets. Daarom `blijvend`: het merk blijft staan, wat het antwoord ook wordt.
   Alleen dit merk staat hier; het bewijs en de terugbetaling zijn van het domein. */
'use strict';
const { blijvend } = require('../db/blijvend');

module.exports = ({ vind, save, vak = r => r, veld = 'poging' }) => {
  const begin = (id, poging) => blijvend(() => { const r = vind(id), v = r && vak(r); if (v && !v[veld]) { v[veld] = poging; save(); } });
  const einde = id => blijvend(() => { const r = vind(id), v = r && vak(r); if (v && v[veld]) { delete v[veld]; save(); } });
  /* Voor een betaling waarvan RTG Pay de ontvangst onder de sleutel van de rij zelf bewaart
     (lidacties/betalen.js en ritbetalen.js). Daar kan de ronde zonder merk navragen, dus er
     hoeft niets vooraf vast: het merk komt er alleen als er geen ja of nee was en RTG Pay er
     ook nog niets van weet (`kent`). */
  async function rond(id, poging, kent, doe) {
    let uit;
    try { uit = await doe(); } catch (e) { if (!kent()) begin(id, poging); throw e; }
    const v = vind(id);
    if (uit.status >= 500) { if (!kent()) begin(id, poging); } else if (uit.code !== 'BETAALBEWIJS_CONFLICT' && v && vak(v)[veld]) einde(id);
    return uit;
  }
  return { begin, einde, rond };
};
