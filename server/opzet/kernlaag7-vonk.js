/* RTG Vonk-bedrading, uit kernlaag7 gehouden zodat die samenstellingslaag alleen
   de volgorde bewaakt. Alle productlogica blijft in kern/vonk. */
'use strict';

module.exports = function bindVonk(kern, hulp) {
  const { db, save, bewerkCollectie, crypto, schoon, accounts, leeftijdVan, keyVanCodenaam,
    haversine, etaMinutes, media, notify, sseToCustomer, sseToOffice } = hulp;
  Object.assign(kern, require('../kern/vonk').maakVonk({
    db, save, bewerkCollectie, crypto, schoon, accounts, leeftijdVan, codenaamVan: kern.codenaamVan,
    keyVanCodenaam, haversine, etaMinutes, reserveerTafel: kern.ervaringReservering?.reserveerTafel,
    pay: kern.pay, notify, sseToCustomer, sseToOffice,
    connectionBlocking: kern.connectionBlocking, media,
    // een doelsleutel en nooit RTG_ENC_KEY: een ticket gaat naar de browser (zie media/montage.js)
    connectionMediaTicketSecret: accounts.sleutelVoor('connection-media-ticket')
  }));
  // een teruggave die vastloopt staat op de lijst van de betaalkamer: daar kijkt het kantoor al
  if (kern.betaalRegie) kern.betaalRegie.regelsErbij(kern.vonkTeruggaven);
};
