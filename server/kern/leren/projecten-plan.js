/* De modelvrije projectplanner bewaart alleen vaste, herkenbare sjablonen.
   Een vrije projecttitel is geen grond om taken namens een kind te verzinnen. */
'use strict';

const { werkkaart } = require('../../lib/ai-vrij');

const SJABLONEN = [
  { test: /spreekbeurt|presentatie/i, taken: ['Kies je onderwerp en schrijf op waarom je het koos', 'Zoek drie goede bronnen (boek, site, iemand die er veel van weet)', 'Maak een begin, een midden en een slot', 'Maak je poster of je dia-presentatie', 'Oefen hardop, ook op de tijd', 'Bedenk twee vragen voor je publiek'] },
  { test: /werkstuk|verslag/i, taken: ['Maak een hoofdstukindeling (inleiding, drie vragen, slot)', 'Zoek per hoofdstuk een bron en schrijf steekwoorden op', 'Schrijf de eerste versie zonder aan mooi te denken', 'Lees elkaars stukken en geef een tip en een top', 'Maak een voorkant en de bronnenlijst', 'Laat iemand anders de spelling controleren'] },
  { test: /knutsel|bouw|maak/i, taken: ['Teken eerst hoe het eruit moet zien', 'Maak een lijstje van alle spullen', 'Verdeel wie wat meeneemt', 'Bouw een proefversie en kijk wat beter kan', 'Maak de echte versie samen af', 'Ruim samen op en maak een foto van het resultaat'] }
];

function vasteTaken(project) {
  const sjabloon = SJABLONEN.find(x => x.test.test(project.titel + ' ' + project.wat));
  return sjabloon ? sjabloon.taken.slice() : null;
}

function takenVoorSjabloon(soort) {
  const index = ['presentatie', 'verslag', 'bouwen'].indexOf(soort);
  return index < 0 ? null : SJABLONEN[index].taken.slice();
}

function handmatigeProjectkaart(project) {
  const antwoord = 'Handmatige projectkaart: dit project past niet in een gecontroleerd vast sjabloon. Voeg zelf taken toe die bij jullie doel passen.';
  return {
    status: 200, ok: true, erbij: 0, ai: false, modus: 'handmatig', bron: 'handmatige-projectkaart', handmatig: true, antwoord,
    werkkaart: werkkaart({
      capability: 'leren.projecten.plan', titel: 'Eigen projectplan maken',
      beperking: 'De AI-vrije route verzint of bewaart geen taken voor een onbekend project.',
      velden: [{ id: 'eigen-taken', label: 'Eigen taken', verplicht: true, uitleg: 'Voeg alleen taken toe die jullie samen hebben afgesproken.' }],
      volgende: [{ type: 'takenlijst', label: 'Voeg een taak toe', route: '/apps/foundation/projecten.html' }],
      tekst: antwoord
    })
  };
}

module.exports = { vasteTaken, takenVoorSjabloon, handmatigeProjectkaart };
