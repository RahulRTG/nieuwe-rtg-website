'use strict';

const { werkkaart } = require('../../lib/ai-vrij');

function handmatigeLesBijles() {
  const kaart = werkkaart({
    capability: 'foundation.les.bijles', titel: 'Kies een handmatige leerstap',
    beperking: 'AI-vrije werkmodus: uw vraag wordt niet als persoonlijke bijlesreactie verwerkt.',
    velden: [
      { id: 'opgave', label: 'Welke opgave of welk onderwerp oefen je?', verplicht: true, uitleg: 'Kopieer de korte opdracht of noteer het onderwerp.' },
      { id: 'al-gelukt', label: 'Wat lukt al?', verplicht: true, uitleg: 'Schrijf één stap die je zelf al kent.' }
    ],
    volgende: [
      { type: 'schrift', label: 'Schrijf je eerste stap in je schrift.' },
      { type: 'begeleider', label: 'Vraag je docent of begeleider om één volgende hint.' }
    ],
    tekst: 'AI-vrije werkmodus: er is geen persoonlijke uitleg gemaakt. Kies een opgave, schrijf op wat al lukt en vraag daarna om één concrete hint.'
  });
  return { ok: true, ai: false, modus: 'handmatig', handmatig: true, persoonlijkAntwoord: false,
    bewaarAlsCoachbeurt: false, text: kaart.tekst, werkkaart: kaart };
}

module.exports = { handmatigeLesBijles };
