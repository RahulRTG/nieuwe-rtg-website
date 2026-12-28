/* De demo-opruiming van ./index.js, NADAT PostgreSQL de gedeelde stand heeft geladen.

   Bij het starten ziet initRealtime() alleen de lokale stand van voor het laden, en accounts wijzigen
   in productie alleen binnen een vastlegging. Hier staat de gedeelde stand er wel. Zaken, personeel en
   sessies gaan in een keer weg, of niet. Is er net een andere accountwijziging bezig, dan wacht hij die af. */
'use strict';
const { voer } = require('../../db/achtergrondverzoek');
const { wachtVrij } = require('../../accounts/transactie');
const { ruimDemozakenOp } = require('./index');

module.exports = async function ruimNaLaden({ db, save, accounts, DEMO, pogingen = 25 }) {
  if (!db.writable) return;
  for (let i = 1; ; i++) {
    try { return await voer(() => ruimDemozakenOp({ db, save, accounts, DEMO })); }
    catch (e) {
      if (!e || e.code !== 'PG_ACCOUNTS_BEZET' || i >= pogingen) throw e;
      await wachtVrij();
    }
  }
};
