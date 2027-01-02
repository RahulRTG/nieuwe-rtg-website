/* REGELS KNIPPEN UIT EEN SOCKET, een voor een en op volgorde.

   De mailpoorten deden dit allebei zelf met een async data-handler. Wachtte een regel op de
   opslag, dan kwam het volgende pakket er gewoon overheen: de regels werden door elkaar
   verwerkt en een bericht kon zo verminkt binnenkomen. Hier loopt er een verwerker tegelijk,
   en zolang die bezig is staat de socket stil -- dan stapelt er ook niets op.

   De grens telt alleen een regel ZONDER einde. Een groot pakket met duizenden gewone regels
   is normaal; een regel waar geen eind aan komt is geheugen dat iemand je opstuurt. */
'use strict';
const STOP = Symbol('stop');

module.exports = function regelknip({ sok, regel, teLang, max = 65536 }) {
  let buf = '', bezig = false, dicht = false;
  return async function opData(stuk) {
    if (dicht) return;
    buf += stuk;
    if (bezig) return;
    bezig = true;
    sok.pause();
    let i;
    while (!dicht && (i = buf.indexOf('\n')) >= 0) {
      if (i > max) break;
      const r = buf.slice(0, i).replace(/\r$/, '');
      buf = buf.slice(i + 1);
      if (await regel(r) === STOP) { dicht = true; buf = ''; }
    }
    if (!dicht && buf.length > max) { dicht = true; buf = ''; teLang(); }
    bezig = false;
    sok.resume();
  };
};
module.exports.STOP = STOP;
