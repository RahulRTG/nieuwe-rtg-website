/* De schrobber (./taal.js) voor een antwoord dat in stukken naar het lid gaat.

   schrob() werkt op een HEEL antwoord: openers vooraan en sluiters achteraan.
   Bij een stroom is er nog geen heel antwoord. Zonder voorzorg ziet het lid
   "Natuurlijk! " verschijnen, en daarna verdwijnen als de eindtekst komt. Dus:

   - het BEGIN wordt vastgehouden tot er genoeg staat om de openers te kunnen
     herkennen (VOORAAN tekens), en gaat pas daarna geschrobd de deur uit;
   - de laatste ACHTERAAN tekens blijven steeds achter, zodat een sluiter als
     "Ik hoop dat dit helpt." nooit live verschijnt.

   Wat er achterblijft, komt niet via deze stroom: de eindtekst (schrob over het
   hele antwoord) vervangt bij het lid wat er live stond. Deze stroom is alleen
   een voorproef; de eindtekst is wat telt en wat in het gesprek bewaard wordt. */
'use strict';
const { OPENERS } = require('./taal');

const VOORAAN = 120;
const ACHTERAAN = 80;

function zonderOpeners(t) {
  const oorspronkelijk = t;
  let vorige;
  do { vorige = t; for (const r of OPENERS) t = t.replace(r, ''); } while (t !== vorige);
  if (!t.trim()) return oorspronkelijk;
  if (t !== oorspronkelijk && /^[a-z]/.test(t)) t = t[0].toUpperCase() + t.slice(1);
  return t;
}

function maakStroomSchrobber(stuur) {
  let buffer = '';
  let begonnen = false;
  return function (stuk) {
    buffer += String(stuk || '');
    if (!begonnen) {
      if (buffer.length < VOORAAN + ACHTERAAN) return;
      buffer = zonderOpeners(buffer);
      begonnen = true;
    }
    if (buffer.length > ACHTERAAN) {
      const weg = buffer.slice(0, buffer.length - ACHTERAAN);
      buffer = buffer.slice(buffer.length - ACHTERAAN);
      stuur(weg);
    }
  };
}

module.exports = { maakStroomSchrobber, VOORAAN, ACHTERAAN };
