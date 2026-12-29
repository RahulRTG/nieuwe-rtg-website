/* ============================================================================
   IDEM-SLEUTELS -- DE ZESENTWINTIG DIE DE UITGEBREIDE PROEFOPSTELLING ZICHTBAAR
   MAAKTE (30 augustus 2026).

   Deel van ./idemsleutels.js.

   Deze routes zaten tot vandaag achter een dichte deur: de proef had geen gezin
   op /api/rtf/, geen klas, en geen document. Toen die drie voorwerpen er waren
   (scripts/lib/idemwereld.js), kwamen 325 deuren open en gaven 123 routes voor
   het eerst een uitslag. Zesentwintig daarvan zeiden hetzelfde:

       MET een sleutel wordt de herhaling opgevangen.
       ZONDER sleutel DEED DE TWEEDE OPROEP HET WERK OPNIEUW.

   Dat is de echte dubbeltik, en hij was nooit eerder te zien -- niet omdat
   niemand keek, maar omdat de proef er niet bij kwam. Dat is precies waarvoor
   een proefopstelling wordt uitgebreid.

   Ze zijn stuk voor stuk gelezen en vallen in drie soorten, en de derde krijgt
   met opzet GEEN regel.
   ========================================================================== */
'use strict';

const SLEUTELS = {
  /* ---- 1. BERICHTEN AAN OUDERS, en die wil je nooit twee keer sturen ----

     Een mededeling, een nieuwsbrief of een huiswerkopgave die er twee keer
     staat, is niet alleen slordig: hij komt bij elk gezin twee keer binnen. Alle
     zeven eisen een verplicht veld dat zegt WAT er ontstaat (tekst of titel),
     dus een leeg lijf kan hier niets maken -- de fout uit
     ./idemsleutels-nooit.js is hier niet mogelijk. */
  'POST /api/foundation/school/mededeling': { zelfdeVerzoek: true },        // tekst, verplicht
  'POST /api/foundation/school/directie/mededeling': { zelfdeVerzoek: true },// tekst, verplicht
  'POST /api/foundation/school/nieuwsbrief': { zelfdeVerzoek: true },       // titel + tekst, allebei verplicht
  'POST /api/foundation/school/huiswerk/maak': { zelfdeVerzoek: true },     // titel, verplicht
  'POST /api/foundation/school/opdracht/maak': { zelfdeVerzoek: true },     // titel, verplicht
  'POST /api/foundation/school/module/maak': { zelfdeVerzoek: true },       // titel, verplicht
  'POST /api/foundation/school/invoer/neem': { zelfdeVerzoek: true },       // modules en gebruiksrecht, allebei verplicht
  'POST /api/foundation/school/vraag/bewaar': { zelfdeVerzoek: true, nietMet: 'vraagId' }, // nieuwe vragen; met vraagId werkt hij een vraag bij
  'POST /api/foundation/school/vraag/deel': { nietIdempotent: true,
    waarom: 'zet een vraag bij de klas of bij de school; delen, terughalen en weer delen moet elke keer doorgaan, en de tweede keer hetzelfde verplaatst niets' },
  'POST /api/foundation/school/module/meelees-vraag': { nietIdempotent: true, waarom: 'na een wijziging vraagt dezelfde leraar met dezelfde oproep opnieuw; staat de vraag nog open, dan verandert er niets' },
  'POST /api/foundation/school/module/meelees-oordeel': { nietIdempotent: true, waarom: 'gaat een les terug naar een eerdere tekst, dan is hetzelfde oordeel weer nieuw; de route zelf legt een geldend oordeel niet twee keer vast' },
  'POST /api/foundation/school/module/meelees-lijst': { leest: true },
  'POST /api/foundation/school/directie/meelezen': { nietIdempotent: true, waarom: 'een stand aan of uit; heen en terug moet elke keer doorgaan, en dezelfde stand geeft ongewijzigd' },
  'POST /api/foundation/school/leerlijn/zet': { zelfdeVerzoek: true, nietMet: 'leerlijnId' }, // naam, verplicht; met leerlijnId werkt hij bij
  'POST /api/foundation/school/leerlijn/les': { nietIdempotent: true, waarom: 'gaat een les terug naar een eerdere tekst, dan hoort dezelfde oproep opnieuw te werken; staat hij er al zo in, dan verandert er niets' },
  'POST /api/foundation/school/leerlijn/stand': { nietIdempotent: true, waarom: 'sluiten, openen en weer sluiten moet elke keer doorgaan; dezelfde stand geeft ongewijzigd' },
  'POST /api/foundation/school/leerlijn/start': { nietIdempotent: true, waarom: 'na het weghalen van een les zet dezelfde oproep hem terug; staat alles er al, dan verandert er niets' },
  'POST /api/foundation/school/leerlijn/lijst': { leest: true },
  'POST /api/foundation/school/leerlijn/open': { leest: true },
  'POST /api/foundation/school/leerlijn/klas': { leest: true },
  'POST /api/foundation/school/vraag/weg': { zelfdeVerzoek: true },        // op id, en een id komt nooit terug
  'POST /api/foundation/school/vraag/lees': { nietIdempotent: true,
    waarom: 'geeft een voorstel en bewaart niets in de klas; alleen de virusscanner noteert elke keuring, en die hoort elke keer te kijken' },
  'POST /api/foundation/school/invoer/lees': { nietIdempotent: true,
    waarom: 'geeft een voorstel en bewaart niets in de klas; alleen de virusscanner noteert elke keuring, en die hoort elke keer te kijken' },
  'POST /api/foundation/school/module/kopieer': { zelfdeVerzoek: true },    // klas, bronklas en module, alle drie verplicht
  /* Bijlagen bij een opdracht (28 december 2026). De route herkent een
     herhaling zelf; een bewaard antwoord zou een foto noemen die intussen weg is. */
  'POST /api/foundation/school/opdracht/bijlage/kies': { nietIdempotent: true,
    waarom: 'de route herkent dezelfde foto aan de inhoud en geeft dan dezelfde bijlage terug, zolang die er nog is' },
  'POST /api/foundation/school/opdracht/bijlage/weg': { nietIdempotent: true, waarom: 'zet een stand: weg blijft weg, en de poort hoort elke keer te kijken' },
  'POST /api/foundation/school/opdracht/bijlage/wis': { nietIdempotent: true, waarom: 'zet een stand: weg blijft weg, en de poort hoort elke keer te kijken' },
  'POST /api/foundation/school/directie/bijlagetermijn': { nietIdempotent: true, waarom: 'zet een stand, en telt elke keer opnieuw hoeveel bijlagen er dan verdwijnen' },
  'POST /api/foundation/school/opdracht/bijlage/toon': { leest: true },
  'POST /api/foundation/school/opdracht/bijlage/lees': { leest: true },
  'POST /api/foundation/school/excursie/maak': { zelfdeVerzoek: true },     // titel, verplicht
  'POST /api/foundation/school/bijdrage/maak': { zelfdeVerzoek: true },     // titel + bedrag, allebei verplicht
  /* De telefoonboom BOUWT OPNIEUW uit de huidige klaslijst en zet het alarm op
     null; twee keer draaien laat dezelfde boom achter. Wat de proef zag bewegen
     was de tijdstempel. Een regel hoort er toch: een tweede boom bouwen tijdens
     een alarm zet dat alarm stil, en dat is precies het verkeerde moment. */
  'POST /api/foundation/school/telefoonboom/maak': { zelfdeVerzoek: true },

  /* ---- 2. HET KANTOORPAKKET, drie handelingen maal drie kringen ----

     Dezelfde laag (kern/office/samen.js) hangt onder het lid, het kantoor en de
     zaak. Een opmerking eist een verplichte tekst, dus een leeg lijf maakt er
     geen.

     DELEN EN BEHEREN STONDEN HIER OOK EN ZIJN ERAF (zie ./idemsleutels-nooit.js).
     Hun antwoord op een herhaling is een BESLUIT en geen echo. */
  'POST /api/kantoorpakket/opmerking': { zelfdeVerzoek: true },
  'POST /api/office/kantoorpakket/opmerking': { zelfdeVerzoek: true },
  'POST /api/supplier/kantoorpakket/opmerking': { zelfdeVerzoek: true },

  /* ---- 3. DE RTF-KANT: wat er ontstaat, en wat er met opzet twee keer mag ----

     Eerst wat je niet dubbel wilt. */
  'POST /api/rtf/baby/entry-maak': { zelfdeVerzoek: true },        // een moment in het babyboek
  'POST /api/rtf/leren/project-maak': { zelfdeVerzoek: true },     // titel
  'POST /api/rtf/leren/schrijf-bewaar': { zelfdeVerzoek: true },   // bewaren is overschrijven
  'POST /api/rtf/tiener/boek': { zelfdeVerzoek: true },
  'POST /api/rtf/kantoorpakket/maak': { zelfdeVerzoek: true },     // zelfde reden als de andere kantoorpakketten
  'POST /api/rtf/social/pin/live': { zelfdeVerzoek: true },

  /* ---- 4. DE RIJKSOVERHEID, aangesloten op 30 augustus 2026 ----

     Toen het genre `rijk` in de proefwereld kwam (besluit van de eigenaar), gaven
     97 overheidsroutes voor het eerst een uitslag. Drie ervan deden zonder
     sleutel het werk opnieuw, en het zijn precies de drie waar dat het meest
     uitmaakt. Alle drie eisen een verplicht veld of zetten een toestand, dus de
     valkuil uit ./idemsleutels-nooit.js is hier niet aan de orde -- en geen van
     drieen antwoordt bij een herhaling met een BESLUIT, wat de andere valkuil
     was. */
  'POST /api/overheid/bekendmaking': { zelfdeVerzoek: true },
  // titel + tekst verplicht; een tweede publicatie zet dezelfde bekendmaking
  // nog een keer in het register van 500
  'POST /api/overheid/rb/zaak': { zelfdeVerzoek: true },
  // titel verplicht; een dubbeltik brengt dezelfde zaak twee keer aan, met twee
  // zaaknummers -- en een zaaknummer is waar de rest van de keten aan hangt
  'POST /api/overheid/verkiezing/sluit': { zelfdeVerzoek: true },
  // zet een stand, dus twee keer laat dezelfde stand achter. Wat er wel beweegt
  // is `gesloten: nu()`: het MOMENT waarop een verkiezing sloot wordt dan
  // overschreven, en dat is een feit en geen tijdstempel

  /* En de drie die met opzet GEEN duplicaatregel krijgen -- de moeilijke helft,
     en alle drie met een precedent in dit huis. */
  'POST /api/rtf/spel/sudoku-nieuw': { nietIdempotent: true,
    waarom: 'wie twee keer op "nieuwe puzzel" drukt, wil een nieuwe puzzel. Zelfde besluit als bij ' +
      '/api/member/spel/sudoku-nieuw, dat om deze reden in ./idemsleutels-nooit.js staat' },
  'POST /api/rtf/spel/team-nieuw': { nietIdempotent: true,
    waarom: 'twee teams met dezelfde naam zijn twee teams; de kern begrenst dat zelf en een dubbeltik ' +
      'kost hoogstens een teamplek. Zelfde lezing als /api/member/spel/team-nieuw' },
  'POST /api/rtf/baby/moment-ai': { nietIdempotent: true,
    waarom: 'een vraag aan het model: twee keer vragen is twee antwoorden, en een ouder die het eerste ' +
      'niet mooi vond vraagt het opnieuw. Zelfde lezing als de concierge- en bijlesvragen' }
};

module.exports = { SLEUTELS };
