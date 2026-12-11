/* Voortgezet onderwijs: natuurkunde. Bestaande niveaus, doel-id's en generatoren. */
module.exports = { vak: 'natuurkunde', fasen: ['havo', 'vwo'], doelen: [
    { id: 'natuurkunde.havo.eenheden', naam: 'Grootheden en eenheden',
      les: 'Elke grootheid heeft een eenheid: lengte in meter, massa in kilogram, tijd in seconde. Reken altijd eerst om naar deze basiseenheden.',
      vereist: ['rekenen.g8.meten-metriek'],
      uitleg: [
        { soort: 'stap', tekst: 'Zet voordat je rekent alles om: kilometers naar meters, minuten naar seconden, grammen naar kilogrammen. Daarna klopt de uitkomst vanzelf.' },
        { soort: 'praktijk', tekst: 'De meeste fouten bij natuurkunde zijn geen rekenfouten maar eenheidsfouten. Een antwoord zonder eenheid is geen antwoord.' }],
      gen: { soort: 'metriek' } },
    { id: 'natuurkunde.havo.formules', naam: 'Snelheid, kracht en energie',
      les: 'Snelheid is afstand gedeeld door tijd (v = s/t), kracht is massa maal versnelling (F = m x a), arbeid is kracht maal weg (W = F x s).',
      vereist: ['natuurkunde.havo.eenheden'],
      uitleg: [
        { soort: 'stap', tekst: 'Schrijf de formule op, zet de gegevens erbij met hun eenheid, en reken pas dan. Die volgorde scheelt de helft van de fouten.' },
        { soort: 'analogie', tekst: 'Een formule is een recept: v = s/t zegt letterlijk "deel de afgelegde weg door de tijd die je erover deed".' }],
      gen: { soort: 'formule', vraag: 'Een fietser legt %a meter af in %b seconden. Wat is zijn snelheid in m/s?',
        a: [100, 900, 10], b: [10, 60, 5], antwoord: 'a/b' } },
    { id: 'natuurkunde.havo.ohm', naam: 'De wet van Ohm',
      les: 'Spanning is stroom maal weerstand: U = I x R. Twee gegevens leveren altijd de derde op.',
      vereist: ['natuurkunde.havo.formules'],
      uitleg: [
        { soort: 'stap', tekst: 'Dek in de formule af wat je zoekt. Staat U bovenaan, dan blijft I x R over; zoek je I, dan blijft U / R over.' },
        { soort: 'praktijk', tekst: 'Een lamp die minder fel brandt op een lange kabel: die kabel heeft weerstand, dus valt er spanning over die niet meer bij de lamp aankomt.' }],
      gen: { soort: 'formule', vraag: 'Door een weerstand van %b ohm loopt een stroom van %a ampere. Hoe groot is de spanning in volt?',
        a: [1, 10, 1], b: [2, 40, 2], antwoord: 'a*b' } },
    { id: 'natuurkunde.vwo.dichtheid', naam: 'Dichtheid en massa', fasen: ['vwo'],
      les: 'Dichtheid is massa per volume: rho = m / V. Daarmee weet je of iets drijft of zinkt, zonder het in het water te leggen.',
      vereist: ['natuurkunde.havo.formules'],
      uitleg: [
        { soort: 'stap', tekst: 'Massa in kilogram, volume in kubieke meter, dichtheid in kg per kubieke meter. Water heeft 1000; alles wat minder heeft, drijft.' },
        { soort: 'praktijk', tekst: 'Een blok ijzer zinkt, een ijzeren schip drijft. Het gaat niet om het materiaal maar om massa gedeeld door volume.' }],
      gen: { soort: 'formule', vraag: 'Een blok heeft een massa van %a gram en een volume van %b kubieke centimeter. Wat is de dichtheid in g/cm3?',
        a: [100, 2000, 50], b: [2, 20, 1], antwoord: 'a/b' } }
  ]};
