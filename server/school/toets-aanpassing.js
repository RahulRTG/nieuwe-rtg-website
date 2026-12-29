/* School (deelmodule): de aanpassing bij een toets voor EEN leerling. Hoort bij
   ./toets.js; de regels staan in kern/toetsvoorwaarden.js. */
const vw = require('../kern/toetsvoorwaarden');

module.exports = (sctx, { toetsenVan }) => {
  const { router, save, nu, klasVan } = sctx;

  /* De aanpassing voor een leerling: extra tijd of een extra poging. Loopt hij
     al, dan schuift zijn einde mee. Een reden vragen we niet (zie
     kern/toetsvoorwaarden.js). */
  router.post('/school/toets/aanpassing', (req, res) => {
    const k = klasVan(req, res); if (!k) return;
    const t = toetsenVan(k).find(x => x.id === String(req.body.toetsId || ''));
    if (!t || t.soort === 'mo') return res.status(404).json({ error: 'Toets niet gevonden.' });
    const l = (k.leerlingen || []).find(x => x.sleutel === String(req.body.leerling || ''));
    if (!l) return res.status(404).json({ error: 'Deze leerling zit niet in jouw klas.' });
    if (!t.aanpassingen) t.aanpassingen = {};
    t.aanpassingen[l.sleutel] = vw.leesAanpassing(req.body);
    const w = t.werk[l.sleutel], v = vw.voorLeerling(t, l.sleutel);
    if (w && !vw.isKlaar(w, nu())) w.eindigt = vw.eindeVan(v.minuten, w.at);
    save();
    res.json({ ok: true, geldt: v });
  });
};
