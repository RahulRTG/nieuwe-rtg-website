/* RTG ASSETS: DE WACHTLIJST, ALS EEN WACHTENDE WEGGAAT (AVG art. 17), gevraagd door
   ../vergeten/eigenladen.js.

   Stapt iemand uit, dan neemt de eerste op de wachtlijst zijn ticket over en betaalt het
   (./gebruik.js). Stond daar een gewist lid, dan ging het ticket naar niemand en kwam er van
   de betaling niets. Hij gaat er dus af en de volgende schuift op.

   ZIJN TICKETS, ZIJN DAGEN EN ZIJN TERUGKOOP BLIJVEN STAAN. Een ticket is geld waard; wat
   ermee gebeurt als de eigenaar weggaat, is niet hier te beslissen. */
'use strict';
const doorgang = require('../vergeten/doorgang');

module.exports = ({ db }) => function assetsVergeet(key) {
  const wachtend = doorgang(db)('assetWachtlijst');
  for (let n = key && Array.isArray(wachtend) ? wachtend.length - 1 : -1; n >= 0; n--) {
    if (wachtend[n] && wachtend[n].key === key) wachtend.splice(n, 1);
  }
};
