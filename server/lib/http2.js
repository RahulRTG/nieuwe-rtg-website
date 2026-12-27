/* Eigen HTTP/2-listener op node:http2 (kern, geen dependency), als opt-in naast
   node:http en onze HTTP/1.1-motor. HTTP/2 multiplext veel kleine verzoeken over
   een verbinding (geen head-of-line-blocking op protocolniveau) en comprimeert
   headers (HPACK); dat scheelt op app-boot met veel losse calls en assets.

   Twee modi, allebei via de compat-laag (dezelfde (req,res)-vorm die ons web-
   framework verwacht, zodat de app ongewijzigd blijft):
   - MET TLS (RTG_TLS_CERT + RTG_TLS_KEY): de deur van ./tls.js, die HTTP/2 en
     HTTP/1.1 al op dezelfde poort aanbiedt. Hier stond een tweede deur zonder
     TLS-beleid; die nam een TLS 1.2-client met CBC en SHA-1 gewoon aan.
   - ZONDER cert: cleartext HTTP/2 (h2c) voor lokaal/test, waar geen certificaat
     voorhanden is.

   Opt-in met RTG_EIGEN_HTTP2=1 (web.listen kiest hem). Node's node:http blijft
   de veilige standaard. */
'use strict';
const http2 = require('http2');
const fs = require('fs');

function maakServer(app) {
  const certPad = process.env.RTG_TLS_CERT;
  const keyPad = process.env.RTG_TLS_KEY;
  // Hier gelezen en niet in ./tls.js: een pad dat niet klopt hoort te breken en
  // niet stil een zelfondertekend certificaat op te leveren.
  if (certPad && keyPad) return require('./tls').maakServer(app, { cert: fs.readFileSync(certPad), key: fs.readFileSync(keyPad) });
  // Lokaal/test: cleartext HTTP/2 (h2c), geen certificaat nodig.
  return http2.createServer(app);
}

module.exports = { maakServer };
