/* RTG Eten achter een deur: de gast en de zaak delen dezelfde lus rond een
   bestelling (kern/eten/lus.js) en dezelfde kortingscodes. Van de betaalwaarheid
   gaan alleen de handelingen mee die een bestelling online betalen nodig heeft, en
   van de geldplanning alleen het leesbeeld voor het Geldschild. Laat gebonden: de
   lus en de geldgraaf hangen pas in een latere kernlaag aan de kern. */
'use strict';
const dienst = require('./dienstlezing');
module.exports = bronnen => ({
  rtgEten: Object.freeze({
    get korting() { return bronnen.korting(); },
    get lus() { return bronnen.lus(); },
    betaling: dienst(bronnen.betaling, ['begin', 'lopendVoor', 'maak', 'providerMelding', 'publiek', 'registreerAfhandeling', 'van', 'vanActor']),
    get geldbeeld() { const g = bronnen.geldbeeld(); return g ? Object.freeze({ cockpit: key => g.cockpit(key) }) : null; }
  })
});
