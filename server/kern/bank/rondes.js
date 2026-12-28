/* Periodieke bankuitvoering. Alleen bestaande rente/incasso- en opdrachtacties;
   geen grootboek of nieuwe betaalroute. Een trage ronde mag bij de volgende tik
   niet opnieuw starten. De twee soorten rondes houden hun eigen bezetvlag.
   De bestaande termijnen, volgorde en foutmelding blijven behouden.

   ELKE STAP LEGT ZICHZELF VAST. Een ronde heeft geen verzoek dat haar werk vastlegt; op
   PostgreSQL gaat de opslag dan even dicht voor iedereen. Daarom krijgt de renteronde een
   eigen vastlegging, en bij de incasso en de opdrachten ieder stuk apart: botst er een, dan
   gaan de andere door en komt deze de volgende ronde terug.

   MET DE LOSSE MOTOR (`motor`) blijven rente en incasso zoals ze waren. Daar staat een boeking
   al bij de motor voordat onze vastlegging valt. Een termijn van de incasso draagt een eigen
   sleutel en telt bij de motor dus een keer (./incasso.js), maar de rente heeft er geen: een
   tweede poging na een botsing zou haar nog eens boeken. De opdrachten mogen wel: de rail en de
   teruggang herkennen hun sleutel. */
'use strict';
const { voer } = require('../../db/achtergrondverzoek');
const { nooitStil } = require('../../lib/klokbeurt');

module.exports = (ctx) => {
  const { rente, incasso, opdrachten, motor = false, omgeving = process.env,
    zet = setInterval, wis = clearInterval, meld = bericht => console.warn(bericht) } = ctx;
  let gestopt = false;
  // een stuk van een ronde legt zichzelf vast; mislukt dat, dan gaat de rest van de ronde door
  const stuk = naam => fn => nooitStil(naam, () => voer(fn), { fout: e =>
    meld('[bank] ' + naam + ' niet vastgelegd, de volgende ronde probeert het opnieuw: ' + ((e && e.message) || e)) });
  function plan(werk, ms, naam) {
    let bezig = false;
    const timer = zet(async () => {
      if (gestopt || bezig) return;
      bezig = true;
      try { await werk(); }
      catch (e) { meld('[bank] ' + naam + ' mislukt: ' + e.message); }
      finally { bezig = false; }
    }, ms);
    if (timer.unref) timer.unref();
    return timer;
  }
  const rondes = plan(async () => { await (motor ? rente() : voer(rente)); await incasso(motor ? undefined : stuk('incasso')); },
    Number(omgeving.BANK_RONDE_MS || 3600000), 'ronde');
  const opdrachtenTimer = plan(() => opdrachten(stuk('opdracht')),
    Number(omgeving.BANK_OPDRACHT_RONDE_MS || 60000), 'opdrachtenronde');
  return () => { gestopt = true; wis(rondes); wis(opdrachtenTimer); };
};
