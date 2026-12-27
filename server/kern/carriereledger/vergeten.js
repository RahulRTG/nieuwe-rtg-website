/* HET CARRIERE LEDGER, deel "vergeten": WAT ER GEBEURT MET EEN LID DAT ZIJN GEGEVENS LAAT
   VERWIJDEREN (AVG art. 17), gevraagd door ../vergeten/eigenladen.js.

   Een REGEL gaat er nooit uit: dan was het ledger te poetsen (./index.js). HET HELE LEDGER gaat
   wel weg. Het is van hem, geen ander domein leest het, en wie weggaat kan zijn afschrift
   meenemen (./projectie.js).

   DE DEELCODES GAAN MEE. Zo'n code werkt tot een jaar, en al die tijd kon een vreemde nog lezen
   wat hij over zichzelf had opgeschreven. */
'use strict';
const doorgang = require('../vergeten/doorgang');

module.exports = ({ db }) => function carriereVergeet(key) {
  const tak = doorgang(db);
  const ledgers = tak('carriereLedger'), delen = tak('carriereDelen');
  if (ledgers) delete ledgers[key];
  if (Array.isArray(delen)) for (let i = delen.length - 1; i >= 0; i--) if (delen[i] && delen[i].issuer === key) delen.splice(i, 1);
};
