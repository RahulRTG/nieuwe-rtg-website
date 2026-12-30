/* RTG School: hervatten -- de draad weer oppakken na een half jaar of na tien jaar.

   Wie lang weg was, heeft bewijs dat nog staat en kennis die misschien is
   weggezakt. Alles opnieuw doen is zonde, en doen alsof er niets is gebeurd
   laat iemand vastlopen op het volgende doel. Deze laag kiest wat er EERST even
   opgehaald moet worden. Hij rekent alleen en bewaart niets; het dagplan
   (./leerstof-dag.js) zet het klaar.

   1. ALLEEN WAT JE NU NODIG HEBT. Honderd oude doelen zijn geen honderd
      herhalingen. Vooraan staat de voorkennis van het eerstvolgende doel.
   2. WAT JE LIET ZIEN, BLIJFT STAAN. Er vervalt nooit bewijs omdat er tijd
      voorbij is. Lukt het ophalen niet, dan komt het binnenkort terug.
   3. HOE LANG HET GELEDEN IS, ZEGGEN WE NIET. Zie regel 1 van
      ./onderwijs-geheugen.js: herhalen is geen achterstand.
   4. EEN VERNIEUWDE EIS IS GEEN AFKEURING. Is er sinds het bewijs van school een
      nieuwe officiele uitgave, dan staat dat erbij. Het oude bewijs blijft
      wijzen naar de eis waartegen het is gegeven. */
const { INTERVALLEN } = require('./onderwijs-geheugen');
const { eisGrondslag } = require('./leerstof-officieel');

// langer niet gezien dan de langste tussenpoos van het geheugen
const LANG = Math.max(...INTERVALLEN) * 86400000;

const gezienOp = (rij) => [rij.op, rij.laatste, (rij.herhaal || {}).laatst].filter(Boolean).sort().at(-1) || '';
const isLang = (rij, nu) => !!rij && Date.parse(nu) - Date.parse(gezienOp(rij)) > LANG;

/* Was iemand echt weg? Dan is er niets wat hij onlangs nog liet zien. */
function wasWeg(behaald, nu) {
  const rijen = Object.values(behaald);
  return rijen.length > 0 && rijen.every(rij => isLang(rij, nu));
}

/* De voorkennis onder een doel die lang niet is gezien. */
const oudeVoorkennis = (doel, behaald, nu) => (doel.vereist || []).filter(v => isLang(behaald[v], nu));

/* De officiele uitgave die er kwam NA het laatste bewijs van school, of null.
   Zonder grondslag bij het bewijs weten we het niet, en dan zeggen we niets. */
function nieuweUitgave(bewijs, doelId, zoek = eisGrondslag) {
  const oud = (bewijs || []).filter(b => b.grondslag).sort((a, b) => (a.at < b.at ? 1 : -1))[0];
  const nu = oud && zoek([doelId]);
  if (!nu) return null;
  const kende = [oud.grondslag].concat(oud.grondslag.ook || []).map(g => g.uitgave);
  return kende.includes(nu.uitgave) ? null : nu.uitgave;
}

module.exports = { wasWeg, isLang, oudeVoorkennis, nieuweUitgave };
