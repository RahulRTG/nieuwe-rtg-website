/* RTG School, leerlijn taal: wat een leerling zelf maakt of zegt, groep 7 en 8.
   Zie ./taal-maken.js voor waarom deze doelen een opdracht dragen. */
module.exports.TAAL_MAKEN_G78 = [
  { groep: 7, doelen: [
    { id: 'taal.g7.samenvatten', naam: 'Schrijven om iets te begrijpen',
      les: 'Schrijven is niet alleen voor een ander. Als je in je eigen woorden opschrijft wat je hebt gelezen of gezien, merk je vanzelf wat je nog niet snapt. Zet de hoofdzaak voorop, laat kleine details weg en schrijf je vraag erbij.',
      vereist: ['taal.g6.begrijpend-lezen', 'taal.g7.signaalwoorden'],
      uitleg: [
        { soort: 'stap', tekst: 'Lees een alinea, leg de tekst weg en schrijf een zin op. Doe dat bij elke alinea. Maak van die zinnen een kort stuk, en kijk pas dan weer in de tekst.' },
        { soort: 'visueel', tekst: 'Maak een schema: het onderwerp in het midden, de hoofdzaken eromheen en bij elke hoofdzaak een voorbeeld.' },
        { soort: 'eenvoudig', tekst: 'Zou je het zo aan iemand vertellen die de tekst niet kent? Dan heb je de hoofdzaak te pakken.' }],
      maken: { opdracht: 'Kies een tekst of filmpje uit een ander vak. Vat het samen in je eigen woorden, in hoogstens tien zinnen of een schema. Zet eronder wat je nu weet en welke vraag je nog hebt.',
        punten: ['De hoofdzaken staan erin en details zijn weg', 'Het zijn je eigen woorden', 'Je schrijft op wat je geleerd hebt en wat je nog wilt weten'] } },
    { id: 'taal.g7.overleg', naam: 'Samen overleggen met argumenten',
      les: 'Bij overleg wil je samen verder komen, niet winnen. Zeg wat je vindt en waarom. Vraag door als je iets niet begrijpt. Een ander idee mag je afwijzen, maar geef er dan een reden bij, en je mag ook van mening veranderen.',
      vereist: ['taal.g6.begrijpend-lezen'],
      uitleg: [
        { soort: 'stap', tekst: 'Ronde een: iedereen zegt zijn idee. Ronde twee: vragen stellen. Ronde drie: voor en tegen. Tot slot vat iemand samen wat jullie hebben besloten.' },
        { soort: 'praktijk', tekst: 'Handige zinnen: "Bedoel je dat...?", "Ik denk iets anders, omdat..." en "Dat had ik nog niet bedacht."' },
        { soort: 'analogie', tekst: 'Een argument is de poot onder een tafel. Een mening zonder reden valt om zodra iemand ertegen duwt.' }],
      maken: { opdracht: 'Overleg met een groepje over een echt probleem in de klas of op school. Schrijf daarna zelf op welke ideeën er waren, welke redenen voor en tegen, en wat jullie besloten.',
        punten: ['Je geeft redenen bij wat je vindt', 'Je gaat in op ideeën van anderen', 'Je vat samen wat er is besloten'],
        let: 'Het overleg zelf ziet het systeem niet; er komt alleen een verslag binnen. Luister zelf mee voordat u het beoordeelt.' } }
  ]},

  { groep: 8, doelen: [
    { id: 'taal.g8.boek-en-jij', naam: 'Wat een boek met je doet',
      les: 'Een boek laat je in het hoofd van een ander kijken: iemand uit een andere tijd, een ander land of met een ander leven. Soms herken je jezelf, soms juist helemaal niet. Allebei leert je iets over jezelf, over anderen of over de wereld.',
      vereist: ['taal.g5.verhaal'],
      uitleg: [
        { soort: 'stap', tekst: 'Kies een moment uit het boek dat je bijbleef. Wat voelde je? Wat zou jij gedaan hebben? Wat weet je nu dat je eerst niet wist?' },
        { soort: 'analogie', tekst: 'Een boek is soms een spiegel, waarin je jezelf ziet, en soms een raam, waardoor je naar een ander kijkt.' },
        { soort: 'eenvoudig', tekst: 'Je hoeft het boek niet na te vertellen. Vertel wat het met jou deed.' }],
      maken: { opdracht: 'Kies een boek, verhaal of gedicht. Vertel welk moment je bijbleef en waarom, en wat je erdoor hebt ontdekt over jezelf, over anderen of over de wereld. Kies zelf wat je wilt delen.',
        punten: ['Je kiest een moment en zegt waarom', 'Je vertelt wat je hebt ontdekt', 'Je laat zien waar dat in het boek staat'],
        let: 'Beoordeel de uitleg en nooit het gevoel zelf. Vraag niet door op wat het kind niet wil delen.' } }
  ]}
];
