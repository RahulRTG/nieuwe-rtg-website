/* DE LOPENDE MAAND EN HET LOPENDE KWARTAAL ZOALS DE BOEKHOUDING ZE KENT.

   Een factuur draagt de dag van het huis (kern/tijdzone.js), en boeken, aangifte en
   belastingjaar volgen die dag. In het laatste uur UTC van een maand is het hier al de
   volgende maand: een toets die zijn periode uit UTC haalt vraagt dan naar de vorige,
   en zakt een uur per maand terwijl de code gelijk heeft. */
'use strict';
const { datumIn, jaarIn, maandIn } = require('../../server/kern/tijdzone');
module.exports = { huismaand: () => datumIn().slice(0, 7), huiskwartaal: () => jaarIn() + 'K' + Math.ceil(maandIn() / 3) };
