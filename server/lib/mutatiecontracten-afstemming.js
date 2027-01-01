/* ============================================================================
   MUTATIECONTRACTEN -- DE AFSTEMMING VAN EEN ONBEKENDE UITBETALING (MONEY-012).

   Deel van server/lib/mutatiecontracten.js; zie de kop daar voor de vorm en de
   regels. De eerste route heeft dezelfde vorm als de twee aanvragen in
   ./mutatiecontracten-tweedehand.js: hij MAAKT een aanvraag en verandert zelf
   niets aan het geld. Het effect -- afwikkelen of terugboeken -- zit achter de
   bevestiging door een tweede mens, en die is eenmalig.
   ========================================================================== */
'use strict';

const CONTRACTEN = {
  'POST /api/office/bank/opdrachten/afstemming': {
    mutatieId: 'bank.afstemming.aanvragen',
    herkomst: 'mens',
    semantiek: { klasse: 'nietHerhaalbaar' },
    toegang: { klasse: 'AUTHENTICATED' },
    stand: 'INTENTIONALLY_NON_IDEMPOTENT',
    waarom: 'Een tweede aanroep maakt een TWEEDE aanvraag, en dat is onschadelijk: de aanvraag ' +
      'verandert niets aan het geld. Wordt de eerste afgetekend, dan staat de opdracht niet meer ' +
      'op ONBEKEND en weigert kern/betaalopdracht/afstemming.js de tweede met 409 -- er kan dus ' +
      'hooguit een keer worden afgewikkeld of teruggeboekt. Het gevaar dat idempotentie zou ' +
      'afdekken zit achter de bevestiging, en die is eenmalig.',
    bewijs: {
      gemeten: 'test/bank.test.js "de afstemmingsroute weigert wat niet ONBEKEND is": geen aanvraag ' +
        'bij een weigering; test/money012.test.js "afstemming NIET_UITGEVOERD": een tweede uitspraak ' +
        'geeft 409 en boekt niet opnieuw terug. Mutaties op beide gezakt.',
      op: '2026-09-24'
    },
    afgetekend: {
      door: 'Claude, op grond van de bron van kern/betaalopdracht/afstemming.js en de toetsen ' +
        'hierboven; niet door een mens nagelezen',
      op: '2026-09-24'
    }
  },
  /* Het afschrift ernaast leggen: leest de rij, sluit niets. */
  'POST /api/office/bank/opdrachten/afschrift': {
    mutatieId: 'bank.afschrift.vergelijken',
    herkomst: 'mens',
    semantiek: { klasse: 'nietHerhaalbaar' },
    toegang: { klasse: 'AUTHENTICATED' },
    stand: 'INTENTIONALLY_NON_IDEMPOTENT',
    waarom: 'De vergelijking verandert geen opdracht en geen geld. Wat een tweede aanroep wel doet ' +
      'is een tweede regel in het auditlog zetten, en dat hoort zo: er is twee keer vergeleken.',
    bewijs: {
      gemeten: 'test/bankafschrift-route.test.js: na de vergelijking staat de opdracht nog op GEBOEKT ' +
        'en een geweigerd bestand laat geen auditregel achter; test/uitbetaalvolgorde.test.js: ' +
        'vergelijken verandert de rij niet.',
      op: '2027-01-01'
    },
    afgetekend: {
      door: 'Claude, op grond van de bron van kern/betaalopdracht/afschrift.js en de toetsen ' +
        'hierboven; niet door een mens nagelezen',
      op: '2027-01-01'
    }
  }
};

module.exports = { CONTRACTEN };
