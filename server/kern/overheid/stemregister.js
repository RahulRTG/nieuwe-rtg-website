/* HET STEMREGISTER: WIE er al stemde, en verder niets.

   "Het stembriefje blijft geheim" stond er al: dit register weet DAT u stemde, de
   teller van de verkiezing weet WAT er is gekozen, en ze worden nergens aan
   elkaar geknoopt. Er zat toch een knoop in. De stand is openbaar en loopt mee.
   Wie hem zag verspringen en hier de milliseconde of de laatste regel las, wist
   welke stem van wie was. Daarom staat er alleen de dag bij, en komt een regel op
   een willekeurige plek.

   Dat iemand niet twee keer stemt, hangt aan dit register en aan niets anders.
   Wat overblijft: op een dag met een enkele stem zegt de dag genoeg. En wie de
   opslag voor en na een stem leest, ziet wie erbij kwam en welke teller opliep; dat
   staat ook in het WAL-bestand (../beraad/stembus.js, WAT DIT NIET KAN). */
'use strict';

const { legErtussen, schud } = require('../../lib/losvolgorde');
const { dag, dagVan } = require('../../lib/burgerpad');

const heeftGestemd = (lijst, verkiezingId, key) =>
  (lijst || []).some(s => s.verkiezingId === verkiezingId && s.key === key);
const schrijfIn = (lijst, verkiezingId, key) => legErtussen(lijst, { verkiezingId, key, at: dag() });

/* De regels van voor 22 december 2026 stonden op de milliseconde en op volgorde
   van binnenkomst (../../opzet/stemgeheim-overgang.js). */
const nodig = (lijst) => Array.isArray(lijst) && lijst.some(s => s && s.at !== dagVan(s.at));
function zetOm(lijst) {
  if (!nodig(lijst)) return 0;
  schud(lijst).forEach((s, i) => { lijst[i] = { ...s, at: dagVan(s.at) }; });
  return lijst.length;
}

module.exports = { heeftGestemd, schrijfIn, nodig, zetOm };
