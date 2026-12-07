/* De eerlijke uitkomst wanneer een vrije zin niet door het vaste woordenboek
   gedekt is. Geen quasi-vertaling: de brontekst blijft staan en de mens kiest
   een vervolg. */
'use strict';

const { werkkaart } = require('../lib/ai-vrij');

function vertaalWerkkaart(naar) {
  const taal = String(naar || 'onbekend');
  return werkkaart({
    capability: 'vertalen.vrije-tekst',
    titel: 'Vertaling handmatig afronden',
    beperking: 'Deze vrije tekst staat niet in het vaste woordenboek; zonder model blijft de brontekst bewust ongewijzigd.',
    velden: [
      { id: 'brontekst', label: 'Brontaal controleren', verplicht: true, uitleg: 'Controleer de oorspronkelijke tekst.' },
      { id: 'vertaling', label: 'Vertaling naar ' + taal, verplicht: true, uitleg: 'Vul of plak een gecontroleerde vertaling in.' }
    ],
    volgende: [{ type: 'editor', label: 'Vertaal de tekst handmatig', route: null }]
  });
}

module.exports = { vertaalWerkkaart };
