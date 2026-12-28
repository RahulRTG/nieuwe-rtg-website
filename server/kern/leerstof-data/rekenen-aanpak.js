/* RTG School, leerlijn rekenen: de AANPAK. Drie leerdoelen die niet over een
   getallengebied gaan maar over hoe je rekent: de taal, het papier en de
   rekenmachine. ./rekenen.js voegt ze bij hun groep. Zie de kop van
   rekenen-g12.js voor wat een leerdoel hier draagt.

   Ze horen als voorstel bij kerndoel 23, 30 en 31 (../leerstof-officieel.js).
   In welke groep ze staan is een keuze van RTG; het kerndoel noemt geen jaar.

   `vormen` noemt de soorten vragen, in de volgorde waarin de generator ze
   langsloopt (../leerstof-gen-aanpak.js). Een toets met minder vragen dan
   vormen meet een deel niet, en dat zegt de toetskeuring er dan bij. */
module.exports.REKENEN_AANPAK = [
  { groep: 6, doelen: [
    { id: 'rekenen.g6.wiskundetaal', naam: 'De taal van rekenen: woorden en tekens',
      les: 'Rekenen heeft eigen woorden. Optellen geeft de som, aftrekken het verschil, vermenigvuldigen het product en delen het quotiënt. '
        + 'Van 12 en 3 is de som 15, het verschil 9, het product 36 en het quotiënt 4. Tekens zeggen hetzelfde nog korter: 7 < 9 lees je als "7 is kleiner dan 9".',
      vereist: ['rekenen.g5.delen', 'rekenen.g6.breuken-benoemen'],
      uitleg: [
        { soort: 'stap', tekst: 'Lees het verhaal en vraag wat er gebeurt. Komt er iets bij (+), gaat er iets af (-), zijn het gelijke groepjes bij elkaar (x) of verdeel je eerlijk (:)? Schrijf dan pas de som op.' },
        { soort: 'visueel', tekst: 'Het teken < of > is een open bek die naar het grootste getal hapt: 34 < 71 en 71 > 34. Is het links en rechts evenveel, dan zijn de twee streepjes van = ook even lang.' },
        { soort: 'analogie', tekst: 'Een breuk heeft twee namen. De noemer onder de streep noemt de soort stukken, de teller erboven telt ze. In 3/8 zijn het achtsten, en je hebt er drie.' },
        { soort: 'praktijk', tekst: 'Leg een som eens uit zonder cijfers te noemen. Kan een ander hem dan opschrijven, dan waren je woorden precies genoeg.' }],
      vormen: ['de woorden som, verschil, product en quotiënt', 'de tekens <, = en >', 'teller en noemer', 'van verhaal naar som'],
      gen: { soort: 'wiskundetaal' } }
  ]},

  { groep: 7, doelen: [
    { id: 'rekenen.g7.schriftelijk-rekenen', naam: 'Schriftelijk rekenen: onder elkaar en de staartdeling',
      les: 'Grote sommen reken je op papier, in kleine stappen die altijd hetzelfde gaan. Zet de eenheden onder de eenheden en de tientallen onder de tientallen, en begin rechts. '
        + 'Bij 478 + 356: 8 + 6 = 14, schrijf 4 op en onthoud 1. Dan 7 + 5 + 1 = 13, schrijf 3 op en onthoud 1. Dan 4 + 3 + 1 = 8. Samen 834. Alleen bij de staartdeling begin je links.',
      vereist: ['rekenen.g5.getallen-tot-1000', 'rekenen.g5.tafels-tot-10', 'rekenen.g5.delen-met-rest'],
      uitleg: [
        { soort: 'stap', tekst: 'Aftrekken, 523 - 178. Van 3 kun je geen 8 halen, dus leen je een tiental: 13 - 8 = 5. Van de 2 is er nog 1 over; leen weer: 11 - 7 = 4. Dan 4 - 1 = 3. Antwoord: 345. Controleer met 345 + 178.' },
        { soort: 'visueel', tekst: 'Vermenigvuldigen, 34 x 27, is een rechthoek in twee stroken. De eerste rij is 7 x 34 = 238, de tweede is 20 x 34 = 680. Leg ze bij elkaar: 918. De nul in de tweede rij staat er omdat je met tientallen rekent.' },
        { soort: 'eenvoudig', tekst: 'Staartdeling, 936 : 4. Begin links. 4 past 2 keer in 9, er blijft 1 over. Haal de 3 erbij: 13. Daar past 4 ook 3 keer in, er blijft 1 over. Haal de 6 erbij: 16, dat is 4 keer. Antwoord: 234.' },
        { soort: 'analogie', tekst: 'Onthouden en lenen is geld wisselen. Tien losse euro\'s ruil je voor een briefje van tien; kom je los geld tekort, dan wissel je een briefje terug. Er komt niets bij en er gaat niets af.' }],
      vormen: ['optellen', 'aftrekken', 'vermenigvuldigen', 'delen'],
      gen: { soort: 'schriftelijk' } },
    { id: 'rekenen.g7.rekenmachine', naam: 'De rekenmachine slim gebruiken',
      les: 'Een rekenmachine rekent foutloos uit wat jij intoetst, ook als je een tikfout maakt. Hij weet niet wat je bedoelde. Schat daarom eerst: 39 x 21 is ongeveer 40 x 20 = 800. '
        + 'Toont hij 8190, dan ging er iets mis. En kijk wat het getal betekent: 13,5 bus bestaat niet, dus je hebt er 14 nodig.',
      vereist: ['rekenen.g5.afronden', 'rekenen.g5.delen-met-rest', 'rekenen.g6.kommagetallen'],
      uitleg: [
        { soort: 'stap', tekst: 'Vier stappen: schat de uitkomst, toets de som in, leg het antwoord naast je schatting, en vraag wat het getal hier betekent. Pas daarna schrijf je iets op.' },
        { soort: 'praktijk', tekst: 'Op veel rekenmachines staat een punt waar wij een komma schrijven, en valt een nul aan het eind weg. Bij geld is 3.5 dus 3 euro en 50 cent, niet 3 euro en 5 cent.' },
        { soort: 'eenvoudig', tekst: 'Controleren doe je met de omgekeerde som. Is 24 x 63 = 1512, dan moet 1512 : 63 weer 24 zijn. Komt dat niet uit, dan is een van de twee verkeerd ingetoetst.' },
        { soort: 'analogie', tekst: 'Het is net een routeplanner: handig, maar tik je het verkeerde dorp in, dan brengt hij je daar keurig heen. Jij moet weten welke kant je ongeveer op wilt.' }],
      vormen: ['schatten of een uitkomst kan kloppen', 'afronden naar wat er echt nodig is', 'een geldbedrag aflezen', 'controleren met de omgekeerde som'],
      gen: { soort: 'rekenmachine' } }
  ]}
];
