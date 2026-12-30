/* DE LUSSEN VAN DE RTFOUNDATION (december 2026). Geen ervan bewaart een antwoord:
   de stand op de rij zelf weigert de tweede keer. */
'use strict';
const stand = (waarom) => ({ nietIdempotent: true, waarom });

const SLEUTELS = {
  'POST /api/rtf/eigen-ingang/bekijk': { leest: true },
  'POST /api/rtf/eigen-ingang/kies': stand('de link en elke oude sessie sluiten bij de eerste keuze; daarna 404')
};
module.exports = { SLEUTELS };
