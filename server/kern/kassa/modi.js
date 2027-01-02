'use strict';
/* De modi: elke sector ter wereld valt op een van deze werkvormen terug.
   tafels: bonnen op een tafel parkeren; leeftijd: 18+-herinnering bij de
   deurverkoop; gewicht: artikelen per kilo; badge: interne verrekening. */
const MODI = [
  { id: 'bakker', naam: 'Bakker & vers', hint: 'Snel afrekenen per stuk; de ochtendrij vraagt grote knoppen.' },
  { id: 'restaurant', naam: 'Restaurant & cafe', hint: 'Bonnen op tafels parkeren en later afrekenen.', tafels: true },
  { id: 'discotheek', naam: 'Discotheek & club', hint: 'Deurverkoop en bar; de kassa herinnert aan de 18+-controle (Zegel).', leeftijd: true },
  { id: 'sportkantine', naam: 'Sportkantine', hint: 'Vrijwilligers achter de bar: weinig knoppen, vaste prijzen.' },
  { id: 'personeelskantine', naam: 'Personeelskantine', hint: 'Interne verrekening: de bon draagt de naam van de collega.', badge: true },
  { id: 'groenteboer', naam: 'Groenteboer & markt', hint: 'Prijs per kilo: typ het gewicht, de kassa rekent.', gewicht: true }
];
module.exports = { MODI };
