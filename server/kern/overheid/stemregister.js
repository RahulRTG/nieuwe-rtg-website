/* HET STEMREGISTER: WIE er al stemde, en verder niets.

   "Het stembriefje blijft geheim" stond er al: dit register weet DAT u stemde, de
   teller van de verkiezing weet WAT er is gekozen, en ze worden nergens aan
   elkaar geknoopt. Er zat toch een knoop in. De stand is openbaar en loopt mee.
   Wie hem zag verspringen en hier de milliseconde of de laatste regel las, wist
   welke stem van wie was. Daarom staat er alleen de dag bij, en komt een regel op
   een willekeurige plek.

   Dat iemand niet twee keer stemt, hangt aan dit register en aan niets anders.
   Wat overblijft: op een dag met een enkele stem zegt de dag genoeg. */
'use strict';

const { legErtussen, schud } = require('../../lib/losvolgorde');
const { dag } = require('../../lib/burgerpad');

const heeftGestemd = (lijst, verkiezingId, key) =>
  (lijst || []).some(s => s.verkiezingId === verkiezingId && s.key === key);
const schrijfIn = (lijst, verkiezingId, key) => legErtussen(lijst, { verkiezingId, key, at: dag() });

/* De regels van voor 22 december 2026 stonden op de milliseconde en op volgorde
   van binnenkomst (../../opzet/stemgeheim-overgang.js). */
const alleenDag = (at) => (Number.isFinite(Date.parse(at)) ? dag(Date.parse(at)) : null);
const nodig = (lijst) => Array.isArray(lijst) && lijst.some(s => s && s.at !== alleenDag(s.at));
function zetOm(lijst) {
  if (!nodig(lijst)) return 0;
  schud(lijst).forEach((s, i) => { lijst[i] = { ...s, at: alleenDag(s.at) }; });
  return lijst.length;
}

module.exports = { heeftGestemd, schrijfIn, nodig, zetOm };
