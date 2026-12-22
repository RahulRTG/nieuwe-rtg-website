'use strict';
/* MAAKT VAN DEZE NODE EEN OUDERE. Een Node 22 met OpenSSL 3.0 valt binnen onze
   ondergrens en kent ML-DSA helemaal niet. Zo'n Node staat niet op elke machine
   klaar. Dit laadt server/lib/hybride-handtekening.js met een algoritmenummer dat
   geen enkele OpenSSL heeft; de weigering komt daarna van OpenSSL zelf, net als
   daar. Alleen dat ene nummer verandert, de rest is de echte code.

   Laad dit bestand als EERSTE, in een eigen toetsbestand: wat hierna geladen
   wordt, draait op de "oude" Node. */
const fs = require('node:fs');
const Module = require('node:module');
const path = require('node:path');
const { wikkel } = require('./hybride-sleutels');

const DOEL = path.join(__dirname, '..', '..', 'server', 'lib', 'hybride-handtekening.js');
const ECHT = '30820a32300b060960864801650304031303820a2100', ONBEKEND = ECHT.replace('0403130382', '0403630382');
const gewoon = Module._extensions['.js'];
if (require.cache[DOEL]) throw new Error('De handtekeningmodule was al geladen; laad test/lib/oude-node.js eerst.');
Module._extensions['.js'] = (module, bestand) => {
  if (bestand !== DOEL) return gewoon(module, bestand);
  const bron = fs.readFileSync(bestand, 'utf8');
  if (bron.split(ECHT).length !== 2 || ECHT === ONBEKEND) throw new Error('Het algoritmenummer staat niet meer op zijn plek.');
  module._compile(bron.replace(ECHT, ONBEKEND), bestand);
};

/* Een echt ML-DSA-anker zoals de oude Node het ziet: dezelfde sleutel onder een
   nummer dat hij niet kent. */
function onbekend(pem) {
  const der = Buffer.from(pem.split('\n').filter(r => r && !r.startsWith('-')).join(''), 'base64');
  der[16] = 0x63;
  return wikkel(der);
}
module.exports = { onbekend };
