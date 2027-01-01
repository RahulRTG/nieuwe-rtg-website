'use strict';
/* DE BEZORGKOSTEN BIJ EEN RETOUR (besluit van de eigenaar, 1 januari 2027). Stuurt een lid
   de HELE bestelling binnen de bedenktijd terug, dan krijgt hij ook terug wat hij voor de
   bezorging betaalde. De zaak draagt dat.

   - Heel betekent: elk stuk is binnen de bedenktijd als retour aangevraagd en voor elk stuk
     gaat er geld terug. Een lid vraagt per artikel; het artikel dat als LAATSTE wordt
     afgehandeld, neemt de bezorgkosten mee, en dat gebeurt een keer per bestelling.
   - De grond doet er niet toe: wie iets kapots terugstuurt, is niet slechter af dan wie
     spijt heeft.
   - De bedenktijd is veertien dagen na de dag van ontvangst. Valt de laatste dag in het
     weekend, dan telt de maandag nog mee. RTG kent geen lijst met feestdagen. */
const { datumIn } = require('../tijdzone');

const BEDENKTIJD_DAGEN = 14, DAG = 86400000;

function laatsteDag(geleverdAt) {
  const d = new Date(Date.parse(datumIn(geleverdAt) + 'T12:00:00Z') + BEDENKTIJD_DAGEN * DAG);
  const weekend = { 6: 2, 0: 1 }[d.getUTCDay()] || 0;
  return new Date(d.getTime() + weekend * DAG).toISOString().slice(0, 10);
}
const sleutelVan = x => x.koopbaarId + '|' + (x.vsku || '');
const perStuk = rijen => rijen.reduce((m, x) => m.set(sleutelVan(x), (m.get(sleutelVan(x)) || 0) + (Number(x.aantal) || 0)), new Map());

/* Hoeveel centen er bij DEZE retour voor de bezorging terug moeten; nul als het niet kan.
   `bestelling` komt van het domein zelf, `andere` zijn de overige retouren erop. */
function bezorgTerug(r, bestelling, andere) {
  const centen = Math.round(Number(bestelling && bestelling.centen) || 0);
  if (!(centen > 0) || !bestelling.geleverdAt || !(bestelling.delen || []).length) return 0;
  if (andere.some(x => x.besluit && x.besluit.bezorgCenten > 0)) return 0;
  const grens = laatsteDag(bestelling.geleverdAt);
  const terug = perStuk([r, ...andere.filter(x => x.stand === 'afgehandeld' && x.besluit && x.besluit.geldTerug)]
    .filter(x => datumIn(new Date(x.at).toISOString()) <= grens));
  for (const [k, n] of perStuk(bestelling.delen)) if ((terug.get(k) || 0) < n) return 0;
  return centen;
}

module.exports = { bezorgTerug, laatsteDag, BEDENKTIJD_DAGEN };
