/* De expliciete uitweg voor de vrije gezinsvraag aan Rahul.

   Deze kaart is met opzet geen antwoord op de vrije vraag. In een no-model-
   stand zou een vaste, warm klinkende tekst anders als een persoonlijk advies
   ogen. De kaart zegt wat niet is gedaan en houdt een menselijke, bestaande
   vervolgstap open. */
'use strict';

const { werkkaart } = require('../lib/ai-vrij');

function handmatigeRahulVraag(vraag) {
  const q = String(vraag || '').toLowerCase();
  const zwaar = /verdriet|bang|pest|alleen|onveilig|thuis|zelfbeschadig/.test(q);
  const leren = /leren|leer|school|toets|huiswerk|woordjes|rekenen|lezen|studie/.test(q);
  const titel = zwaar ? 'Veilig hulp vragen' : leren ? 'Kies een leerstap' : 'Kies samen een vervolgstap';
  const tekst = zwaar
    ? 'Er is geen persoonlijk Rahul-antwoord gemaakt. Ben je nu bang of onveilig? Vertel het direct aan een vertrouwde grote. Bel bij direct gevaar 112.'
    : leren
      ? 'Er is geen persoonlijk Rahul-antwoord gemaakt. Kies een bestaande oefening in Leren of de School-Bibliotheek en vraag een grote om één volgende hint.'
      : 'Er is geen persoonlijk Rahul-antwoord gemaakt. Schrijf je vraag op en bespreek hem met een vertrouwde grote of kies samen een passende app.';
  const kaart = werkkaart({
    capability: 'foundation.rahul.vraag',
    titel,
    beperking: 'AI-vrije werkmodus: je vrije vraag is niet als persoonlijk Rahul-antwoord verwerkt.',
    velden: [{ id: 'vraag', label: 'Wat wil je met een vertrouwde grote bespreken?', verplicht: true,
      uitleg: 'Schrijf alleen op wat je veilig wilt delen.' }],
    volgende: zwaar
      ? [{ type: 'vertrouwde-grote', label: 'Vertel het nu aan een vertrouwde grote.' },
        { type: 'nood', label: 'Bel 112 bij direct gevaar.' }]
      : leren
        ? [{ type: 'leren', label: 'Kies een bestaande oefening in Leren of de School-Bibliotheek.' },
          { type: 'begeleider', label: 'Vraag een grote om één concrete hint.' }]
        : [{ type: 'vertrouwde-grote', label: 'Bespreek je vraag met een vertrouwde grote.' },
          { type: 'app-gids', label: 'Kies samen een passende Foundation-app.' }],
    tekst
  });
  return { ok: true, ai: false, modus: 'handmatig', handmatig: true,
    persoonlijkAntwoord: false, bewaarAlsCoachbeurt: false, antwoord: kaart.tekst, werkkaart: kaart };
}

module.exports = { handmatigeRahulVraag };
