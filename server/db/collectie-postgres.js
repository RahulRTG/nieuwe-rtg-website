/* Kleine poort van de opslagorchestrator naar de echte PostgreSQL-
   collectietransactie. */
'use strict';

const context = require('./verzoekcontext');
const state = require('./state');
const verzoekspoor = require('./verzoekspoor');
const contractVan = require('./collectie-contract');

module.exports = ({ store, db, motor, klaar }) => async function collectieSlotPostgres(sleutel, werk, opties) {
  const contract = contractVan(sleutel, werk);
  const pg = motor();
  /* PG_ONGEZOND, en die code draagt hier betekenis. Deze fout ontstaat juist
     WANNEER de schrijfpoort al dicht staat, dus hij is een gevolg en geen
     oorzaak. postgres-verzoeken.js gebruikt de code om hem niet als tweede
     storingsreden te tellen en zo de echte oorzaak niet te overschrijven; de
     poort blijft er onverkort dicht van. */
  if (store !== 'postgres' || !pg || !klaar() || !db.writable)
    throw Object.assign(new Error('De gedeelde PostgreSQL-opslag is nog niet schrijfbaar.'),
      { code: 'PG_ONGEZOND' });
  /* EEN LEGE LIJST IS EEN LIJST. Een aanroeper met een lijst zet die vlak voor
     deze stap neer (eigencollectie.bak), maar binnen een verzoek staat zij dan in
     de werkkopie en niet in de gedeelde stand. Op een verse database kreeg de
     bewerker daardoor de standaardkaart; hij gooide, en die fout sloot de
     schrijfpoort voor iedereen: geen eerste kantooruitnodiging, geen eerste
     Meet-kamer. Alleen de lege vorm gaat mee, en alleen als de bak nergens staat. */
  const gedeeld = state.getRuweData(), eerste = contract.sleutels[0];
  if (!contract.getypeerd && gedeeld[eerste] == null) {
    const werkkopie = db.data[eerste];
    if (Array.isArray(werkkopie) && !werkkopie.length) gedeeld[eerste] = [];
  }
  /* Het auditspoor van het verzoek gaat mee in DEZE transactie (audit P0-1,
     ./verzoekspoor.js): geen vastgelegde mutatie zonder haar spoor. */
  const spoor = verzoekspoor.voorVroegeCommit(contract.sleutels, state.getRuweData());
  // Een expliciete domeinstap kan al geopende accountwerkkopieën samen met
  // haar claim bevestigen. Zonder deze keuze blijft de responsecommit eigenaar.
  const deelnemers = opties && opties.verzoekdeelnemers === true
    ? context.deelnemersMetWerk(context.huidige()) : [];
  const uit = await pg.bewerkCollectie(sleutel, state.getRuweData(), werk, spoor, opties, deelnemers);
  context.eigenCommit(contract.sleutels);
  verzoekspoor.naVroegeCommit(spoor);
  return uit;
};
