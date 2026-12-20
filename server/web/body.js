/* web, deel "body": de body-parsers (web.json / web.raw) met limiet en type-
   match, plus de byte-limiet-helper. De JSON zelf gaat door onze eigen motor
   (../lib/rtgjson): strikte spec-parser met diepte-grens en __proto__-schild. */
'use strict';
const rtgjson = require('../lib/rtgjson');
const { AsyncResource } = require('async_hooks');

function limietBytes(v) {
  if (v == null) return Infinity;
  if (typeof v === 'number') return v;
  const m = String(v).trim().match(/^([\d.]+)\s*(b|kb|mb|gb)?$/i);
  if (!m) return Infinity;
  const eenheid = { b: 1, kb: 1024, mb: 1024 * 1024, gb: 1024 * 1024 * 1024 }[(m[2] || 'b').toLowerCase()];
  return parseFloat(m[1]) * eenheid;
}

function heeftBody(req) {
  if (req.headers['transfer-encoding'] != null) return true;
  if (req.headers['content-length'] != null && req.headers['content-length'] !== '0') return true;
  // HTTP/2 draagt de body in DATA-frames, zonder content-length of transfer-
  // encoding op de header. Ga daar bij een methode die een body mag hebben uit
  // van een mogelijke body; leesBody levert netjes leeg op als er niets komt.
  const major = req.httpVersionMajor || (req.httpVersion ? parseInt(req.httpVersion, 10) : 1);
  if (major >= 2) { const m = String(req.method || '').toUpperCase(); return m !== 'GET' && m !== 'HEAD'; }
  return false;
}
function typeMatcht(req, type) {
  if (typeof type === 'function') return !!type(req);
  const ct = String(req.headers['content-type'] || '');
  if (type === '*/*' || type == null) return true;
  if (type === 'application/json' || type === 'json') return /[/+]json(\s*;|\s*$)/i.test(ct) || ct === '' && false;
  return ct.toLowerCase().startsWith(String(type).toLowerCase());
}
/* DE TERUGROEP HOUDT ZIJN CONTEXT VAST, en dat is geen detail.

   Een luisteraar op een EventEmitter draait in de context van wie EMIT, niet van
   wie hem heeft aangehangen -- `emit` roept hem gewoon synchroon aan. De 'end'
   van een verzoeklichaam komt uit de HTTP-parser, en die staat buiten alles wat
   een middleware ervoor heeft opgezet. Alles NA de body-lezer draaide daardoor
   buiten elke async-context die de keten had geopend.

   Dat is gemeten en niet bedacht: server/effectmeter.js meldde `geen` op een
   verzoek dat een compleet account aanmaakte, omdat de route in een andere
   context liep dan de meter. Hetzelfde gold voor elke andere context die vóór
   express.json() wordt geopend.

   AsyncResource.bind knoopt de terugroep vast aan de context van HIER, waar hij
   wordt gemaakt. Kosten: één binding per verzoek met een lichaam. */
