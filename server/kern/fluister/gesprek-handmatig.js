/* De sparroute zonder model: geen nagebootst gesprek, maar een concrete kaart
   waarmee het lid zelf verder kan. Los van gesprek.js om de gesprekstoegang
   onder de omvanggrens te houden. */
'use strict';

const { isAiVrij, reden, werkkaart } = require('../../lib/ai-vrij');

module.exports = function handmatigeSpar(idee) {
  const kaart = werkkaart({
    capability: 'fluister.sparren',
    titel: 'Handmatig sparren',
    beperking: isAiVrij()
      ? reden('Sparhulp')
      : 'Er is geen modelprovider beschikbaar. RTG maakt geen nagebootst persoonlijk sparantwoord.',
    velden: [
      { id: 'doel', label: 'Doel van het idee', verplicht: true, uitleg: 'Beschrijf welk resultaat u zelf wilt bereiken.' },
      { id: 'twijfel', label: 'Grootste twijfel', verplicht: true, uitleg: 'Noteer wat nog onzeker is.' },
      { id: 'eerste-stap', label: 'Eerste toetsbare stap', verplicht: true, uitleg: 'Kies een kleine stap die u zelf kunt controleren.' }
    ],
    volgende: [
      { type: 'notitie', label: 'Noteer één kans, één risico en een eerste stap' },
      { type: 'mens', label: 'Bespreek de uitkomst met iemand die erbij betrokken is' }
    ],
    tekst: 'Handmatige werkkaart: noteer het doel, de grootste twijfel, één kans, één risico en een eerste toetsbare stap.' +
      (idee ? ' Onderwerp uit uw vraag: ' + idee + '.' : '')
  });
  return { antwoord: kaart.tekst, ai: false, modus: 'handmatig', handmatig: true,
    bron: 'handmatige-werkkaart', werkkaart: kaart };
};
