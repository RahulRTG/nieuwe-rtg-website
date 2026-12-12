'use strict';

/* Een demo-worker zet het bekende fixturewachtwoord opnieuw en trekt daarmee
   oude sessies in. De NOTIFY-pull kan midden in een inlog op een andere worker
   aankomen. De echte login weigert die verouderde poging terecht met 401.
   Alleen die specifieke uitslag mag hier opnieuw worden geprobeerd; een fout
   wachtwoord, ingetrokken token of andere weigering blijft direct zichtbaar.
   De aanroeper blijft vervolgens 200 EN de actuele /auth/me controleren. */
const { wachtOpWaarde } = require('../helper');

module.exports = async function loginNaDemoherstart(roep) {
  const uit = await wachtOpWaarde(async () => {
    let antwoord;
    try { antwoord = await roep(); } catch (fout) { return { fout }; }
    if (antwoord.status === 401 && antwoord.body &&
      antwoord.body.error === 'Uw account is tijdens het inloggen gewijzigd. Log opnieuw in.') return false;
    return { antwoord };
  }, { ms: 5000, wat: 'de gedeelde accountstand na de demo-bootstrap' });
  if (uit.fout) throw uit.fout;
  return uit.antwoord;
};
