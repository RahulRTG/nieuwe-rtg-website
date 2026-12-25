/* N38: de zaakdoos-journaalhaak hoort NA jsonGzip() en dubbeltik te staan.
   In lijfpoort.js verving jsonGzip() later res.json en stuurde antwoorden
   vanaf 1024 bytes via res.send, waardoor de haak die antwoorden miste.
   Gemount vanuit poortwachters.js zodat elke browser-schrijfactie meegaat. */
'use strict';

module.exports = function maakDoosJournaal({ app, zaakdoos }) {
  if (!zaakdoos || !zaakdoos.actief) return;
  app.use((req, res, next) => {
    if (zaakdoos.modusVan() !== 'lokaal' || req.method !== 'POST') return next();
    if (!zaakdoos.journaalPadOk(req.path)) return next();
    const echteJson = res.json.bind(res);
    res.json = (d) => {
      if (res.statusCode < 300) zaakdoos.schrijfJournaal(req.path, req.body, d);
      return echteJson(d);
    };
    next();
  });
};
