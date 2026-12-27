/* DE AGENDA EN "VERWIJDER MIJN GEGEVENS" (AVG art. 17), gevraagd door ./vergeten/eigenladen.js.

   ZIJN EIGEN AGENDA gaat weg: wat er staat schreef hij voor zichzelf.

   EEN UITNODIGING DIE HIJ STUURDE vervalt bij wie haar kreeg, zoals wanneer een organisator
   zijn afspraak weggooit (./agenda-pro.js `verwijder`), met hetzelfde seintje. De titel, de
   plaats en de notitie waren van hem ("Chemo, zaal 4").

   UIT EEN AFSPRAAK VAN EEN ANDER gaat hij van de lijst met deelnemers. Zijn codenaam bestaat
   dan niet meer, en op die plek las de organisator zijn sleutel ("user-37: ja"). De afspraak
   zelf blijft: die is van de organisator. */
'use strict';
module.exports = ({ db, sseToCustomer }) => {
  const { agendaWeg, agendaLades } = require('./agenda-opslag')({ db });

  function agendaVergeet(key) {
    const mijn = 'lid:' + key;
    agendaWeg(mijn);
    for (const [van, items] of agendaLades()) {
      for (let n = items.length - 1; n >= 0; n--) {
        const i = items[n];
        if (!i) continue;
        if (i.vanKey === mijn) {
          items.splice(n, 1);
          if (van.startsWith('lid:')) { try { sseToCustomer(van.slice(4), 'agenda', { kind: 'vervallen', titel: i.titel, datum: i.datum }); } catch (e) {} }
        } else if (Array.isArray(i.deelnemers) && i.deelnemers.some((d) => d && d.key === mijn)) {
          i.deelnemers = i.deelnemers.filter((d) => !d || d.key !== mijn);
        }
      }
    }
  }

  return { agendaVergeet };
};
