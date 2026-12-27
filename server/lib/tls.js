/* Native TLS-terminatie IN de app, op Node's ingebouwde tls-stack -- net zoals
   onze eigen HTTP/1.1-motor op node:net bouwt en de HTTP/2-motor op node:http2.
   Geen externe reverse proxy meer nodig om HTTPS te spreken, en geen npm-
   dependency: de tls-module is kern-runtime (OpenSSL onder de motorkap doet het
   echte protocol -- wij rollen GEEN eigen crypto).

   Wat deze laag "beter" maakt dan een kale https.createServer:
   - HTTP/2 over TLS met ALPN, en HTTP/1.1 als terugval op DEZELFDE poort, zodat
     moderne browsers h2 spreken en oudere clients gewoon werken.
   - Een uitgesproken beleid voor sleuteluitwisseling, versievloer en suites uit
     ./tls-beleid.js: TLS 1.3, en hybride zodra de client het kan.
   - Auto self-signed voor local/dev (uit onze eigen x509-laag), gecachet in de
     datamap, zodat `RTG_TLS=1 npm start` meteen HTTPS geeft zonder gedoe.
   - Hot cert-herlaad zonder herstart (setSecureContext): de ACME-vernieuwing
     wisselt het certificaat live om, midden in het verkeer, met hetzelfde beleid
     en hetzelfde mTLS-anker als bij de start.
   - Haakje voor OCSP-stapling (de ACME-laag vult de response).

   Certificaatkeuze, in volgorde: expliciet meegegeven PEM -> RTG_TLS_CERT/KEY
   (bestandspaden) -> zelfondertekend uit de datamap. */
'use strict';
const http2 = require('http2');
const https = require('https');
const fs = require('fs');
const path = require('path');
const x509 = require('./x509');
const beleid = require('./tls-beleid');

function tlsMap(opties) {
  const basis = (opties && opties.dataDir) || process.env.RTG_DATA_DIR || path.join(__dirname, '..', 'data');
  return path.join(basis, 'tls');
}

/* Zelfondertekend certificaat voor local/dev: eenmalig maken en cachen in de
   datamap (0600, staat in .gitignore). Zolang het nog ruim geldig is hergebruiken
   we het, zodat een herstart niet elke keer een nieuw cert (en dus een nieuwe
   browserwaarschuwing) geeft. */
function zelfOndertekend(opties) {
  const dir = tlsMap(opties);
  try { fs.mkdirSync(dir, { recursive: true, mode: 0o700 }); } catch (e) {}
  const cPad = path.join(dir, 'self.crt'), kPad = path.join(dir, 'self.key');
  try {
    const cert = fs.readFileSync(cPad, 'utf8'), key = fs.readFileSync(kPad, 'utf8');
    if (x509.certInfo(cert).validTo > new Date(Date.now() + 86400000)) return { cert, key, bron: 'self-signed (cache)' };
  } catch (e) { /* nog niet aangemaakt of onleesbaar: opnieuw maken */ }
  const namen = (opties && opties.names) || ['localhost', '127.0.0.1'];
  const ss = x509.selfSigned({ names: namen });
  try { fs.writeFileSync(cPad, ss.certPem, { mode: 0o600 }); fs.writeFileSync(kPad, ss.keyPem, { mode: 0o600 }); } catch (e) {}
  return { cert: ss.certPem, key: ss.keyPem, bron: 'self-signed (nieuw)' };
}

function laadCertKey(opties) {
  opties = opties || {};
  if (opties.cert && opties.key) return { cert: opties.cert, key: opties.key, bron: 'opgegeven' };
  const cPad = opties.certPad || process.env.RTG_TLS_CERT;
  const kPad = opties.keyPad || process.env.RTG_TLS_KEY;
  if (cPad && kPad) {
    try { return { cert: fs.readFileSync(cPad), key: fs.readFileSync(kPad), bron: 'bestand' }; }
    catch (e) { /* pad klopt niet: val terug op self-signed zodat de app niet stilvalt */ }
  }
  return zelfOndertekend(opties);
}

/* ALLES WAT DE CONTEXT BEPAALT, UIT EEN FUNCTIE: certificaat, beleid en bij mTLS
   het anker en de intrekkingslijst. De start en de herlaad lezen haar allebei,
   want setSecureContext vervangt de HELE context: wat je niet noemt, is weg. Een
   herlaad met alleen certificaat en sleutel liet het anker van onze interne CA
   los. Daarna kwam geen eigen client er meer in, en telde elke publieke wortel
   als bewijs.

   mTLS (wederzijdse TLS): met opties.ca (het bundel van onze interne CA) vraagt de
   server het clientcertificaat op en toetst het tegen die CA -- zo authenticeren
   interne componenten (zaakdoos, noodserver, instances) elkaar. opties.crl is de
   lijst van wat die CA heeft ingetrokken. */
function deurOpties(ck, opties) {
  const uit = Object.assign({ cert: ck.cert, key: ck.key }, beleid.inkomend());
  if (opties.ca) Object.assign(uit, { ca: opties.ca, crl: opties.crl,
    requestCert: opties.requestCert !== false, rejectUnauthorized: opties.rejectUnauthorized !== false });
  return uit;
}

/* Maak de TLS-server. Standaard HTTP/2-secure met HTTP/1.1-terugval (ALPN);
   met RTG_TLS_HTTP2=0 puur HTTPS/1.1 (als een omgeving geen h2 wil). Geeft een
   server terug met dezelfde vorm die app.listen verwacht (server.listen(...)),
   plus .herlaadCert() en .zetOCSP() voor de ACME-laag. */
function maakServer(app, opties) {
  opties = opties || {};
  const ck = laadCertKey(opties);
  const alpn = ['h2', 'http/1.1'];
  const gebruikHttp2 = process.env.RTG_TLS_HTTP2 !== '0';
  const server = gebruikHttp2
    ? http2.createSecureServer(Object.assign({ allowHTTP1: true, ALPNProtocols: alpn }, deurOpties(ck, opties)), app)
    : https.createServer(Object.assign({ ALPNProtocols: alpn }, deurOpties(ck, opties)), app);

  /* Hot herlaad: wissel het certificaat live om (na een ACME-vernieuwing), zonder
     herstart en zonder een verbinding te verbreken. Mislukt het, dan houdt de deur
     de vorige context en staat de reden in het log en op server.herlaadFout. Een
     kale `false` was te stil: de vernieuwing meldde zich dan als geslaagd, terwijl
     het oude certificaat bleef staan tot het verliep. */
  server.herlaadCert = (certPem, keyPem) => {
    try { server.setSecureContext(deurOpties({ cert: certPem, key: keyPem }, opties)); server.herlaadFout = null; }
    catch (e) {
      server.herlaadFout = String((e && (e.code || e.message)) || e);
      console.error('[tls] het nieuwe certificaat is NIET geladen (' + server.herlaadFout + '); de deur houdt het vorige.');
    }
    return !server.herlaadFout;
  };

  // OCSP-stapling: staple een (door de ACME-laag opgehaalde) OCSP-response mee,
  // zodat de client de geldigheid ziet zonder zelf de CA te bevragen (sneller +
  // privacyvriendelijker). Zonder response: gewoon geen nietje, client valt terug.
  let ocsp = null;
  server.zetOCSP = (buf) => { ocsp = buf || null; };
  server.on('OCSPRequest', (cert, issuer, cb) => cb(null, ocsp));

  server.tlsBron = ck.bron;
  return server;
}

module.exports = { maakServer, laadCertKey, zelfOndertekend };
