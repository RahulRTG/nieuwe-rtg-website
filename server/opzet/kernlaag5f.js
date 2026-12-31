/* DE KERN SAMENSTELLEN -- deel 5f: RTG Festival (en de horecabon en de
   promotiecode van RTG Eten, onderaan).

   Een eigen deel en niet een regel in ./kernlaag5.js, om twee redenen. Die
   staat met 9,4 kB tegen de omvangsgrens aan, en belangrijker: deze wereld
   hangt onder EEN naam in de kern en niet als losse functies.

   WAAROM ONDER EEN NAAM. De kern is een zak met ruim negenhonderd namen. Een
   festival levert er zevenendertig, en daar zitten er een paar bij die in zo'n
   zak levensgevaarlijk generiek zijn: `scan`, `bezetting`, `magHier`,
   `instroom`, `offset`. Een Object.assign zou een gelijknamige naam van een
   ander domein stil overschrijven -- precies de stille breuk waar de
   domeingrens (./domeingrens.js) voor is gebouwd, alleen dan een laag eronder,
   waar geen grens meer helpt. Dus: kern.festival, en de router pakt uit wat hij
   nodig heeft.

   Wordt NA kernlaag5 aangeroepen en ver VOOR kernlaag7b (de routers); zie
   server.js. De volgorde binnen de wereld zelf staat in kern/festival/index.js. */
'use strict';

module.exports = (kern, hulp) => {
  const { crypto, db, save, bewerkCollectie, schoon } = hulp;
  /* De kern gaat als FUNCTIE mee en niet als waarde: kern/festival/signalen.js
     leest bevRooster en storingLijst, en die staan er op dit moment wel maar
     een volgende laag kan er nog bij zetten. Een functie leest laat; een waarde
     bevriest wat er nu is (zelfde reden als de Proxy in ./domeingrens.js). */
  kern.festival = require('../kern/festival')({ db, save, bewerkCollectie, crypto, schoon, kern: () => kern });
  /* Twee geldwaardige codes met een eigen collectietransactie (CODECREDENTIALS.json):
     de horecabon/polsband (horeca.bon_en_polsbandsaldo) en de promotiecode van RTG
     Eten (eten.kortingscode). Hier en niet in een router: EEN instantie per proces,
     en een router krijgt geen bewerkCollectie. Onder een eigen naam, om dezelfde
     reden als kern.festival hierboven. */
  kern.horecaBonlaag = require('../kern/horeca/bon')({ db, bewerkCollectie, crypto });
  kern.etenKorting = require('../kern/eten/kortingscode')({ db, bewerkCollectie, crypto });
  /* De horecateruggave betaalt online geld terug langs de betaalwaarheid. Een
     router leest die niet zelf: dat maakte betaalWaarheid een naam die het
     supplier-domein met andere domeinen deelt (kernGedeeld). Hier krijgt de
     zaak alleen de handelingen die de teruggave nodig heeft, laat gebonden
     (de betaalwaarheid hangt in kernlaag3) en afwezig als zij er niet is, zodat
     kern/horeca/teruggave.js dan met reden weigert. */
  const waarheidDoet = naam => {
    const w = kern.betaalWaarheid;
    return w && typeof w[naam] === 'function' ? w[naam].bind(w) : undefined;
  };
  kern.horecaTerugbetaling = Object.freeze({
    get van() { return waarheidDoet('van'); },
    get terugbetalen() { return waarheidDoet('terugbetalen'); },
    get terugLoopt() { return waarheidDoet('terugLoopt'); },
    get terugVrij() { return waarheidDoet('terugVrij'); }
  });
  /* De lus rond een RTG Eten-bestelling (kern/eten/lus.js): stoppen met geld
     terug, meldingen aan beide kanten en de afloop zonder antwoord. Een instantie,
     want de gastdeur en de zaakdeur moeten elkaars lopende annulering zien. Lui
     gebouwd: hij leest namen die een latere kernlaag pas hangt. */
  let lus = null;
  Object.defineProperty(kern, 'etenLus', { enumerable: true, configurable: true,
    get() { return lus || (lus = require('../kern/eten/lus')(kern)); } });
};
