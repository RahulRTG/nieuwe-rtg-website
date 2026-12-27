/* webauthn, deel "cose-eisen": welke passkeysleutels wij aannemen. Het ontleden
   van de sleutel zelf staat in ./cbor.js.

   WAT WIJ AANBIEDEN IS WAT WIJ AANNEMEN. Deze ene lijst (kty -> alg) gaat als
   pubKeyCredParams naar de browser (./index.js) en wordt hier teruggevraagd: een
   sleutel met een ander alg dan bij zijn type hoort, kan geen antwoord op onze
   vraag zijn. */
'use strict';
const { rsaBezwaar } = require('../lib/rsasterkte');

const ALG_BIJ_KTY = { 1: -8, 2: -7, 3: -257 };
function eisAlg(kty, alg) {
  if (alg !== ALG_BIJ_KTY[kty]) throw new Error('COSE: alg ' + alg + ' hoort niet bij sleuteltype ' + kty);
}
function eisRsaSterkte(key) {
  const bezwaar = rsaBezwaar(key);
  if (bezwaar) {
    const e = new Error('deze passkey draagt ' + bezwaar);
    // stond hij er al, dan zeggen de ceremonies dit in plaats van "klopt niet"
    e.vervang = 'Deze passkey draagt ' + bezwaar + '. Voeg een nieuwe passkey toe en haal deze weg.';
    throw e;
  }
}

module.exports = { ALG_BIJ_KTY, eisAlg, eisRsaSterkte };
