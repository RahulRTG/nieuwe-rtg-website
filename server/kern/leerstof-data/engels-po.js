/* Engelse woordenschat en doelen voor de basisschool. */
const WOORDEN = [
  ['hond', 'dog'], ['kat', 'cat'], ['huis', 'house'], ['school', 'school'], ['boek', 'book'],
  ['water', 'water'], ['vriend', 'friend'], ['broer', 'brother'], ['zus', 'sister'], ['stad', 'city'],
  ['brood', 'bread'], ['fiets', 'bike'], ['boom', 'tree'], ['dag', 'day'], ['nacht', 'night'],
  ['groot', 'big'], ['klein', 'small'], ['snel', 'fast'], ['moeilijk', 'difficult'], ['makkelijk', 'easy'],
  ['lopen', 'to walk'], ['eten', 'to eat'], ['lezen', 'to read'], ['slapen', 'to sleep'], ['spelen', 'to play']
];

module.exports.ENGELS_PO = [
  { groep: 7, doelen: [
    { id: 'engels.g7.woorden', naam: 'Engelse woorden om te beginnen',
      les: 'Veel Engelse woorden lijken op het Nederlands: water is water, school is school. Andere moet je leren: hond is dog, boek is book.',
      uitleg: [
        { soort: 'praktijk', tekst: 'Je kent al meer Engels dan je denkt: uit spelletjes, liedjes en filmpjes. Let er een dag op en tel hoeveel woorden je herkent.' },
        { soort: 'stap', tekst: 'Leer woorden in paren en oefen beide kanten op: van Nederlands naar Engels en terug. Alleen herkennen is niet genoeg om zelf te praten.' }],
      gen: { soort: 'koppel', vraag: 'Wat is "%s" in het Engels?', terug: 'Wat betekent "%s"?', paren: WOORDEN } },
    { id: 'engels.g7.getallen', naam: 'Getallen, kleuren en dagen',
      les: 'One, two, three; red, blue, green; Monday, Tuesday. Dit zijn de woorden die je in elk gesprek en elk spel tegenkomt.',
      vereist: ['engels.g7.woorden'],
      uitleg: [
        { soort: 'stap', tekst: 'De dagen en maanden krijgen in het Engels altijd een hoofdletter: Monday, September. In het Nederlands juist niet.' },
        { soort: 'praktijk', tekst: 'Tel in het Engels bij het traplopen of het opruimen. Getallen leer je door ze te gebruiken, niet door ze op te schrijven.' }],
      gen: { soort: 'koppel', vraag: 'Wat is "%s" in het Engels?', terug: 'Wat betekent "%s"?',
        paren: [['drie', 'three'], ['zeven', 'seven'], ['twaalf', 'twelve'], ['twintig', 'twenty'],
          ['rood', 'red'], ['blauw', 'blue'], ['groen', 'green'], ['geel', 'yellow'],
          ['maandag', 'Monday'], ['woensdag', 'Wednesday'], ['zaterdag', 'Saturday'], ['zondag', 'Sunday']] } }
  ]},
  { groep: 8, doelen: [
    { id: 'engels.g8.zinnen', naam: 'Korte Engelse zinnen',
      les: 'Met een paar vaste zinnen kom je ver: "My name is...", "I am twelve years old", "Where is the station?", "I do not understand".',
      vereist: ['engels.g7.getallen'],
      uitleg: [
        { soort: 'stap', tekst: 'Leer hele zinnen in plaats van losse woorden. Een zin die je kunt zeggen, is bruikbaarder dan tien woorden die je herkent.' },
        { soort: 'praktijk', tekst: '"Sorry, I do not understand. Can you repeat that?" is de nuttigste zin van allemaal: daarmee kom je uit elk gesprek verder.' }],
      gen: { soort: 'koppel', vraag: 'Hoe zeg je "%s" in het Engels?', terug: 'Wat betekent "%s"?',
        paren: [['Ik heet Sam', 'My name is Sam'], ['Ik ben twaalf jaar', 'I am twelve years old'],
          ['Waar is het station?', 'Where is the station?'], ['Ik begrijp het niet', 'I do not understand'],
          ['Hoeveel kost dit?', 'How much is this?'], ['Kunt u dat herhalen?', 'Can you repeat that?'],
          ['Ik kom uit Nederland', 'I am from the Netherlands'], ['Mag ik naar de wc?', 'May I go to the toilet?']] } },
    { id: 'engels.g8.werkwoorden', naam: 'Engelse werkwoorden in het nu',
      les: 'I walk, you walk, he walks: bij he, she en it komt er een s bij. Dat ene kleine verschil is de eerste echte grammaticaregel van het Engels.',
      vereist: ['engels.g8.zinnen'],
      uitleg: [
        { soort: 'analogie', tekst: 'Het lijkt op de t in het Nederlands: ik loop, hij loopt. In het Engels is het een s, en alleen bij he, she en it.' },
        { soort: 'stap', tekst: 'Twijfel je? Zeg de zin met "he" ervoor. Hoort daar een s achter het werkwoord, dan is dat de vorm die je nodig hebt.' }],
      gen: { soort: 'koppel', vraag: 'Wat is de goede vorm: %s', terug: 'Bij welke zin hoort "%s"?',
        paren: [['I ... (to walk)', 'walk'], ['he ... (to walk)', 'walks'], ['she ... (to read)', 'reads'],
          ['we ... (to play)', 'play'], ['it ... (to eat)', 'eats'], ['they ... (to sleep)', 'sleep']] } }
  ]}
];
