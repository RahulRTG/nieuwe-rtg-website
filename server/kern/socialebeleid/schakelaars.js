/* De instelbare sociale beleidskeuzes en hun uitleg. Deze keuzes
   versmallen bestaand bereik en verlenen geen nieuwe bevoegdheid. */
'use strict';
/* DE SCHAKELAARS. Elk een aan/uit-knop met een naam en een uitleg, en elk
   VERSMALLEND: uitzetten haalt iets weg, aanzetten geeft niets terug dat er
   zonder beleid niet al was. De lijst staat hier en niet in het scherm, om
   dezelfde reden als de caps in kern/objectlaag/caps.js: twee plekken die weten
   wat instelbaar is, lopen uiteen.

   `bereik` bouwt VOORT op wat er al is en maakt geen tweede lijst: blokkeren
   woont in kern/sociaal en blijft daar. Deze knop gaat over wie een VERZOEK mag
   sturen, niet over wie geblokkeerd is -- dat zijn twee verschillende vragen, en
   ze samenvoegen zou een gedeelde waarheid op twee plekken zetten. */
const KNOPPEN = {
  bereik: {
    naam: 'Alleen verzoeken uit een gedeelde groep',
    uitleg: 'Verbindingsverzoeken van mensen met wie u geen genootschap deelt, komen niet in beeld. ' +
      'Blokkeren blijft waar het stond; dit is een filter en geen blokkade.'
  },
  vonk: {
    naam: 'Vonk en Rendez-vous meetellen',
    uitleg: 'Uitzetten houdt matches uit uw sociale beeld -- bijvoorbeeld op een gedeeld toestel. ' +
      'De apps zelf blijven gewoon werken.'
  },
  stilte: {
    naam: 'Weekend zonder voorstellen',
    uitleg: 'Op zaterdag en zondag zet Rahul niets klaar. Wat er ligt blijft zichtbaar in de stand; ' +
      'er wordt alleen niets voorgesteld.'
  }
};

module.exports = { KNOPPEN };
