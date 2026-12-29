/* RTG School, leerlijn taal: lezen met een oordeel, literatuur en taalvariatie.
   De bestaande lijn ging over letters, spelling en zinsbouw; deze vijf doelen
   gaan over wat een tekst doet. Wat een leerling zelf maakt of zegt staat in
   ./taal-maken.js. Zie rekenen-g12.js voor wat een leerdoel hier draagt.

   Ze horen als voorstel bij de kerndoelen Nederlands van 2026
   (../leerstof-officieel.js). De groep is een keuze van RTG; een kerndoel noemt
   geen jaar. */
module.exports.TAAL_GEBRUIK = [
  { groep: 5, doelen: [
    { id: 'taal.g5.verhaal', naam: 'Hoe een verhaal in elkaar zit',
      les: 'Bijna elk verhaal begint met iemand die iets wil of een probleem heeft: de hoofdpersoon. Een helper maakt het makkelijker, een tegenspeler juist moeilijker. Waar en wanneer het speelt, maakt veel uit: een donker bos in de nacht voelt anders dan een strand in de zon.',
      vereist: ['taal.g4.woordenschat'],
      uitleg: [
        { soort: 'stap', tekst: 'Stel vier vragen. Wat wil de hoofdpersoon? Wie helpt en wie houdt tegen? Waar en wanneer is het? Welke zin maakt je nieuwsgierig naar wat er komt?' },
        { soort: 'analogie', tekst: 'De wens van de hoofdpersoon is de motor van het verhaal. Haal je die eruit, dan staat alles stil.' },
        { soort: 'visueel', tekst: 'Teken een lijn. Links staat de hoofdpersoon, rechts wat die wil. Zet ertussen wat er in de weg staat. Dat is je verhaal.' }],
      vormen: ['wat de hoofdpersoon wil', 'wie er helpt of tegenhoudt', 'waar en wanneer het speelt', 'wat het spannend maakt'],
      gen: { soort: 'verhaal' } }
  ]},

  { groep: 6, doelen: [
    { id: 'taal.g6.genres', naam: 'Gedicht, verhaal of toneel',
      les: 'Aan de vorm zie je vaak al wat je leest. Een gedicht heeft korte regels en speelt met klank. Een verhaal loopt door in zinnen en alinea\'s. In een toneeltekst staat de naam van wie praat voor de regel. Schrijvers gebruiken ook beeldspraak: dan staat er iets anders dan er letterlijk bedoeld wordt.',
      vereist: ['taal.g5.verhaal', 'taal.g1.rijmen'],
      uitleg: [
        { soort: 'visueel', tekst: 'Knijp je ogen half dicht en kijk naar de bladzijde. Veel wit naast korte regels? Een gedicht. Namen aan de linkerkant? Toneel. Een vol blok tekst? Een verhaal.' },
        { soort: 'praktijk', tekst: '"Het regent pijpenstelen" betekent dat het heel hard regent. Zou het letterlijk waar kunnen zijn? Zo niet, dan is het beeldspraak.' },
        { soort: 'stap', tekst: 'Kijk eerst naar de vorm, lees dan hardop en luister naar rijm en ritme, en vraag daarna wat er echt bedoeld wordt.' }],
      vormen: ['welke soort tekst het is', 'rijm horen', 'letterlijk of beeldspraak', 'wat de vorm je vertelt'],
      gen: { soort: 'genre' } }
  ]},

  { groep: 7, doelen: [
    { id: 'taal.g7.feit-mening', naam: 'Feit of mening, en teksten vergelijken',
      les: 'Een feit kun je nagaan: "Het zwembad is op maandag dicht." Een mening is wat iemand vindt: "Het zwembad is het leukste van de stad." Lees je twee teksten over hetzelfde, vraag dan of ze elkaar aanvullen of tegenspreken, en welke jou helpt met wat je wilt weten.',
      vereist: ['taal.g6.begrijpend-lezen'],
      uitleg: [
        { soort: 'stap', tekst: 'Vraag bij een zin: kan ik dit nakijken of meten? Ja, dan is het een feit, ook als het niet klopt. Nee, dan is het een mening.' },
        { soort: 'praktijk', tekst: 'Let op woorden als mooi, leuk, beste en saai. Ze verraden vaak dat er iemand iets vindt.' },
        { soort: 'visueel', tekst: 'Leg twee teksten naast elkaar en streep aan wat in allebei staat. Wat overblijft, vult aan of botst.' }],
      vormen: ['feit of mening', 'aanvullen of tegenspreken', 'welke tekst je helpt'],
      gen: { soort: 'feitmening' } },
    { id: 'taal.g7.taalvariatie', naam: 'Nederlands is er in soorten',
      les: 'Overal in ons taalgebied klinkt het Nederlands een beetje anders. Een streektaal hoort bij een plek, vaktaal bij een beroep, en groepen vrienden hebben eigen woorden. Taal verandert ook: wat je overgrootouders een rijwiel noemden, noem jij een fiets. En veel gewone woorden komen uit een andere taal.',
      vereist: ['taal.g5.tegenstellingen'],
      uitleg: [
        { soort: 'praktijk', tekst: 'Vraag thuis naar een woord dat bijna niemand meer gebruikt. Hoe noem jij hetzelfde ding?' },
        { soort: 'analogie', tekst: 'Taal is een rivier. Het blijft dezelfde rivier, maar het water stroomt en onderweg komen er beekjes bij.' },
        { soort: 'eenvoudig', tekst: 'Anders is niet fout. Vraag niet "klopt dit woord?" maar "waar en bij wie hoort dit woord?"' }],
      vormen: ['waar een woord vandaan komt', 'oude en nieuwe woorden', 'waar je een woord gebruikt'],
      gen: { soort: 'taalvariatie' } }
  ]},

  { groep: 8, doelen: [
    { id: 'taal.g8.bronnen', naam: 'Kun je deze bron vertrouwen?',
      les: 'Iedereen kan iets op internet zetten. Vraag daarom altijd: wie heeft dit gemaakt en waarom, wanneer is het geschreven, en staat hetzelfde ook ergens anders? Een tekst die je bang of boos wil maken of iets wil verkopen, verdient een extra blik.',
      vereist: ['taal.g7.feit-mening'],
      uitleg: [
        { soort: 'stap', tekst: 'Drie vragen: wie, wanneer en waarom. Weet je er een niet, zoek dan een tweede bron erbij.' },
        { soort: 'praktijk', tekst: 'Een winkel schrijft over zijn eigen fietsen iets anders dan iemand die tien fietsen heeft getest. Allebei kunnen ze gelijk hebben, maar een van de twee wil iets verkopen.' },
        { soort: 'analogie', tekst: 'Een bron is een getuige. Je gelooft iemand die erbij was sneller dan iemand die het van horen zeggen heeft.' }],
      vormen: ['wie de bron maakte', 'hoe oud de bron is', 'wat misleidend is', 'bronnen vergelijken'],
      gen: { soort: 'bron' } }
  ]}
];
