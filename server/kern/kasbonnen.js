/* DE KASLIJST INKORTEN ZONDER EEN OPEN REKENING WEG TE GOOIEN.

   De kassa bewaart per zaak de laatste driehonderd bonnen, en acht plekken
   deden dat elk met een eigen `.slice(0, 300)`. Op die lijst staan ook de
   KAMERLASTEN van een hotel: logies, minibar en roomservice die pas bij de
   check-out worden afgerekend. Een kamerlast is dus geen afgeronde bon maar een
   open post, en de slice maakte geen verschil: na driehonderd nieuwere bonnen
   viel hij van de lijst, de check-out zag "niets open" en de gast vertrok
   zonder te betalen -- zonder dat iemand het kon terugvinden.

   Een open kamerlast blijft nu staan tot hij is afgerekend, hoe oud hij ook
   is. Al het andere gedrag is gelijk gebleven: de grens voor afgeronde bonnen
   is dezelfde. Een plek, zodat een negende schrijver dit niet opnieuw vergeet. */
'use strict';

const MAX_BONNEN = 300;
const openKamerlast = b => !!b && b.method === 'kamer' && !b.settled;

function kortKaslijst(lijst, max) {
  const grens = max || MAX_BONNEN;
  const rij = Array.isArray(lijst) ? lijst : [];
  if (rij.length <= grens) return rij;
  const staart = rij.slice(grens).filter(openKamerlast);
  return staart.length ? rij.slice(0, grens).concat(staart) : rij.slice(0, grens);
}

// een nieuwe bon vooraan op de lijst van de zaak
function zetBon(db, code, bon) {
  db.data.posSales[code] = kortKaslijst([bon].concat(db.data.posSales[code] || []));
}

module.exports = { kortKaslijst, zetBon, openKamerlast, MAX_BONNEN };
