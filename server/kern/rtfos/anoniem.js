/* Foundation OS, deel "anoniem": een regel van een melder die anoniem blijft.

   Regel 3 van ./integriteit.js: geen sleutel van de melder, nergens. Zonder
   sleutel verraadt het uur hem nog. Wie dezelfde seconde in een ander spoor
   vindt, of in het auditspoor ziet wie er vlak voor en vlak na bezig was, heeft
   hem alsnog, en in een kleine stad is dat er een.

   Zo'n regel draagt daarom alleen zijn dag, en ligt aan het begin van die dag.
   Wat er overblijft is de dag, de stad en wat de melder zelf schreef. */
'use strict';

const { dag, dagVan } = require('../../lib/burgerpad');

const NAAM = 'anoniem';

/* Op de plek waar zijn dag begint. Het auditspoor staat nieuwste vooraan, het
   meldingenregister nieuwste achteraan. */
function legIn(lijst, regel, nieuwsteVooraan) {
  const binnenDeDag = (r) => r && String(r.at || '') >= regel.at;
  let i = nieuwsteVooraan ? 0 : lijst.length;
  if (nieuwsteVooraan) while (i < lijst.length && binnenDeDag(lijst[i])) i++;
  else while (i > 0 && binnenDeDag(lijst[i - 1])) i--;
  lijst.splice(i, 0, regel);
}

/* De regels van voor 22 december 2026 (../../opzet/stemgeheim-overgang.js). */
const oud = (r) => !!r && (r.wie === NAAM || r.anoniem === true) && r.at !== dagVan(r.at);
const lijsten = (r) => [[r && r.audit, true], [r && r.incidenten, false]].filter(([l]) => Array.isArray(l));
const nodig = (r) => lijsten(r).some(([l]) => l.some(oud));
function zetOm(r) {
  for (const [lijst, nieuwsteVooraan] of lijsten(r)) {
    for (const regel of lijst.filter(oud)) {
      lijst.splice(lijst.indexOf(regel), 1);
      legIn(lijst, { ...regel, at: dagVan(regel.at) }, nieuwsteVooraan);
    }
  }
}

module.exports = { NAAM, dag, legIn, nodig, zetOm };
