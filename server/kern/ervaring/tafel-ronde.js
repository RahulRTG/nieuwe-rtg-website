/* Ervaring-deel "tafel-ronde": wat er met tafels gebeurt zonder dat iemand tikt. Wat er
   verloopt staat in ./tafel-einde.js, wat er teruggaat in ./tafel-geldterug.js. */
'use strict';
const { klokbeurt } = require('../../lib/klokbeurt');

module.exports = ({ geld, einde }) => {
  function loopTafelsNa(lijst) {
    const n = geld.loopGeldNa(lijst) + einde.loopTafelsNa(lijst);
    geld.werkTerugLater(lijst);   // lukt het nu niet, dan de volgende ronde
    return n;
  }
  /* De halfuurronde: eerst alle schuld vast, dan pas het geld (./tafel-geldterug.js). */
  async function tafelronde() {
    await klokbeurt('tafels', () => geld.loopGeldNa() + einde.loopTafelsNa());
    await klokbeurt('tafelgeld', () => geld.werkTerugAf());
  }

  return { loopTafelsNa, tafelronde };
};
