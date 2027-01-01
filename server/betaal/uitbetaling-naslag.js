/* Betaalnaad (deelmodule): een UITBETALING OPZOEKEN bij de rail.

   Antwoorden: { bekend: true, id, status, centen, valuta } met de woorden van de
   rail, of `null`: deze rail kan het niet zeggen. `null` is nooit "er is niets
   betaald"; de opdrachtenrij blijft dan wachten op de webhook of het afschrift.

   Vandaag kan alleen de simulatiebank antwoorden. De SEPA-sandbox en de testrail
   houden niets bij, en een echte uitbetaalrail is er nog niet (uitbetaalgate.json
   staat dicht). Wie er een aansluit, hoort deze vraag te kunnen beantwoorden: op
   de eigen referentie van RTG, zodat ook een verloren antwoord terug te vinden is. */
'use strict';
module.exports = ({ simulatie }) => async function haalUitbetaling({ idempotentieSleutel, id } = {}) {
  if (!simulatie || !simulatie.aan()) return null;
  return simulatie.haalUitbetaling({ sleutel: 'uit:' + idempotentieSleutel, id: id || null });
};
