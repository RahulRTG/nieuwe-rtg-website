/* De Salon heeft drie routeperspectieven: de deelnemer, de publicerende zaak
   en het kantoor dat profielkwaliteit beoordeelt. Geen perspectief ontvangt
   de volledige dienst; zichtbaarheid en toestemming blijven bij de eigenaar. */
'use strict';
const dienst = require('./dienstlezing');
module.exports = bronnen => Object.freeze({
  salonLid: Object.freeze({ salon: Object.freeze({
    ...dienst(bronnen.salon, ['feed', 'magLezen', 'ondertitel', 'onderwerpen', 'plaats', 'upload', 'verwijder']),
    ai: dienst(() => bronnen.salon().ai, ['bijschrift', 'reactiesSamen', 'waarOverGaatHet'])
  }) }),
  salonZaak: Object.freeze({
    salon: dienst(bronnen.salon, ['kap', 'kapLijst', 'publiek', 'ruim']),
    salonItemsVan: bronnen.salonItemsVan, salonProfielCompleet: bronnen.salonProfielCompleet,
    planning: bronnen.planning, legGeplandVast: bronnen.legGeplandVast
  }),
  salonKantoor: Object.freeze({
    salonItemsVan: bronnen.salonItemsVan, salonProfielCompleet: bronnen.salonProfielCompleet
  })
});
