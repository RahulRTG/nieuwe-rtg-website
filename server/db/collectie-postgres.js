/* Kleine poort van de opslagorchestrator naar de echte PostgreSQL-
   collectietransactie. */
'use strict';

const context = require('./verzoekcontext');
const state = require('./state');
const verzoekspoor = require('./verzoekspoor');
const contractVan = require('./collectie-contract');

module.exports = ({ store, db, motor, klaar }) => async function collectieSlotPostgres(sleutel, werk, opties, stap) {
  const contract = contractVan(sleutel, werk, opties);
  if (contract.vergelijk) {
    contract.vergelijk.poort(store);
    sleutel = contract.invoer; opties = contract.opties;
  }
  const pg = motor();
  /* PG_ONGEZOND, en die code draagt hier betekenis. Deze fout ontstaat juist
     WANNEER de schrijfpoort al dicht staat, dus hij is een gevolg en geen
     oorzaak. postgres-verzoeken.js gebruikt de code om hem niet als tweede
     storingsreden te tellen en zo de echte oorzaak niet te overschrijven; de
     poort blijft er onverkort dicht van. */
  if (store !== 'postgres' || !pg || !klaar() || !db.writable)
    throw Object.assign(new Error('De gedeelde PostgreSQL-opslag is nog niet schrijfbaar.'),
      { code: 'PG_ONGEZOND' });
  /* Het auditspoor van het verzoek gaat mee in DEZE transactie (audit P0-1,
     ./verzoekspoor.js): geen vastgelegde mutatie zonder haar spoor. En wat het
     verzoek zelf al in deze collecties had gezet, gaat ook mee: de bewerker ziet
     het, zoals op de JSON-opslag. Daar hoort de lege lijst bij die een aanroeper
     vlak voor deze stap klaarlegt (eigencollectie.bak); zonder die lijst kreeg de
     bewerker op een verse database een kaart en gooide hij: geen eerste
     kantooruitnodiging, geen eerste Meet-kamer. */
  const spoor = verzoekspoor.voorVroegeCommit(contract.sleutels, state.getRuweData(), opties && opties.mee);
  // Een expliciete domeinstap kan al geopende accountwerkkopieën samen met
  // haar claim bevestigen. Zonder deze keuze blijft de responsecommit eigenaar.
  const deelnemers = opties && opties.verzoekdeelnemers === true
    ? context.deelnemersMetWerk(context.huidige()) : [];
  const uit = await pg.bewerkCollectie(sleutel, state.getRuweData(), werk, spoor, opties, deelnemers, stap);
  // Een bevestigde rollback heeft geen eigen commit of geschreven auditspoor.
  if (require('./collectie-afwijzing').afgewezen(uit)) return uit;
  context.eigenCommit(contract.sleutels, spoor);
  verzoekspoor.naVroegeCommit(spoor);
  return uit;
};
