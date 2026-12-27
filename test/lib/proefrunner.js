'use strict';
/* De externe meetrunner zoals een ANDERE partij hem bouwt: uitsluitend uit wat
   deploy/EVIDENCE-RUNNER.md zegt, dus zonder onze eigen handtekeningmodule. Zakt een
   toets hierop, dan klopt het contract niet en kan de tegenpartij niet meedoen.

   Met `ml` tekent hij met twee sleutels, zonder met alleen Ed25519. De sleutels
   bestaan alleen in het geheugen van de toets. */
const crypto = require('node:crypto');
const { canon } = require('../../server/kern/bewijsvlak/canon');

const spki = sleutel => sleutel.export({ type:'spki', format:'der' });
const sha256 = bytes => crypto.createHash('sha256').update(bytes).digest();

function getekendeBytes(meting, { ed, ml }) {
  const inhoud = Buffer.from(canon(meting), 'utf8');
  if (!ml) return Buffer.concat([Buffer.from('RTG:EXTERNAL-MEASUREMENT:v2\0'), inhoud]);
  return Buffer.concat([Buffer.from('RTG:EXTERNAL-MEASUREMENT:v3\0ed25519+ml-dsa-87\0'),
    sha256(spki(ed.publicKey)), sha256(spki(ml.publicKey)), inhoud]);
}
/* `ed` en `ml` zijn sleutelparen (KeyObjects). Geeft de waarde voor `signature`. */
function tekenMeting(meting, sleutels) {
  const { signature, ...zonder } = meting, bytes = getekendeBytes(zonder, sleutels);
  const b64 = paar => crypto.sign(null, bytes, paar.privateKey).toString('base64');
  return sleutels.ml ? ['v2', b64(sleutels.ed), b64(sleutels.ml)].join('.') : b64(sleutels.ed);
}
module.exports = { tekenMeting };
