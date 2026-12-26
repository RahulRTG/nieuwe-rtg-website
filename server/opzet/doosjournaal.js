/* N38: de zaakdoos-journaalhaak hoort NA jsonGzip() en VOOR dubbeltik te staan.
   In lijfpoort.js verving jsonGzip() later res.json en stuurde antwoorden
   vanaf 1024 bytes via res.send, waardoor de haak die antwoorden miste.
   lijfpoort.js bewaart de instantie per app in een WeakMap zodat server.js
   (al boven de 10 KB-grens) niet hoeft te groeien; poortwachters.js mount hem. */
'use strict';

const PER_APP = new WeakMap();

function bewaar(app, zaakdoos) {
  if (app && zaakdoos) PER_APP.set(app, zaakdoos);
}

function maakDoosJournaal({ app, zaakdoos }) {
  const doos = zaakdoos || (app ? PER_APP.get(app) : null);
  if (!doos || !doos.actief) return;
  app.use((req, res, next) => {
    if (doos.modusVan() !== 'lokaal' || req.method !== 'POST') return next();
    if (!doos.journaalPadOk(req.path)) return next();
    const echteJson = res.json.bind(res);
    res.json = (d) => {
      if (res.statusCode < 300) doos.schrijfJournaal(req.path, req.body, d);
      return echteJson(d);
    };
    next();
  });
}

maakDoosJournaal.bewaar = bewaar;
module.exports = maakDoosJournaal;
