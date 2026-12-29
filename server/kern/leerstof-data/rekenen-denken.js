/* RTG School, leerlijn rekenen: patronen, ruimte, stappenplannen en
   meetinstrumenten. Groep 7 en 8 staan in ./rekenen-denken-g78.js; wat een
   leerling zelf maakt in ./rekenen-maken.js. Zie rekenen-g12.js voor wat een
   leerdoel hier draagt.

   Ze vullen als voorstel de gaten naast de kerndoelen van 2026
   (./officieel-koppeling.js). De groep is een keuze van RTG; een kerndoel noemt
   geen jaar. `vormen` volgt de volgorde in ../leerstof-gen-wiskunde.js. */
module.exports.REKENEN_DENKEN = [
  { groep: 5, doelen: [
    { id: 'rekenen.g5.patronen', naam: 'Patronen en regels vinden',
      les: 'In een patroon zit een regel. Bij 4, 7, 10, 13 komt er steeds 3 bij. Bij 3, 6, 12, 24 wordt het steeds twee keer zoveel. Ken je de regel, dan kun je verder tellen en zelfs vooruit springen naar een plek die je nog niet hebt opgeschreven.',
      vereist: ['rekenen.g2.getalrij', 'rekenen.g4.tafels-1-5-10'],
      uitleg: [
        { soort: 'stap', tekst: 'Schrijf tussen twee getallen wat er verandert. Is het elke keer hetzelfde erbij? Dan is dat de regel. Zo niet, kijk dan of je steeds met hetzelfde getal vermenigvuldigt.' },
        { soort: 'visueel', tekst: 'Leg vierkant, cirkel, cirkel en dan weer vierkant, cirkel, cirkel. Het groepje van drie komt telkens terug. Op plek 3, 6 en 9 ligt dus steeds de laatste van het groepje.' },
        { soort: 'praktijk', tekst: 'Een fiets huren kost 4 euro, en 3 euro voor elk uur. Zet het in een tabel: 1 uur is 7 euro, 2 uur is 10 euro, 3 uur is 13 euro. De tabel laat dezelfde regel zien als het verhaal.' }],
      vormen: ['een rij voortzetten', 'de regel vinden', 'een patroon van figuren', 'een verband in een tabel'],
      gen: { soort: 'patroon' } }
  ]},

  { groep: 6, doelen: [
    { id: 'rekenen.g6.ruimte', naam: 'Ruimtelijk denken: figuren, routes en kijklijnen',
      les: 'Een kubus heeft 6 vlakken, 12 ribben en 8 hoekpunten, ook de kanten die je niet ziet. Een figuur kun je draaien, spiegelen of vergroten. Bij draaien en spiegelen blijft hij even groot; bij vergroten blijft de vorm gelijk. En wat je ziet hangt af van waar je staat.',
      vereist: ['rekenen.g1.vormen'],
      uitleg: [
        { soort: 'praktijk', tekst: 'Pak een doos en tel met je vinger: eerst de vlakken, dan de ribben, dan de hoekpunten. Draai de doos en tel ook de achterkant.' },
        { soort: 'visueel', tekst: 'Een bouwsel van blokken teken je van boven als een raster. In elk vakje schrijf je hoe hoog de toren daar is. Tel de getallen op en je weet hoeveel blokken er staan.' },
        { soort: 'stap', tekst: 'Bij een route: draai de kaart in gedachten mee. Loop je naar het noorden en ga je rechtsaf, dan loop je naar het oosten. Nog een keer rechtsaf is het zuiden.' },
        { soort: 'eenvoudig', tekst: 'Trek een rechte lijn van je oog naar wat je wilt zien. Komt de lijn een muur tegen, dan zie je het niet. Loop je naar een raam toe, dan passen er meer lijnen door.' }],
      vormen: ['vlakken, ribben en hoekpunten', 'een bouwsel van boven', 'een route lopen', 'draaien, spiegelen en vergroten', 'kijklijnen'],
      gen: { soort: 'ruimte' } },
    { id: 'rekenen.g6.algoritmes', naam: 'Stappenplannen volgen en nakijken',
      les: 'Een algoritme is een stappenplan dat altijd op dezelfde manier werkt. Wie de stappen precies volgt, krijgt hetzelfde antwoord. De volgorde telt: begin met 5, dan x 2 en + 3 geeft 13, maar eerst + 3 en dan x 2 geeft 16.',
      vereist: ['rekenen.g5.tafels-tot-10'],
      uitleg: [
        { soort: 'stap', tekst: 'Schrijf na elke stap op wat je hebt. Sla niets over, ook niet als je denkt dat je het antwoord al weet. Zo vind je ook terug waar het misging.' },
        { soort: 'praktijk', tekst: 'Een recept is ook een stappenplan. Eerst bakken en dan pas mengen geeft geen cake.' },
        { soort: 'analogie', tekst: 'Doe alsof je een robot bent die niets zelf bedenkt. Wat er staat doe je, en meer niet. Zo ontdek je of een stappenplan echt compleet is.' }],
      vormen: ['stappen uitvoeren', 'herhalen tot je klaar bent', 'een lijst sorteren', 'de uitkomst nakijken'],
      gen: { soort: 'algoritme' } },
    { id: 'rekenen.g6.meetinstrumenten', naam: 'Het goede meetinstrument kiezen en aflezen',
      les: 'Met een liniaal meet je een potlood, met een rolmaat een kamer. Schat eerst, dan merk je het als je verkeerd afleest. Kijk goed waar het meten begint: van 3 cm tot 11 cm is 8 cm, niet 11. En een maatbeker met streepjes per 100 ml kan geen 130 ml precies afmeten.',
      vereist: ['rekenen.g3.meten-lengte', 'rekenen.g4.meten-inhoud'],
      uitleg: [
        { soort: 'stap', tekst: 'Vier vragen: wat wil ik weten, welk instrument past daarbij, wat verwacht ik ongeveer, en klopt wat ik nu aflees met mijn schatting?' },
        { soort: 'praktijk', tekst: 'Zet een lege kom op de weegschaal en onthoud het gewicht. Doe het meel erin. Het verschil is het meel; de kom telt niet mee.' },
        { soort: 'visueel', tekst: 'Vaste maten in je hoofd helpen bij schatten. Een deur is ongeveer 2 meter hoog, een pak melk is 1 liter en een grote stap is ongeveer 1 meter.' }],
      vormen: ['het instrument kiezen', 'vooraf schatten', 'goed aflezen', 'hoe precies het kan'],
      gen: { soort: 'instrument' } }
  ]}
];
