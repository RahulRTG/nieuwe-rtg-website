/* De code van de telefoon bij een wachtwoordherstel: NAKIJKEN EN TELLEN IN EEN STAP.

   Vijf foute codes sluiten de poging. Dat slot is er pas echt als een foute gok ook na de
   weigering blijft staan, en als twee gokken die tegelijk komen allebei tellen voordat er een
   derde wordt nagekeken. Daarom een eigen collectietransactie en geen save()
   (../../db/blijvend.js zegt waarom). */
'use strict';
const klok = require('../../lib/klok');
const MAX_FOUT = 5;

const VERLOPEN = { status: 400, error: 'De code is verlopen. Vraag een nieuwe herstel-link aan.' };
const FOUT = { status: 403, error: 'Onjuiste code. Kijk in het bericht op uw telefoon.' };
const SLOT = { status: 403, error: 'Te veel foute codes. Vraag een nieuwe herstel-link aan.' };

/* Geeft null als het herstel door mag, en anders het antwoord. */
module.exports = ({ bewerkCollectie, codeHash }) => async function weiger(id, code) {
  const gok = codeHash(String(code || '').trim());
  return bewerkCollectie('herstel2fa', kast => {
    const poging = kast[id];
    if (!poging || poging.tot < klok.nu()) return VERLOPEN;
    /* Was er geen tweede kanaal, dan is de link het bewijs. De vlag komt uit dezelfde
       aanvraag die de link maakte, dus een aanvaller kan hem niet zelf zetten: hij zou eerst
       het telefoonnummer van het account moeten weghalen, en daarvoor moet hij al binnen zijn. */
    if (poging.zonderCode || poging.hash === gok) return null;
    poging.pogingen = (poging.pogingen || 0) + 1;
    if (poging.pogingen < MAX_FOUT) return FOUT;
    delete kast[id];
    return SLOT;
  });
};
