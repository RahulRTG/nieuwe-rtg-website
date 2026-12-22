'use strict';
/* Bootst met --require een Node na waarvan de OpenSSL geen ML-KEM kent: elke
   groepslijst met een hybride naam laat createSecureContext werpen, met de
   foutcode die een echte onbekende groep geeft. Alleen voor kindprocessen van
   toetsen; zie test/tls-beleid.test.js. */
const tls = require('node:tls');
const echt = tls.createSecureContext;
tls.createSecureContext = function (opties) {
  if (/MLKEM/i.test(String(opties && opties.ecdhCurve)))
    throw Object.assign(new Error('Failed to set ECDH curve'), { code: 'ERR_CRYPTO_OPERATION_FAILED' });
  return echt.apply(this, arguments);
};
