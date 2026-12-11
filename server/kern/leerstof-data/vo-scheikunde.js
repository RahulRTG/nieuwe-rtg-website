/* Voortgezet onderwijs: scheikunde. Bestaande niveaus, doel-id's en generatoren. */
module.exports = { vak: 'scheikunde', fasen: ['havo', 'vwo'], doelen: [
    { id: 'scheikunde.havo.symbolen', naam: 'Elementen en symbolen',
      les: 'Elk element heeft een symbool van een of twee letters: H is waterstof, O zuurstof, Fe ijzer. Water is H2O: twee waterstof en een zuurstof.',
      uitleg: [
        { soort: 'stap', tekst: 'De eerste letter is altijd een hoofdletter, de tweede altijd klein. CO is koolstofmonoxide, Co is kobalt -- dat verschil is geen slordigheid.' },
        { soort: 'praktijk', tekst: 'Veel symbolen komen uit het Latijn: Fe van ferrum (ijzer), Na van natrium, Au van aurum (goud).' }],
      gen: { soort: 'koppel', vraag: 'Welk element is %s?', terug: 'Wat is het symbool van %s?',
        paren: [['H', 'waterstof'], ['O', 'zuurstof'], ['C', 'koolstof'], ['N', 'stikstof'],
          ['Fe', 'ijzer'], ['Cu', 'koper'], ['Na', 'natrium'], ['Cl', 'chloor'],
          ['Ca', 'calcium'], ['Au', 'goud'], ['Ag', 'zilver'], ['Zn', 'zink']] } },
    { id: 'scheikunde.havo.stoffen', naam: 'Zuivere stoffen en mengsels',
      les: 'Een zuivere stof bestaat uit een soort deeltjes, een mengsel uit meer. Zout in water is een oplossing; olie en water is een emulsie.',
      vereist: ['scheikunde.havo.symbolen'],
      uitleg: [
        { soort: 'stap', tekst: 'Kun je het scheiden zonder de stof zelf te veranderen (filtreren, indampen, destilleren)? Dan was het een mengsel.' },
        { soort: 'praktijk', tekst: 'Kraanwater is een mengsel, gedestilleerd water is (bijna) zuiver. Lucht is ook een mengsel: stikstof, zuurstof en een beetje van de rest.' }],
      gen: { soort: 'indeling', vraag: 'Wat is %s?',
        groepen: { 'zuivere stof': ['gedestilleerd water', 'zuurstof', 'ijzer', 'suiker'],
          'mengsel': ['kraanwater', 'lucht', 'melk', 'brons'],
          'scheidingsmethode': ['filtreren', 'indampen', 'destilleren', 'centrifugeren'] } } },
    { id: 'scheikunde.havo.concentratie', naam: 'Concentratie berekenen',
      les: 'Concentratie is hoeveelheid stof per volume: c = m / V. Een oplossing van 20 gram zout in 2 liter water heeft 10 gram per liter.',
      vereist: ['scheikunde.havo.stoffen', 'wiskunde.vo.verhoudingen'],
      uitleg: [
        { soort: 'stap', tekst: 'Deel de massa door het volume. Let op de eenheden: gram per liter is iets anders dan gram per milliliter.' },
        { soort: 'praktijk', tekst: 'Op elk etiket van een schoonmaakmiddel of medicijn staat een concentratie. Verdunnen betekent hetzelfde spul in meer vloeistof: de concentratie daalt.' }],
      gen: { soort: 'formule', vraag: 'Er wordt %a gram zout opgelost in %b liter water. Wat is de concentratie in gram per liter?',
        a: [20, 400, 20], b: [2, 10, 1], antwoord: 'a/b' } }
  ]};
