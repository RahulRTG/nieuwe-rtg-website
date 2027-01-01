/* De betaalopdracht, deel "aanbieden": WANNEER de rail gebeld mag worden.

   De regel: de bank krijgt pas een opdracht als de boeking bij RTG vaststaat.
   Tot 1 januari 2027 belden alle uitbetaalwegen de rail binnen de vastlegging
   van het verzoek zelf. Botste dat verzoek daarna, dan ging de boeking terug en
   de opdracht aan de bank niet: geld weg zonder dat iets in huis dat nog wist.

   Daarom hier, op de ene plek waar iedere uitbetaler langskomt:
     in een open verzoek   de rail wordt gebeld NA de vastlegging. Valt die om,
                           dan is er geen opdracht en wordt er niets gebeld.
     in een open bundel    dit werk staat nog niet vast. De ronde doet het.
     anders                de boeking staat al vast; meteen bellen.
   Sterft het proces tussen vastleggen en bellen, dan staat de opdracht er nog en
   pakt de ronde hem op. De opdracht is dus zelf de uitgaande post. */
'use strict';
const context = require('../../db/verzoekcontext');
const { voer } = require('../../db/achtergrondverzoek');
const { losVanVerzoek } = require('../../lib/losvanverzoek');

// een stap met een eigen vastlegging, los van wie hem begon
const eigenStap = fn => losVanVerzoek(() => voer(fn));

function maakAanbieden({ vind, publiek, klacht, inBundel, inStappen }) {
  return async function dienIn(opdracht) {
    const id = typeof opdracht === 'string' ? opdracht : (opdracht && opdracht.id);
    const o = vind(id);
    if (!o) return { status: 404, error: 'Die betaalopdracht bestaat niet.' };
    const later = () => inStappen(id, { stap: eigenStap }).catch(e =>
      klacht('aanbieden na de vastlegging mislukt, de ronde probeert het opnieuw', { id, fout: String((e && e.message) || e) }));
    if (context.haakNaCommit(later)) return publiek(o);
    if (context.huidige() || (typeof inBundel === 'function' && inBundel())) return publiek(o);
    return (await inStappen(id, { stap: eigenStap })).beeld;
  };
}

/* Voor een uitbetaler met een idem-sleutel: eerst de boeking, de opdracht en het
   antwoord samen vastleggen (metIdem), en pas DAARNA aanbieden. Een herhaling
   biedt niets aan en leest hoe de opdracht er nu voor staat. */
async function naVastleggen(opdrachten, r) {
  if (!r || !r.ok || !r.opdrachtId) return r;
  if (r.herhaald) {
    const o = opdrachten.vind ? opdrachten.vind(r.opdrachtId) : null;
    return o ? Object.assign({}, r, { opdrachtStatus: o.status }) : r;
  }
  let na = null;
  try { na = await opdrachten.dienIn(r.opdrachtId); }
  catch (e) { // de boeking staat vast: een fout hier maakt het antwoord niet onwaar
    console.warn('[betaalopdracht] aanbieden mislukt, de ronde probeert het opnieuw:', r.opdrachtId, (e && e.message) || e);
  }
  return na && !na.error ? Object.assign({}, r, { opdrachtStatus: na.status }) : r;
}

module.exports = { maakAanbieden, naVastleggen, eigenStap };
