/* DE RECHTSVORMEN VAN CONTINENTAAL EUROPA (BE, DE, FR, ES).

   Apart van ./rechtsvorm-angelsaksisch.js, en niet alleen om de bestandsgrootte:
   deze landen delen een rechtstraditie waarin een kapitaalvennootschap bij de
   NOTARIS ontstaat en daarna in een register komt. Dat verschil zit in bijna
   elke oprichtingsstap hieronder, en het is precies waar iemand zich op
   verkijkt die een Britse Ltd met een Duitse GmbH vergelijkt.

   De regels waaraan deze tabel zich houdt -- geen verzonnen landen, geen
   Nederlandse instanties, geen Nederlandse fiscale begrippen -- staan in de kop
   van ./rechtsvorm-landen.js. */
'use strict';


const LANDEN = {
  BE: require('./rechtsvorm-be'),
  DE: require('./rechtsvorm-de'),
  FR: require('./rechtsvorm-fr'),
  ES: require('./rechtsvorm-es'),
};

module.exports = { LANDEN };
