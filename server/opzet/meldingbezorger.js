/* DE BEZORGING VAN EEN MELDING: naar open schermen en naar de telefoon.

   Hoort bij ./meldingen.js. Daar staat het beleid (wie krijgt wat, en wat blijft liggen);
   hier gaat een melding die al is opgeslagen de deur uit. Dit bestand slaat niets op en
   beslist niets: `broadcast` is daar al bepaald. */
'use strict';

module.exports = ({ bus, nextSseId, sendPush, sendPushToUser }) => function bezorg({ dest, n, broadcast }) {
  if (broadcast) {
    // bewuste broadcast naar alle leden van een pas
    bus.publish('sse', { doel: 'tier', match: [dest], event: 'notify', data: n,
      envelop: { classificatie: 'intern' } });
    sendPush(dest, n);
  } else {
    /* PERSOONLIJK: naar precies één sessiesleutel (in demo valt die samen met de
       pas). Zelfde weg als sseToCustomer: doel 'key', met een buffer-id. */
    bus.publish('sse', { doel: 'key', match: dest, event: 'notify', data: n,
      id: nextSseId ? nextSseId() : undefined, envelop: { classificatie: 'persoonsgegeven' } });
    try { sendPush(dest, n); } catch (e) { /* push mag een melding niet tegenhouden */ }
    const m = /^user-(.+)$/.exec(dest);
    if (m) { try { sendPushToUser(m[1], n); } catch (e) {} }
  }
};
