/* WAT ER AL STOND TOEN HET STEMGEHEIM OOK IN DE OPSLAG GING GELDEN.

   Een stem of een anoniem antwoord hing in de opslag nog aan een mens: door de
   sleutel ernaast, de milliseconde, of de plek in de lijst. Nieuwe regels hebben
   dat niet meer; deze overgang haalt het uit de regels van daarvoor. Elk domein
   weet zelf wat er aan zijn eigen regels moet gebeuren, hier staat alleen welke
   verzamelingen het zijn.

   - VOOR HET VERKEER, bij elke start (./toegangsmigraties.js). Niemand hoeft er
     iets voor te doen. Is er niets meer over, dan opent er geen transactie.
   - HERHAALBAAR. `nodig` herkent een oude regel aan de regel zelf en niet aan een
     vlaggetje. Ook een teruggezette back-up gaat zo bij de eerstvolgende start om.
   - DE OUDE WAARDE GAAT OOK UIT DE VRIJE RUIMTE van het SQLite-bestand (`veeg`).
     Uit een back-up van daarvoor niet: die houdt hem tot hij verloopt. */
'use strict';

const VERZAMELINGEN = Object.freeze([
  ['rijkStemmen', () => require('../kern/overheid/stemregister')],
  ['beraad', () => require('../kern/beraad/stembus')],
  ['rtfos', () => require('../kern/rtfos/anoniem')],
  ['magnaatOordelen', () => require('../kern/magnaat-leven/oordeel').OVERGANG.magnaatOordelen],
  ['magnaatLeven', () => require('../kern/magnaat-leven/oordeel').OVERGANG.magnaatLeven],
  ['officeAntwoorden', () => require('../kern/office/formulier')],
  ['foundation', () => require('../school/peiling-telling')]
]);

module.exports = function maakStemgeheimOvergang({ verzamelingen, bewerkCollectie, merk, veeg, log = console }) {
  return function migreer() {
    const nu = verzamelingen();
    const werk = VERZAMELINGEN.map(([naam, laad]) => [naam, laad()])
      .filter(([naam, domein]) => nu[naam] != null && domein.nodig(nu[naam], nu));
    const stap = (i) => {
      if (i < werk.length) {
        const [naam, domein] = werk[i];
        const uit = bewerkCollectie(naam, (waarde) => { domein.zetOm(waarde, merk, verzamelingen()); });
        return uit && typeof uit.then === 'function' ? uit.then(() => stap(i + 1)) : stap(i + 1);
      }
      if (!werk.length) return undefined;
      log.info('[stemgeheim] losgemaakt van de mens: ' + werk.map(([naam]) => naam).join(', '));
      if (typeof veeg === 'function' && !veeg())
        log.warn('[stemgeheim] de vrije ruimte van store.db is niet geveegd; de oude waarden kunnen daar nog in staan');
      return undefined;
    };
    return stap(0);
  };
};
module.exports.VERZAMELINGEN = VERZAMELINGEN;
