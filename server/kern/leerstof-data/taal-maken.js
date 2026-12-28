/* RTG School, leerlijn taal: wat een leerling zelf MAAKT of ZEGT, groep 4 t/m 6.
   Groep 7 en 8 staan in ./taal-maken-g78.js.

   Deze doelen hebben geen oefenvragen. Of iemand een goed gesprek voert of een
   eigen leesvoorkeur ontdekt, is niet na te rekenen; een quiz erover meet iets
   anders. Daarom dragen ze `maken`: een opdracht met punten waarop de leraar let.
   `let` zegt tegen de leraar waar het systeem zelf niets van ziet. */
module.exports.TAAL_MAKEN = [
  { groep: 4, doelen: [
    { id: 'taal.g4.verhaal-maken', naam: 'Spelen met taal: je eigen verhaal of gedicht',
      les: 'Met taal kun je iets maken dat er nog niet was. Kies een ding of een dier en vraag: wat als? Wat als de maan verdwaalt? Schrijf eerst alles op wat je te binnen schiet. Kies daarna de woorden die het mooist klinken.',
      vereist: ['taal.g3.hoofdletter-punt'],
      uitleg: [
        { soort: 'stap', tekst: 'Bedenk wie het is, wat er misgaat en hoe het afloopt. Schrijf bij elk stukje twee zinnen. Lees het hardop en verander een woord dat saai klinkt.' },
        { soort: 'praktijk', tekst: 'Kijk om je heen naar iets gewoons, zoals een want zonder zijn maatje. Waar is de andere want? Dat is al het begin van een verhaal.' },
        { soort: 'analogie', tekst: 'Woorden zijn net blokken. Je kunt er een toren van bouwen of een brug, en omgooien mag ook.' }],
      maken: { opdracht: 'Schrijf een kort verhaal of een gedicht dat begint met: wat als...? Gebruik minstens een woord of klank die jij bijzonder vindt.',
        punten: ['Het is een eigen idee', 'Je speelt met woorden, klanken of vorm', 'Een ander kan het volgen'] } }
  ]},

  { groep: 5, doelen: [
    { id: 'taal.g5.tekst-schrijven', naam: 'Een tekst schrijven of vertellen voor een ander',
      les: 'Voor je schrijft of iets vertelt, weet je drie dingen: voor wie het is, wat die ander moet weten, en waarom. Aan je oma schrijf je anders dan op een bord bij de speelplaats. Maak eerst een lijstje, schrijf dan, en lees het daarna alsof jij die ander bent.',
      vereist: ['taal.g3.hoofdletter-punt', 'taal.g4.woordenschat'],
      uitleg: [
        { soort: 'stap', tekst: 'Vier stappen: bedenk voor wie het is, zet je punten in een goede volgorde, schrijf het op, en lees het na op zinnen en spelling.' },
        { soort: 'praktijk', tekst: 'Schrijf je hoe een spel werkt? Laat iemand het spelen met alleen jouw tekst. Waar die vastloopt, mist er een zin.' },
        { soort: 'eenvoudig', tekst: 'Begin met het belangrijkste. Zeg daarna meer, en stop als je klaar bent.' }],
      maken: { opdracht: 'Leg aan een kind uit groep 3 uit hoe jouw lievelingsspel werkt. Schrijf het op, lees het na en verbeter het. Heb je iets opgezocht? Zet erbij waar.',
        punten: ['De tekst past bij wie hem leest', 'De volgorde klopt en er mist niets', 'Zinnen, spelling en leestekens zijn nagekeken'],
        let: 'Vertellen en handschrift ziet het systeem niet. Laat de leerling het ook vertellen of op papier schrijven als u dat wilt beoordelen.' } },
    { id: 'taal.g5.leesvoorkeur', naam: 'Ontdekken wat jij graag leest',
      les: 'Niemand houdt van alle boeken, en dat hoeft ook niet. Door verschillende soorten te proberen, ontdek je wat bij jou past: spannend, grappig, waargebeurd, een strip of een gedicht. Je mening is goed als je kunt zeggen waarom.',
      uitleg: [
        { soort: 'stap', tekst: 'Lees of luister een stuk. Vraag: wat gebeurde er met mij? Moest ik lachen, werd ik nieuwsgierig, of dwaalde ik af? Schrijf dat op.' },
        { soort: 'praktijk', tekst: 'Kies in de bibliotheek een boek dat je kent en een soort die je nog nooit hebt gelezen. Geef het nieuwe boek een eerlijke kans van tien bladzijden.' },
        { soort: 'analogie', tekst: 'Het is net eten: je weet pas of je iets lekker vindt als je het proeft.' }],
      maken: { opdracht: 'Lees of beluister twee verschillende soorten boeken of teksten. Vertel welke het best bij jou past en waarom, en wat je hierna wilt proberen.',
        punten: ['Je noemt twee verschillende soorten', 'Je zegt waarom, met iets uit het boek', 'Je kiest wat je hierna wilt lezen'],
        let: 'Het gaat om de redenen en nooit om de smaak. Een boek niet mooi vinden is geen fout antwoord.' } }
  ]},

  { groep: 6, doelen: [
    { id: 'taal.g6.gesprek', naam: 'Een goed gesprek voeren',
      les: 'In een gesprek doe je twee dingen: iets zeggen en echt luisteren. Kijk naar de ander, laat die uitpraten en reageer op wat er is gezegd. Met een vriend praat je anders dan bij de dokter; je woorden, je stem en je houding doen allemaal mee.',
      uitleg: [
        { soort: 'stap', tekst: 'Luister tot de ander klaar is. Zeg kort wat je hoorde. Zeg dan pas wat jij vindt of vraag door.' },
        { soort: 'praktijk', tekst: 'Oefen met drie mensen: twee praten, een let op. Wie oplet, vertelt na afloop een ding dat goed ging.' },
        { soort: 'analogie', tekst: 'Een gesprek is overgooien. Houd je de bal vast, dan is het spel voorbij; gooi je hem te hard, dan kan de ander hem niet vangen.' }],
      maken: { opdracht: 'Interview iemand die je niet elke dag spreekt over zijn of haar werk of hobby. Schrijf daarna op wat je vroeg, wat je hoorde en waarop je doorvroeg.',
        punten: ['Je luistert en reageert op de ander', 'Je taal past bij wie je spreekt', 'Je vraagt door als iets niet duidelijk is'],
        let: 'Het gesprek zelf ziet het systeem niet; er komt alleen een verslag binnen. Luister zelf mee voordat u het beoordeelt.' } },
    { id: 'taal.g6.terugkijken', naam: 'Terugkijken op je eigen taalwerk',
      les: 'Goede schrijvers en sprekers maken fouten en kijken daarna terug. Wat ging goed, waar liep je vast, en wat doe je de volgende keer anders? Een tip van een ander helpt, zolang die over het werk gaat en niet over jou.',
      vereist: ['taal.g4.woordenschat'],
      uitleg: [
        { soort: 'stap', tekst: 'Kies iets dat je af hebt. Noem een ding dat gelukt is en wijs aan waar je dat ziet. Noem een ding dat beter kan. Kies een doel voor de volgende keer.' },
        { soort: 'eenvoudig', tekst: 'Vraag jezelf: wat houd ik, wat verander ik?' },
        { soort: 'praktijk', tekst: 'Geef een tip altijd met een voorbeeld: "Bij deze zin wist ik niet wie er praatte" helpt meer dan "het is onduidelijk".' }],
      maken: { opdracht: 'Pak een tekst of spreekbeurt die je dit jaar hebt gemaakt. Schrijf op hoe je het hebt aangepakt, wat goed ging, welke tip je kreeg en wat je de volgende keer anders doet.',
        punten: ['Je vertelt hoe je het aanpakte', 'Je wijst aan wat goed ging en wat beter kan', 'Je kiest een duidelijk doel voor de volgende keer'] } },
    { id: 'taal.g6.mijn-taal', naam: 'Jouw taal en hoe je overkomt',
      les: 'Iedereen heeft een eigen mengsel van taal: thuis, op school, met vrienden, misschien in een andere taal of een dialect. Met je woorden en gebaren laat je iets van jezelf zien. Geen enkele taal is minder waard; het verschil zit in waar en met wie je haar gebruikt.',
      uitleg: [
        { soort: 'praktijk', tekst: 'Hoe zeg je hallo tegen je beste vriend, tegen je oma en tegen de directeur? Drie keer hetzelfde, drie keer anders.' },
        { soort: 'analogie', tekst: 'Taal is net kleding. Je hebt iets voor het strand en iets voor een feest, en het is allemaal van jou.' },
        { soort: 'visueel', tekst: 'Teken jezelf en zet er wolkjes omheen: thuis, school, sport, vrienden. Schrijf in elk wolkje woorden die je daar gebruikt.' }],
      maken: { opdracht: 'Laat zien hoe jij praat op twee of drie verschillende plekken. Geef voorbeelden van woorden of gebaren en vertel waarom je daar zo praat. Kies zelf wat je wilt delen.',
        punten: ['Je geeft voorbeelden van verschillende plekken', 'Je legt uit waarom je taal daar anders is', 'Je vertelt hoe het op een ander kan overkomen'],
        let: 'Dit gaat over wie een kind is. Beoordeel de uitleg en nooit de taal, het dialect of de afkomst, en vraag niet door op wat het kind niet wil delen.' } }
  ]}
];
