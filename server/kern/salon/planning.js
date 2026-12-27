/* DE PLANNING VAN DE SALON-POSTS, PER ZAAK (`campagnes`). Wat de PR-kamer en de marketingbalie
   klaarzetten staat in een lijst; de klok plaatst eruit wat rijp is.

   EEN EIGENAAR. De routes die erbij moeten (routes/supplier/prplus.js, prplus-klok.js en
   salon/voorbalie.js) krijgen deze ingang via kern.salonZaak en raken de opslag zelf niet aan.
   Wat meteen vast moet staan, ook met meer servers, gaat in een transactie: ./gepland.js.

   KIJKEN SCHEPT NIETS. `lijst` geeft de echte lijst van een zaak (een splice landt in de
   opslag) of een lege die nergens aan vastzit: wie een campagne weghaalt die er niet staat
   krijgt een 404, en dan blijft er ook niets achter. Alleen `zetErbij` zet het vak van een zaak
   neer. Met PostgreSQL is dit het verschil tussen werken en niet werken: een verzoek dat iets
   neerzet zonder het op te slaan wordt daar geweigerd (500), en zo was het overzicht dicht
   voor elke zaak zonder campagne. */
'use strict';
const maakEigen = require('../eigencollectie');

module.exports = ({ db }) => {
  const eigen = maakEigen({ db, domein: 'kern/salon/planning', bezit: { campagnes: 'kaart' } });

  const lijst = (code) => { const rij = eigen.kijk('campagnes')[code]; return Array.isArray(rij) ? rij : []; };
  const zaken = () => Object.keys(eigen.kijk('campagnes'));
  function zetErbij(code, campagne) {
    const alles = eigen.bak('campagnes');
    if (!Array.isArray(alles[code])) alles[code] = [];
    alles[code].push(campagne);
  }

  return Object.freeze({ lijst, zaken, zetErbij });
};
