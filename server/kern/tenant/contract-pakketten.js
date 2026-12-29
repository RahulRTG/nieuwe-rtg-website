'use strict';
/* De pakketten. Bewust een KORTE lijst met ronde getallen: een prijslijst met
   veertien varianten is een prijslijst die niemand meer kan uitleggen, en elke
   variant hier is een gedragsverschil dat ergens moet worden afgedwongen. */
const PAKKETTEN = { __proto__: null,
  proef: { naam: 'Proef', werkruimtes: 1, apiPerUur: 2000 },
  zakelijk: { naam: 'Zakelijk', werkruimtes: 5, apiPerUur: 20000 },
  concern: { naam: 'Concern', werkruimtes: 50, apiPerUur: 200000 }
};

/* Wat een verkooptekst ook belooft, hier wordt het niet gemeten. Met naam en
   reden, want een lege lijst leest als volledige dekking. */
const NIET_AFGEDWONGEN = [
  { grens: 'opslag', reden: 'Bijlagen en media van een werkruimte worden nergens per tenant opgeteld.' },
  { grens: 'aantal leden', reden: 'Toelaten gebeurt in de werkruimte zelf; die laag kent het contract niet en krijgt er geen tweede poort bij.' },
  { grens: 'supportvenster', reden: 'Er is geen ticketsysteem dat een reactietijd meet, dus een venster zou een belofte zonder meter zijn.' },
  { grens: 'hersteltijd (RPO/RTO)', reden: 'De backups draaien en zijn getoetst, maar niet per tenant en niet tegen een afgesproken tijd.' }
];

module.exports = { PAKKETTEN, NIET_AFGEDWONGEN };
