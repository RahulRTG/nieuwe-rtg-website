'use strict';
/* DE p99 IN HELE MILLISECONDEN, voor het vergelijken met main (./machinepaar.js).

   De Beproeving telt haar antwoordtijden in vakken (GRENZEN: ... 89, 144, 233, 377 ...)
   en meldt de bovenkant van het vak. Voor haar drempel van 2000 ms is dat fijn genoeg,
   voor een marge van 10% niet: 145 en 233 ms zijn daar allebei "233", en een stap naar
   het volgende vak is meteen 62%. Zo bleef een versnelling op 28 december 2026
   onzichtbaar, en had een vertraging binnen het vak dat ook gedaan.

   Main moet met dezelfde teller gemeten worden, ook zolang zijn eigen Beproeving hem
   niet heeft. Zijn bestanden wijzigen kan niet: dan hoort de meting niet meer bij die
   commit. Als preload (node -r) voegt deze module de teller daarom bij het laden toe
   aan het script in het geheugen. Past dat niet precies, dan stopt de meting: liever
   geen cijfer dan een cijfer van iets anders. */
const HOOGSTE = 20000;

function maak() {
  const vak = new Uint32Array(HOOGSTE + 1);
  let n = 0;
  return {
    noteer(ms) { vak[Math.min(HOOGSTE, Math.max(0, Math.ceil(ms)))]++; n++; },
    /* De kleinste hele milliseconde waarbinnen dit deel van de antwoorden viel. */
    deel(q) {
      if (!n) return null;
      const doel = Math.ceil(q * n);
      for (let i = 0, c = 0; i <= HOOGSTE; i++) if ((c += vak[i]) >= doel) return i;
      return HOOGSTE;
    }
  };
}

const NOTEER = 'function noteerLat(ms) { latN++;';
const METERS = 'p99Ms: pctMs(0.99), maxMs: latMax,';
function voegToe(bron) {
  if (bron.includes('p99FijnMs')) return bron; // deze Beproeving heeft hem zelf
  for (const deel of [NOTEER, METERS])
    if (bron.split(deel).length !== 2) throw new Error('fijnmeter: deze Beproeving heeft een andere vorm; `' + deel + '` staat er niet precies een keer');
  return bron.replace(NOTEER, () => 'const fijn = ' + `require(${JSON.stringify(__filename)})` + '.maak();\n' + NOTEER + ' fijn.noteer(ms);')
    .replace(METERS, () => METERS + ' p99FijnMs: fijn.deel(0.99),');
}

/* Als preload: alleen het hoofdscript, en alleen als dat de Beproeving is. */
if (module.parent == null || module.parent.id === 'internal/preload') {
  const Module = require('module'), path = require('path'), echt = Module.prototype._compile;
  const doel = path.resolve(process.argv[1] || '');
  if (path.basename(doel) === 'beproeving.js') Module.prototype._compile = function (bron, bestand, ...rest) {
    if (path.resolve(bestand) !== doel) return echt.call(this, bron, bestand, ...rest);
    Module.prototype._compile = echt;
    return echt.call(this, voegToe(bron), bestand, ...rest);
  };
}

module.exports = { maak, voegToe };
