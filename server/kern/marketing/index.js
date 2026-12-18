/* ============================================================================
   HET MARKETINGTEAM VAN EEN ZAAK -- een laag in WorkOS (MARKETING.md).

   Drie dingen zijn nieuw: het merkdossier (./dossier.js), de marketingbalie
   (./balie.js) en, later, de marketingochtend. De eerste agents staan in
   ./agents.js. De agents van het team zijn geen
   apps maar voorstelmakers: zij leggen een voorstel op de balie, en wie het
   uitvoert is de bestaande eigenaar van de uitgang. Die eigenaar wordt
   aangereikt (`uitgangen`), niet opgehaald -- zie de kop van ./balie.js. */
'use strict';

module.exports = ({ db, save, schoon, uitgangen }) => {
  const dossier = require('./dossier')({ db, save, schoon });
  const balie = require('./balie')({ db, save, schoon, dossier, uitgangen });
  const agents = require('./agents')({ schoon, dossier, balie });
  return { dossier, balie, agents };
};
