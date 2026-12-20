/* ============================================================================
   HET MARKETINGTEAM VAN EEN ZAAK -- een laag in WorkOS (MARKETING.md).

   Drie dingen zijn nieuw: het merkdossier (./dossier.js), de marketingbalie
   (./balie.js) en de marketingochtend
   (./ochtend.js), een lezing zonder eigen opslag. De eerste agents staan in
   ./agents.js. De agents van het team zijn geen
   apps maar voorstelmakers: zij leggen een voorstel op de balie, en wie het
   uitvoert is de bestaande eigenaar van de uitgang. Die eigenaar wordt
   aangereikt (`uitgangen`), niet opgehaald -- zie de kop van ./balie.js. */
'use strict';

/* De hashketen van het huis wordt hier aangereikt aan het journaal (./journaal.js). */
const keten = require('../../lib/keten');

module.exports = ({ db, save, schoon, uitgangen }) => {
  const journaal = require('./journaal')({ db, keten });
  const dossier = require('./dossier')({ db, save, schoon, journaal });
  const balie = require('./balie')({ db, save, schoon, dossier, uitgangen, journaal });
  const agents = require('./agents')({ schoon, dossier, balie });
  const ochtend = require('./ochtend')({ balie });
  return { dossier, balie, agents, ochtend };
};
