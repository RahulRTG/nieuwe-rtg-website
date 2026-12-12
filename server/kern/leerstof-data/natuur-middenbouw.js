/* Natuur en techniek voor groep 4 en 5. Doel-id's en opgavegegevens blijven stabiel. */
module.exports = [
  { groep: 4, doelen: [
    { id: 'natuur.g4.dieren', naam: 'Dieren en hun kenmerken',
      les: 'Zoogdieren drinken melk bij hun moeder, vogels hebben veren en leggen eieren, vissen ademen met kieuwen, insecten hebben zes poten.',
      uitleg: [
        { soort: 'stap', tekst: 'Kijk naar de buitenkant: veren horen bij vogels, schubben bij vissen, haren bij zoogdieren. Tel bij twijfel de poten.' },
        { soort: 'eenvoudig', tekst: 'Een dolfijn en een vleermuis zijn zoogdieren, ook al zwemt de een en vliegt de ander. Het gaat om de melk en de haren, niet om waar het dier leeft.' }],
      gen: { soort: 'indeling', vraag: 'Bij welke diergroep hoort %s?',
        groepen: { 'zoogdier': ['de dolfijn', 'de koe', 'de vleermuis', 'de mens', 'de olifant', 'de muis'],
          'vogel': ['de mus', 'de kip', 'de pinguin', 'de uil', 'de zwaan'],
          'vis': ['de haring', 'de haai', 'de snoek', 'de zalm'],
          'insect': ['de bij', 'de mier', 'de vlinder', 'de kever'] } } },
    { id: 'natuur.g4.seizoenen', naam: 'De seizoenen en de natuur',
      les: 'In de lente groeit alles, in de zomer is het warm, in de herfst vallen de bladeren en in de winter rusten planten en slapen sommige dieren.',
      uitleg: [
        { soort: 'praktijk', tekst: 'Kijk naar dezelfde boom in april en in november. Aan die ene boom zie je het hele verhaal van de seizoenen.' },
        { soort: 'stap', tekst: 'De seizoenen komen doordat de aarde scheef staat: de kant die naar de zon wijst, krijgt zomer.' }],
      gen: { soort: 'indeling', vraag: 'Bij welk seizoen hoort %s?',
        groepen: { 'lente': ['de eerste blaadjes', 'jonge dieren', 'bloesem aan de bomen'],
          'zomer': ['de langste dag', 'rijp fruit', 'warme nachten'],
          'herfst': ['vallende bladeren', 'paddenstoelen', 'vogels die wegtrekken'],
          'winter': ['kale takken', 'winterslaap', 'de kortste dag'] } } }
  ]},

  { groep: 5, doelen: [
    { id: 'natuur.g5.planten', naam: 'Hoe planten groeien',
      les: 'Een plant maakt zijn eigen voedsel met zonlicht, water en lucht; dat heet fotosynthese. De wortels drinken, de bladeren vangen het licht.',
      vereist: ['natuur.g4.seizoenen'],
      uitleg: [
        { soort: 'stap', tekst: 'Licht plus water plus koolstofdioxide uit de lucht wordt suiker en zuurstof. De plant eet de suiker; de zuurstof ademen wij in.' },
        { soort: 'praktijk', tekst: 'Zet een plant een week in het donker en je ziet wat er ontbreekt: zonder licht geen voedsel, hoeveel water je ook geeft.' }],
      gen: { soort: 'koppel', vraag: 'Wat doet %s bij een plant?',
        paren: [['de wortel', 'water en voeding opnemen'], ['het blad', 'licht opvangen'],
          ['de stengel', 'het water omhoog brengen'], ['de bloem', 'zorgen voor zaad'],
          ['de bij', 'stuifmeel overbrengen'], ['het zaad', 'een nieuwe plant beginnen']] } },
    { id: 'natuur.g5.voedselketen', naam: 'De voedselketen',
      les: 'Planten maken voedsel, planteneters eten planten, vleeseters eten dieren. Valt er een schakel weg, dan merkt de hele keten dat.',
      vereist: ['natuur.g5.planten'],
      uitleg: [
        { soort: 'visueel', tekst: 'Teken pijlen die wijzen naar wie eet: gras wijst naar konijn, konijn wijst naar vos. De pijl gaat de kant van de energie op.' },
        { soort: 'praktijk', tekst: 'Verdwijnen de bijen, dan komen er minder vruchten, en dus minder voedsel voor dieren die daarvan leven. Zo hangt alles samen.' }],
      gen: { soort: 'indeling', vraag: 'Wat is %s in de voedselketen?',
        groepen: { 'producent': ['gras', 'een boom', 'algen', 'een varen'],
          'planteneter': ['het konijn', 'de koe', 'de rups', 'het hert'],
          'vleeseter': ['de vos', 'de havik', 'de wolf', 'de snoek'] } } }
  ]}
];
