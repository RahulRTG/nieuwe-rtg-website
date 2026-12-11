/* Doelgebonden waardeklassen van werkgevers, overheid en RTG.
   De bestaande plafonds, overdrachtsgrenzen en gronden blijven ongewijzigd. */
'use strict';
module.exports = {
  /* Geld van een werkgever aan een werknemer, met een doel. Nooit uitbetaalbaar
     en nooit overdraagbaar: op het moment dat het dat wel is, is het loon, en
     loon loopt via kern/payroll met loonheffing eromheen. */
  EMPLOYER_BUDGET: {
    naam: 'Werkgeversbudget',
    uitgever: 'werkgever',
    bestedingsgebied: 'genres',
    uitbetaalbaar: false,
    overdraagbaar: 'nee',
    plafondCenten: 200000,
    vervaltNaDagen: 365,
    grond: 'Een doelgebonden verstrekking in natura binnen een beperkt netwerk. Zou dit ' +
      'uitbetaalbaar of overdraagbaar worden, dan is het loon en hoort het via de ' +
      'loonaangifte te lopen, niet hierlangs.'
  },

  /* Een tegoed van een overheid aan een inwoner. Strengst van allemaal: alleen
     de rechthebbende zelf, met een einddatum, en met verantwoording achteraf. */
  MUNICIPAL: {
    naam: 'Overheidstegoed',
    uitgever: 'overheid',
    bestedingsgebied: 'genres',
    uitbetaalbaar: false,
    overdraagbaar: 'nee',
    plafondCenten: 500000,
    vervaltNaDagen: 365,
    grond: 'Publiek geld met een bestemming. Overdraagbaarheid zou de bestemming ' +
      'onbewijsbaar maken en de verantwoording aan de verstrekker onmogelijk.'
  },

  /* Door RTG toegekend, nooit gekocht. Dit is geen geld en mag zich ook nooit
     als geld voordoen: het verlaat het huis niet en gaat niet naar een ander. */
  LOYALTY: {
    naam: 'Door RTG toegekend voordeel',
    uitgever: 'rtg',
    bestedingsgebied: 'rtg',
    uitbetaalbaar: false,
    overdraagbaar: 'nee',
    plafondCenten: 100000,
    vervaltNaDagen: 730,
    grond: 'Een korting die RTG bijlegt, geen aangehouden klantgeld. Er staat geen ' +
      'inleg van het lid tegenover, dus er is niets om aan te houden of terug te geven.'
  },


};
