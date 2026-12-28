/* School (deelmodule): een bijlage openen. Hoort bij ./opdracht-bijlage.js.

   Elke keer tonen loopt langs dezelfde poort als het werk zelf, en de browser
   mag het antwoord niet bewaren. */
'use strict';
const R = require('./bijlage-regels');

module.exports = (sctx, { opdrachtVan, opslag, dicht }) => {
  const { router, eigenVeld, klasVan, klasLeerling } = sctx;

  async function stuur(res, b) {
    if (!R.leeft(b)) return res.status(404).json({ error: 'Deze bijlage is er niet meer.' });
    const s = opslag();
    if (!s) return dicht(res);
    try {
      const buf = await s.media.leesBuf(b.ref);
      if (!buf) return res.status(404).json({ error: 'Deze bijlage is er niet meer.' });
      res.set('Cache-Control', 'private, no-store');
      return res.json({ ok: true, soort: b.soort, dataUrl: 'data:' + b.mime + ';base64,' + buf.toString('base64') });
    } catch (e) { return res.status(503).json({ error: 'Deze bijlage laadt nu niet. Probeer het zo nog eens.' }); }
  }

  // de leerling (en de ouder die meekijkt): eigen werk en dat van de eigen groep
  router.post('/school/opdracht/bijlage/toon', async (req, res) => {
    const v = klasLeerling(req, res, false); if (!v) return;
    const x = opdrachtVan(v.k, req, res); if (!x) return;
    const b = eigenVeld(x.o.bijlagen || {}, String(req.body.bijlageId || ''));
    const w = b && R.werkMet(x.o, b.id);
    if (!b || !(b.door === v.l.sleutel || (w && w.leden.includes(v.l.sleutel)))) return res.status(404).json({ error: 'Bijlage niet gevonden.' });
    return stuur(res, b);
  });

  // de leraar: alleen wat is ingeleverd, niet wat een leerling nog klaarzet
  router.post('/school/opdracht/bijlage/lees', async (req, res) => {
    const k = klasVan(req, res); if (!k) return;
    const x = opdrachtVan(k, req, res); if (!x) return;
    const b = eigenVeld(x.o.bijlagen || {}, String(req.body.bijlageId || ''));
    if (!b || !R.werkMet(x.o, b.id)) return res.status(404).json({ error: 'Bijlage niet gevonden.' });
    return stuur(res, b);
  });
};