function leesBody(req, limiet, cb0) {
  const cb = AsyncResource.bind(cb0);
  /* Een Zaakdoos probeert een verzoek eerst bytegelijk naar de cloud te sturen.
     Als de lijn precies op dat moment wegvalt, is de inkomende Node-stream al
     gelezen. De proxy bewaart die bytes daarom op het verzoek. Lees ze hier
     opnieuw door DEZELFDE parser en pas ook hier de routespecifieke limiet toe;
     zo blijft een lokale terugval veilig, zonder een tweede bron voor JSON- of
     webhookontleding te maken. Alleen een eigen veld van het verzoek telt:
     bytes die als gewoon veld ERBIJ hangen aan Object.prototype vervangen
     het lichaam niet, dan wordt de stream gelezen. Onderschept een setter
     die daar ERBIJ hangt de toewijzing van de proxy en slikt hij haar, dan
     is er geen eigen veld en wacht het verzoek op een stream die al op is:
     het blokkeert, en leest geen ander lichaam. Zet die setter zelf een
     eigen veld op het verzoek, dan valt dat buiten deze belofte; zie de kop
     van server/bewaarjournaal.js. */
  const buf = Object.hasOwn(req, '_rtgProxyBody') ? req._rtgProxyBody : undefined;
  if (Buffer.isBuffer(buf)) {
    delete req._rtgProxyBody;
    if (buf.length > limiet) {
      const e = new Error('request entity too large');
      e.status = 413; e.type = 'entity.too.large';
      return cb(e);
    }
    return cb(null, buf);
  }
  const brokken = []; let n = 0, klaar = false;
  req.on('data', (c) => {
    if (klaar) return;
    n += c.length;
    if (n > limiet) { klaar = true; const e = new Error('request entity too large'); e.status = 413; e.type = 'entity.too.large'; return cb(e); }
    brokken.push(c);
  });
  req.on('end', () => { if (klaar) return; klaar = true; cb(null, Buffer.concat(brokken)); });
  req.on('error', (e) => { if (klaar) return; klaar = true; cb(e); });
}
/* `_body` (al gelezen) telt alleen als eigen veld van het verzoek: een _body
   die ERBIJ hangt aan Object.prototype, als gewoon veld of als accessor die
   true geeft en de toewijzing slikt, slaat het lezen niet over. Na het
   lezen zet zet() `_body` en het lichaam (`body`) als eigen veld van het
   verzoek, zonder toewijzing en dus langs een accessor die daar ERBIJ hangt
   heen: een getter zonder setter laat het zetten niet gooien, een setter
   wordt niet aangeroepen, en een tweede lezer (de foundation heeft er een)
   wacht niet op een stream die al op is. De descriptor van zet() heeft geen
   prototype: een gewoon veld `get` of `set` dat ERBIJ hangt aan
   Object.prototype (getoetst met get = 1 en met set als functie) laat het
   zetten niet gooien. Andere lezingen en toewijzingen op het verzoek of
   het lichaam, zoals in server/lib/rtgjson.js en de Zaakdoos-proxy, gaan wel
   langs zo'n accessor; zie de kop van server/bewaarjournaal.js. */
const gelezen = req => Object.hasOwn(req, '_body') && !!req._body;
const zet = (req, k, v) => Object.defineProperty(req, k, { __proto__: null, value: v, writable: true, enumerable: true, configurable: true });
function json(opts) {
  opts = opts || {};
  const limiet = limietBytes(opts.limit != null ? opts.limit : '100kb');
  const type = opts.type || 'application/json';
  return function (req, res, next) {
    if (gelezen(req) || !heeftBody(req) || !typeMatcht(req, type)) return next();
    leesBody(req, limiet, (err, buf) => {
      if (err) return next(err);
      zet(req, '_body', true);
      const s = buf.toString('utf8').trim();
      if (!s) { zet(req, 'body', {}); return next(); }
      try { zet(req, 'body', rtgjson.parse(s)); } catch (e) { e.status = 400; e.type = 'entity.parse.failed'; return next(e); }
      /* HET LICHAAM `null` IS GEEN LICHAAM.

         JSON.parse('null') geeft null, en dan laat `req.body.iets` elke route
         omvallen met een 500 -- op afroep, door een client die letterlijk vier
         letters stuurt. De gauntlet van De Beproeving doet dat, en zo viel
         /api/supplier/backoffice om ("Cannot read properties of null (reading
         'lang')").

         Een leeg lichaam wordt hierboven al {} ; `null` draagt precies evenveel
         informatie, dus het is dezelfde beslissing en niet een nieuwe. Alleen
         null wordt rechtgezet: een array of een getal blijft staan, want er zijn
         routes die die vorm met opzet aannemen. */
      if (req.body === null) zet(req, 'body', {});
      next();
    });
  };
}
function raw(opts) {
  opts = opts || {};
  const limiet = limietBytes(opts.limit != null ? opts.limit : '100kb');
  const type = opts.type || 'application/octet-stream';
  return function (req, res, next) {
    if (gelezen(req) || !typeMatcht(req, type)) return next();
    leesBody(req, limiet, (err, buf) => { if (err) return next(err); zet(req, '_body', true); zet(req, 'body', buf); next(); });
  };
}


module.exports = { json, raw, limietBytes, leesBody, heeftBody, typeMatcht };
