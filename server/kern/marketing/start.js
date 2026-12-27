/* ============================================================================
   ZO BEGINT U -- de startgids van het marketingteam (MARKETING.md par. 4,
   "Stand op 21 december 2026, de startgids").

   Een nieuwe zaak ziet op het marketingscherm vijftien blokken en weet niet
   waar te beginnen. Deze gids zegt het in vier stappen, in de volgorde waarin
   alles op elkaar bouwt: eerst het merkdossier (zonder dat schrijft geen agent),
   dan een eerste voorstel, dan een eerste besluit op de balie, en dan klanten
   die zich aanmelden voor post (zonder hen hebben de draaiboeken niemand).

   EEN LEZING, GEEN SPEL. Deze module bewaart niets en schrijft niets: elke stap
   leest af wat er al staat. Er is geen score, geen percentage en geen beloning;
   een stap is gedaan of nog niet, en de gids verdwijnt als alles gedaan is
   (CLAUDE.md: geen verslavende engagement-patronen). Hij noemt ook nooit WIE
   zich aanmeldde, alleen of er iemand is. */
'use strict';

module.exports = ({ dossier, balie, aanmelding }) => {
  function stand(code) {
    const d = dossier.huidig(code);
    const rij = balie.lijst(code).voorstellen || [];
    const aangemeld = aanmelding ? aanmelding.stand(code).length : 0; // van gisteren, zoals elk aantal dat de zaak ziet
    const stappen = [
      { id: 'dossier', naar: 'dossierSectie', klaar: !!d,
        titel: 'Leg vast hoe uw zaak klinkt',
        uitleg: 'Kies u of je, de uitgangen waar uw berichten heen mogen, en de woorden die wel en niet bij u passen. Elke agent schrijft daarop.' },
      { id: 'voorstel', naar: 'agentSectie', klaar: rij.length > 0,
        titel: 'Laat een agent een eerste voorstel schrijven',
        uitleg: 'Geef een onderwerp en de kern van uw boodschap. Het voorstel komt op de balie; er gaat nog niets naar buiten.' },
      { id: 'besluit', naar: 'balieSectie', klaar: rij.some((v) => v.status !== 'wacht'),
        titel: 'Neem uw eerste besluit op de balie',
        uitleg: 'Keur goed, pas aan of wijs af. Pas na uw goedkeuring voert de uitgang het uit.' },
      { id: 'aanmelding', naar: 'studioSectie', klaar: aangemeld > 0,
        titel: 'Laat klanten zich aanmelden voor uw post',
        uitleg: 'Een mail van uw zaak gaat alleen naar wie zich zelf aanmeldde. De lead magnet maakt een tekst met de link waarmee een klant dat doet.' }
    ];
    const volgende = stappen.find((s) => !s.klaar);
    return { klaar: !volgende, volgende: volgende ? volgende.id : null, stappen };
  }

  return { stand };
};
