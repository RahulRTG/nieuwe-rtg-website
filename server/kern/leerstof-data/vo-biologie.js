/* Voortgezet onderwijs: biologie. Bestaande niveaus, doel-id's en generatoren. */
const VMBO = ['vmbo-bb', 'vmbo-kb', 'vmbo-gl', 'vmbo-tl'];
const ALLE_VO = VMBO.concat(['havo', 'vwo']);
module.exports = { vak: 'biologie', fasen: ALLE_VO, doelen: [
    { id: 'biologie.vo.cellen', naam: 'Cellen: de bouwstenen van het leven',
      les: 'Alles wat leeft bestaat uit cellen. Een plantencel heeft een celwand en bladgroenkorrels; een dierlijke cel niet.',
      vereist: ['natuur.g6.lichaam'],
      uitleg: [
        { soort: 'stap', tekst: 'Onthoud het verschil aan de buitenkant: een celwand maakt de plantencel stevig en hoekig, een dierlijke cel is rond en soepel.' },
        { soort: 'analogie', tekst: 'De kern is het kantoor met de bouwtekeningen, de mitochondrien zijn de energiecentrales en het celmembraan is de portier.' }],
      gen: { soort: 'koppel', vraag: 'Wat doet %s in de cel?',
        paren: [['de celkern', 'het erfelijk materiaal bewaren'], ['het mitochondrion', 'energie leveren'],
          ['het celmembraan', 'bepalen wat er in en uit gaat'], ['de celwand', 'de plantencel stevigheid geven'],
          ['de bladgroenkorrel', 'fotosynthese uitvoeren'], ['het cytoplasma', 'de ruimte waarin alles ligt']] } },
    { id: 'biologie.vo.lichaam', naam: 'Organen en orgaanstelsels',
      les: 'Organen werken samen in stelsels: het bloedvatenstelsel vervoert, het ademhalingsstelsel haalt zuurstof, het verteringsstelsel breekt voedsel af.',
      vereist: ['biologie.vo.cellen'],
      uitleg: [
        { soort: 'stap', tekst: 'Werk van klein naar groot: cel, weefsel, orgaan, orgaanstelsel, organisme. Elk niveau doet iets wat het niveau eronder niet kan.' },
        { soort: 'praktijk', tekst: 'Buiten adem na het rennen: je ademhalingsstelsel en je bloedsomloop werken samen om je spieren zuurstof te geven.' }],
      gen: { soort: 'indeling', vraag: 'Bij welk orgaanstelsel hoort %s?',
        groepen: { 'bloedsomloop': ['het hart', 'de slagader', 'de ader'],
          'ademhaling': ['de longen', 'de luchtpijp', 'het middenrif'],
          'vertering': ['de maag', 'de dunne darm', 'de lever'],
          'zenuwstelsel': ['de hersenen', 'het ruggenmerg', 'een zenuw'] } } },
    { id: 'biologie.vo.erfelijkheid', naam: 'Erfelijkheid en DNA', fasen: ['havo', 'vwo'],
      les: 'DNA is de code voor hoe een organisme wordt gebouwd. Je krijgt de helft van elke ouder; dominante eigenschappen overheersen recessieve.',
      vereist: ['biologie.vo.cellen'],
      uitleg: [
        { soort: 'analogie', tekst: 'DNA is een receptenboek in elke cel. Een gen is een recept, en een chromosoom is een hoofdstuk met veel recepten.' },
        { soort: 'stap', tekst: 'Bij twee ouders met elk een dominant en een recessief allel is een op de vier kinderen recessief. Dat is de kruisingstabel.' }],
      gen: { soort: 'koppel', vraag: 'Wat is %s?',
        paren: [['DNA', 'het erfelijk materiaal'], ['een gen', 'een stukje DNA voor een eigenschap'],
          ['een chromosoom', 'een pakketje DNA in de celkern'], ['dominant', 'de eigenschap die overheerst'],
          ['recessief', 'de eigenschap die pas zichtbaar is zonder dominante'], ['een mutatie', 'een verandering in het DNA']] } }
  ]};
