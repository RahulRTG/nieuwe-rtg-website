/* HOE KORT MAG EEN RSA-SLEUTEL ZIJN?

   Dit staat op een plek, omdat drie deuren dezelfde vraag stellen over een
   sleutel die van BUITEN komt: de OIDC-provider (../sso/jwt.js), het
   SAML-certificaat (../sso/saml/handtekening.js) en de passkey
   (../webauthn/cbor.js). Een handtekening onder een te korte sleutel klopt
   rekenkundig gewoon, dus crypto.verify ziet dit niet. Maar een korte sleutel is
   te ontbinden, en dan tekent een vreemde namens de provider.

   2048 bits is de ondergrens die RFC 7518 par. 3.3 voor RS256 eist. Hij gaat over
   de rekenkracht van nu; tegen een kwantumcomputer helpt geen enkele RSA-lengte. */
'use strict';

const MIN_RSA_BITS = 2048;

/* Wat er mis is, als zinsdeel voor de melding, of null. Een sleutel die geen RSA
   is, valt hier niet onder. */
function rsaBezwaar(sleutel) {
  if (!/^rsa/.test(String(sleutel.asymmetricKeyType))) return null;
  const bits = (sleutel.asymmetricKeyDetails || {}).modulusLength;
  return bits >= MIN_RSA_BITS ? null
    : 'een RSA-sleutel van ' + bits + ' bits, en RTG neemt ze pas aan vanaf ' + MIN_RSA_BITS;
}

module.exports = { rsaBezwaar, MIN_RSA_BITS };
