/* RTG School, leerlijn rekenen: wat een leerling zelf bedenkt, tekent of
   uitzoekt. Deze doelen hebben geen oefenvragen: een probleem zonder vaste
   aanpak dat je met drie antwoorden kunt afvinken, is geen probleem meer. Ze
   dragen `maken`, net als ./taal-maken.js, en de leraar beoordeelt het werk. */
module.exports.REKENEN_MAKEN = [
  { groep: 5, doelen: [
    { id: 'rekenen.g5.bouwen', naam: 'Bouwen en tekenen op schaal',
      les: 'Van een bouwsel kun je tekeningen maken: van boven, van voren en van opzij. Met goede tekeningen kan een ander het precies nabouwen. Op een plattegrond kijk je recht van boven, en een route beschrijf je met links, rechts en rechtdoor.',
      vereist: ['rekenen.g1.vormen', 'rekenen.g3.meten-lengte'],
      uitleg: [
        { soort: 'stap', tekst: 'Bouw eerst. Ga er recht boven hangen en teken wat je ziet. Kijk dan van voren en van opzij, met je ogen op tafelhoogte.' },
        { soort: 'praktijk', tekst: 'Geef je tekening aan een ander zonder iets te zeggen. Bouwt die iets anders, dan weet je wat er nog in de tekening ontbreekt.' },
        { soort: 'eenvoudig', tekst: 'Begin met drie blokken. Lukt dat, neem er dan zes.' }],
      maken: { opdracht: 'Maak een bouwsel van minstens zes blokken of doosjes. Beschrijf hoe het er van boven, van voren en van opzij uitziet, en schrijf op hoe een ander het precies kan nabouwen.',
        punten: ['De drie aanzichten passen bij elkaar', 'Een ander kan het nabouwen', 'Je gebruikt woorden als links, voor, boven en hoog'],
        let: 'Het systeem krijgt alleen tekst. Bekijk het bouwsel en de tekeningen zelf in de klas.' } }
  ]},

  { groep: 6, doelen: [
    { id: 'rekenen.g6.laat-zien', naam: 'Laat zien hoe je het deed',
      les: 'Een antwoord is pas te volgen als een ander kan zien hoe je eraan kwam. Schrijf je stappen onder elkaar, of teken een strook, een tabel of een getallenlijn. Vaak kan het op meer dan een manier; kies de manier die het duidelijkst is.',
      vereist: ['rekenen.g4.optellen-tot-100', 'rekenen.g4.tafels-1-5-10'],
      uitleg: [
        { soort: 'stap', tekst: 'Schrijf op wat je zoekt. Zet elke stap op een eigen regel. Schrijf erachter waarom je die stap doet. Zet het antwoord apart, met de eenheid erbij.' },
        { soort: 'praktijk', tekst: 'Laat je blad lezen door iemand die de som niet kent. Waar die een vraag stelt, mist een stap.' },
        { soort: 'analogie', tekst: 'Je bent een gids. Je wilt dat de groep meekomt, niet dat jij als eerste boven bent.' }],
      maken: { opdracht: 'Kies een som die je moeilijk vond. Laat op twee verschillende manieren zien hoe je hem oplost, bijvoorbeeld met stappen en met een tabel. Vertel welke manier jij duidelijker vindt en waarom.',
        punten: ['Een ander kan elke stap volgen', 'Je laat twee manieren zien die bij dezelfde som horen', 'Je zegt waarom de ene manier duidelijker is'],
        let: 'Een tekening of getallenlijn kan nog niet worden meegestuurd. Laat de leerling die op papier inleveren.' } }
  ]},

  { groep: 7, doelen: [
    { id: 'rekenen.g7.puzzel', naam: 'Een probleem oplossen zonder vaste aanpak',
      les: 'Soms weet je niet meteen welke som erbij hoort. Dan ga je op zoek. Probeer een kleiner getal, maak een tekening, zet het in een tabel of werk terug vanaf het eind. Vastlopen hoort erbij: dan probeer je een andere weg.',
      vereist: ['rekenen.g6.wiskundetaal'],
      uitleg: [
        { soort: 'stap', tekst: 'Vier stappen: begrijp het probleem, bedenk een plan, voer het uit, en kijk terug. Past je antwoord bij de vraag? Kon het ook korter?' },
        { soort: 'eenvoudig', tekst: 'Is het te groot? Maak het klein. Los het op voor drie mensen, dan voor vier, en kijk of je een patroon ziet.' },
        { soort: 'praktijk', tekst: 'Tien kinderen geven elkaar allemaal een hand. Hoe vaak is dat? Doe het eerst met drie kinderen voor, en schrijf op wat je ziet.' }],
      maken: { opdracht: 'Acht teams spelen allemaal een keer tegen elkaar. Hoeveel wedstrijden zijn dat? Schrijf op wat je eerst probeerde, wat niet werkte, hoe je het vond en hoe je weet dat het klopt. Bedenk daarna zelf een vraag die erop lijkt.',
        punten: ['Je hebt een eigen aanpak bedacht en uitgevoerd', 'Je antwoord past bij de vraag en je controleert het', 'Je vertelt eerlijk wat niet werkte en wat je daarna deed'],
        let: 'Het antwoord is 28 (7 + 6 + 5 + 4 + 3 + 2 + 1). De aanpak telt zwaarder dan het getal.' } },
    { id: 'rekenen.g7.stappenplan', naam: 'Zelf een stappenplan bedenken',
      les: 'Een goed stappenplan werkt elke keer, ook als iemand anders het uitvoert. Zet de stappen in de goede volgorde, zeg wanneer je iets herhaalt en wanneer je klaar bent. Probeer het uit met een makkelijk en met een lastig voorbeeld.',
      vereist: ['rekenen.g6.algoritmes'],
      uitleg: [
        { soort: 'stap', tekst: 'Schrijf op hoe het begint en wat eruit moet komen. Vul dan de stappen ertussen in. Zoek plekken waar je iets herhaalt.' },
        { soort: 'praktijk', tekst: 'Laat een ander je plan precies uitvoeren. Die mag niets vragen en niets zelf bedenken. Waar het misgaat, pas je het plan aan.' },
        { soort: 'analogie', tekst: 'Je programmeert een klasgenoot. Zeg je alleen "sorteer de kaarten", dan weet een robot nog niets.' }],
      maken: { opdracht: 'Bedenk een stappenplan waarmee iemand uit een stapel van tien getalkaarten altijd het grootste getal vindt, door steeds maar twee kaarten te vergelijken. Test het met twee verschillende stapels en schrijf op wat er gebeurde.',
        punten: ['De stappen zijn duidelijk en in de goede volgorde', 'Het werkt bij elke stapel, en je legt uit waarom', 'Je hebt het getest en zo nodig verbeterd'] } }
  ]},

  { groep: 8, doelen: [
    { id: 'rekenen.g8.onderzoek', naam: 'Zelf iets onderzoeken en laten zien met een grafiek',
      les: 'Bij een onderzoek begin je met een vraag. Dan verzamel je gegevens, zet je ze in een tabel en kies je een grafiek die erbij past. Staven vergelijken aantallen, een lijn laat zien hoe iets verandert. Zeg wat je ziet, en ook wat je nog niet weet.',
      vereist: ['rekenen.g7.tabel-grafiek', 'rekenen.g7.gemiddelde'],
      uitleg: [
        { soort: 'stap', tekst: 'Vraag, meten, tabel, grafiek, conclusie. Schrijf bij de tabel hoeveel mensen of dingen je hebt geteld.' },
        { soort: 'visueel', tekst: 'Zet bij elke as wat erop staat, en begin bij staven altijd bij 0. Dan ziet niemand een groter verschil dan er is.' },
        { soort: 'praktijk', tekst: 'Meet een week lang hoeveel minuten je buiten bent. Reken het gemiddelde uit en kijk welke dag het meest afwijkt. Weet je waarom?' }],
      maken: { opdracht: 'Bedenk een vraag die je met tellen of meten kunt beantwoorden. Verzamel minstens tien gegevens, zet ze in een tabel, reken een gemiddelde uit als dat past en maak een grafiek. Schrijf je conclusie op en ook wat je nog niet zeker weet.',
        punten: ['De tabel klopt en past bij de vraag', 'Je kiest een grafiek die past, met namen bij de assen', 'Je conclusie volgt uit de gegevens en je noemt wat onzeker is'],
        let: 'De grafiek zelf kan nog niet worden meegestuurd; bekijk hem op papier. Vraag niet naar gegevens van klasgenoten die iemand liever voor zich houdt.' } }
  ]}
];
