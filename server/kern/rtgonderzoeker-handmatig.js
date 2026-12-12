/* De AI-vrije afsluiting van een onderzoek. Staat los van de lees- en
   opslagmotor zodat de Onderzoeker onder de modulegrens blijft en de
   werkkaart ook nooit als een modelanalyse kan worden verward. */
'use strict';

const { werkkaart } = require('../lib/ai-vrij');

function handmatigeAnalyse(vraag, bevindingen) {
  const bronnen = bevindingen.length;
  return {
    tekst: 'Geen automatische analyse in de AI-vrije werkmodus. ' +
      'De ' + bronnen + ' verzamelde bron' + (bronnen === 1 ? '' : 'nen') +
      ' staan hierboven; beoordeel ze en formuleer de conclusie handmatig.',
    ai: false,
    modus: 'handmatig',
    bron: 'handmatige-broncontrole',
    werkkaart: werkkaart({
      capability: 'onderzoek.analyse',
      titel: 'Onderzoeksanalyse handmatig afronden',
      beperking: 'Deze onderzoeksvraag krijgt zonder model geen nagebootste conclusie. ' +
        'De verzamelde bronstappen blijven leesbaar en controleerbaar.',
      velden: [
        { id: 'conclusie', label: 'Conclusie uit de bronnen', verplicht: true,
          uitleg: 'Beschrijf alleen wat de verzamelde cijfers en bronstappen dragen.' },
        { id: 'bewijs', label: 'Bronnen en controle', verplicht: true,
          uitleg: 'Noem welke bronstappen de conclusie onderbouwen en wat nog onzeker is.' },
        { id: 'volgende_stap', label: 'Volgende stap', verplicht: false,
          uitleg: 'Leg een voorstel voor aan de verantwoordelijke; de mens beslist.' }
      ],
      volgende: [{ type: 'editor', label: 'Vul de analyse handmatig aan', route: null }],
      tekst: 'Vraag: ' + vraag
    })
  };
}

module.exports = { handmatigeAnalyse };
