/* School (deelmodule): een praktijkcasus spelen, de kant van de leerling. De
   regels staan in kern/lescasus.js. Alleen DAT de casus af is, wordt bewaard;
   de weg erheen niet. */
'use strict';
const { toegang } = require('../kern/lesroute');
const { speel } = require('../kern/lescasus');

module.exports = (sctx, { zoek, vandaag }) => {
  const { router, save, nu, klasLeerling } = sctx;

  router.post('/school/module/casus', (req, res) => {
    const v = klasLeerling(req, res, true); if (!v) return;
    const { k, l } = v, m = zoek(k, req.body.moduleId);
    const s = m && m.zichtbaar && m.stukken.find(x => x.id === String(req.body.stukId || '') && x.soort === 'casus');
    if (!s) return res.status(404).json({ error: 'Deze casus staat niet in je les.' });
    if (!toegang(k, m, l.sleutel, vandaag(), nu()).open) return res.status(403).json({ error: 'Deze les is nog niet open.' });
    const r = speel(s.casus, req.body.keuzes);
    if (r.error) return res.status(400).json({ error: r.error });
    if (r.klaar) {
      if (!m.gedaan) m.gedaan = {};
      const mijn = Object.hasOwn(m.gedaan, l.sleutel) ? m.gedaan[l.sleutel] : [];
      if (!mijn.includes(s.id)) { m.gedaan[l.sleutel] = mijn.concat(s.id); save(); }
    }
    res.json(Object.assign({ ok: true }, r));
  });
};
