/* RTG School, leerlijn rekenen: modellen, snelheid en geheugen, en rekenen met
   wat er in het nieuws staat. Groep 7 en 8. Zie ./rekenen-denken.js. */
module.exports.REKENEN_DENKEN_G78 = [
  { groep: 7, doelen: [
    { id: 'rekenen.g7.modellen', naam: 'Van een verhaal naar een rekenmodel',
      les: 'Een model laat alleen zien wat ertoe doet. Teken een strook, een getallenlijn of schrijf een som, en laat de rest weg. Kost een taxi 4 euro en daarna 2 euro per km, dan is 7 km: 4 + 7 x 2. De kleur van de taxi hoort er niet in.',
      vereist: ['rekenen.g6.wiskundetaal', 'rekenen.g5.delen'],
      uitleg: [
        { soort: 'stap', tekst: 'Streep in het verhaal aan wat je zoekt. Omcirkel de getallen die je daarvoor nodig hebt. Zet er pas daarna een som of tekening bij.' },
        { soort: 'visueel', tekst: 'Een strook van 60 in 4 gelijke stukken: elk stuk is 15. Drie stukken samen zijn 45. Dezelfde strook werkt voor breuken, procenten en verdelen.' },
        { soort: 'analogie', tekst: 'Een metrokaart is ook een model. De bochten kloppen niet, maar de haltes wel. Meer heb je niet nodig om er te komen.' }],
      vormen: ['wat je niet nodig hebt', 'een strook', 'de som bij een verhaal', 'sprongen op een getallenlijn'],
      gen: { soort: 'rekenmodel' } }
  ]},

  { groep: 8, doelen: [
    { id: 'rekenen.g8.snelheid-geheugen', naam: 'Snelheid en geheugen',
      les: 'Snelheid zegt hoe ver je komt in een uur. Fiets je 45 km in 3 uur, dan is dat gemiddeld 15 km per uur. Geheugen meet je in kB, MB, GB en TB. Elke stap is ongeveer duizend keer zo groot, dus 2 GB is 2000 MB.',
      vereist: ['rekenen.g7.verhoudingen', 'rekenen.g8.meten-metriek'],
      uitleg: [
        { soort: 'stap', tekst: 'Bij snelheid: deel de afstand door de tijd. Bij afstand: vermenigvuldig de snelheid met de tijd. Zet een half uur eerst om naar 0,5 uur.' },
        { soort: 'praktijk', tekst: 'Een foto is ongeveer 4 MB. Op 1 GB passen er dus ongeveer 250. Kijk op een telefoon hoeveel ruimte er nog vrij is en reken uit hoeveel foto\'s dat zijn.' },
        { soort: 'eenvoudig', tekst: 'Een half uur is de helft van de afstand, een kwartier een kwart. Bij 120 km per uur is dat 60 km en 30 km.' }],
      vormen: ['snelheid uitrekenen', 'afstand uitrekenen', 'wat er op past', 'geheugen vergelijken'],
      gen: { soort: 'snelheid' } },
    { id: 'rekenen.g8.grafiek-nieuws', naam: 'Klopt dat getal? Rekenen met het nieuws',
      les: 'Een getal in het nieuws kan waar zijn en je toch op het verkeerde been zetten. Begint een grafiek niet bij 0, dan lijkt een klein verschil groot. "Het dubbele" klinkt mooi, maar van 40 naar 50 is dat niet. En wie alleen zijn eigen vrienden vraagt, weet nog niets over de hele school.',
      vereist: ['rekenen.g7.tabel-grafiek', 'rekenen.g7.procenten'],
      uitleg: [
        { soort: 'stap', tekst: 'Kijk eerst waar de as begint. Lees dan de getallen zelf en niet alleen de hoogte van de staven. Vraag tot slot wie dit maakte en wat die wil dat je denkt.' },
        { soort: 'visueel', tekst: 'Teken 92 en 96 als staven vanaf 0: ze zijn bijna even hoog. Teken ze nu vanaf 90: de tweede lijkt drie keer zo hoog. De getallen zijn hetzelfde.' },
        { soort: 'praktijk', tekst: 'Reken een krantenkop na. Staat er "15 van de 20 kinderen fietsen", dan is dat 75 procent. Staat er iets anders boven, dan klopt de kop niet.' }],
      vormen: ['waar de grafiek begint', 'klopt de conclusie', 'aan wie is het gevraagd', 'procenten in een kop'],
      gen: { soort: 'grafieknieuws' } }
  ]}
];
