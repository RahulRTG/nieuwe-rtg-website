/* DE CIJFERREGELS VAN DE MARKETINGOCHTEND (./ochtend.js, MARKETING.md par. 0.7).

   Drie regels uit de dagcijfers van gisteren, die de routelaag aanreikt (de smalle
   ingang opzet/kanalentoegang.js `dagcijfers`): hoe vaak de site werd gezien, wat er
   binnenkwam en wat er betaald is. Binnenkomen doet een klant op vier manieren --
   een boeking, een bestelling, een vraag in de Mall en een bericht via de website --
   en die staan er alle vier in, elk met zijn eigen woord.

   WAT NIET WORDT GETELD, STAAT ERBIJ. De Salon telt geen bereik per dag. Dat is geen
   nul en geen storing maar iets wat dit huis niet bijhoudt; de kop van de ochtend zegt
   daarom nooit dat ALLES loopt, maar dat loopt wat hij nakijkt. */
'use strict';

/* Zonder aangereikte cijfers staan deze regels er als `onbekend`. */
const NIET_AANGESLOTEN = Object.freeze([
  { id: 'bereik', wat: 'Tellingen van uw site', reden: 'nog niet op de marketingochtend aangesloten' },
  { id: 'aanvragen', wat: 'Nieuwe aanvragen en boekingen', reden: 'nog niet op de marketingochtend aangesloten' },
  { id: 'omzet', wat: 'Wat er betaald is', reden: 'nog niet op de marketingochtend aangesloten' }
]);
const NIET_GETELD = Object.freeze(['het bereik op De Salon (dat wordt niet per dag bijgehouden)']);

const euro = (n) => '€ ' + (Math.round((Number(n) || 0) * 100) / 100).toFixed(2).replace('.', ',');
const opsomming = (rij) => (rij.length < 2 ? rij.join('') : rij.slice(0, -1).join(', ') + ' en ' + rij[rij.length - 1]);

const BINNEN = [
  ['binnen', 'boeking of bestelling', 'boekingen en bestellingen'],
  ['mall', 'vraag in de Mall', 'vragen in de Mall'],
  ['berichten', 'bericht via uw website', 'berichten via uw website']
];

function cijferRegels(c) {
  const s = c.site;
  const binnen = BINNEN.map(([veld, een, meer]) => ({ n: Number(c[veld]) || 0, een, meer })).filter((x) => x.n > 0);
  return [
    s
      ? { id: 'bereik', graad: 'gemeten', aandacht: false, aantal: s.geopend,
        tekst: 'Gisteren werd uw site ' + s.geopend + ' keer geopend en stond hij ' + s.verschenen + ' keer in de zoekresultaten van de RTG-browser' +
          (s.online ? '' : ' (hij staat niet online)') + '.' }
      : { id: 'bereik', graad: 'gemeten', aandacht: false, aantal: 0,
        tekst: 'Uw zaak heeft nog geen website op het RTG-web; er is geen sitebereik te tellen.' },
    { id: 'aanvragen', graad: 'gemeten', aandacht: false, aantal: binnen.reduce((a, x) => a + x.n, 0),
      tekst: binnen.length ? 'Gisteren kwam binnen: ' + opsomming(binnen.map((x) => x.n + ' ' + (x.n === 1 ? x.een : x.meer))) + '.'
        : 'Gisteren kwam er niets binnen: geen boeking, bestelling, vraag in de Mall of bericht via uw website.' },
    { id: 'omzet', graad: 'gemeten', aandacht: false, bedrag: c.omzet,
      tekst: 'Gisteren is er ' + euro(c.omzet) + ' betaald aan boekingen en bestellingen, zonder wat werd terugbetaald.' }
  ];
}

module.exports = { cijferRegels, NIET_AANGESLOTEN, NIET_GETELD };
