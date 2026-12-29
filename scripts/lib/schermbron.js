/* DE BRON VAN EEN SCHERM: de pagina plus de scripts die bij haar zelf horen
   (/apps/<scherm>-*.js). Een knop raakt dan niet zoek doordat zijn code uit de
   pagina naar een eigen bestand verhuist. Gedeelde scripts tellen niet mee: die
   knoppen zijn niet van dit scherm. Gebruikt door de lezer (./schermwoorden.js)
   en de keurder (./handelingcontract.js), zodat die twee hetzelfde zien. */
'use strict';
const fs = require('fs');
const path = require('path');

const GRENS = '<!-- EIGEN SCRIPTS VAN DIT SCHERM -->';
module.exports = function schermbron(wortel, bestand) {
  const kaal = fs.readFileSync(bestand, 'utf8'), stam = path.basename(bestand, '.html') + '-';
  const los = [...kaal.matchAll(/<script src="(\/apps\/[\w/-]+\.js)"/g)]
    .map((m) => path.join(wortel, 'public', m[1]))
    .filter((p) => path.basename(p).startsWith(stam) && fs.existsSync(p))
    .map((p) => '\n<script>' + fs.readFileSync(p, 'utf8') + '</script>').join('');
  return los ? kaal + '\n' + GRENS + los : kaal;
};
module.exports.GRENS = GRENS;
