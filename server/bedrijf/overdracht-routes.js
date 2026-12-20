'use strict';
module.exports = sctx => {
  const { app, kern, werkPoort, praktijk, dag } = sctx;
  const beeld = require('./overdracht-beeld'), mutatie = require('./overdracht-mutatie')(sctx);
  function poort(req, res, schrijf) {
    res.set('Cache-Control', 'private, no-store');
    const g = werkPoort(req, res, 'project'); if (!g) return null;
    if (g.directie || !g.l.id || g.l.extern || (schrijf && g.alleenLezen)) {
      res.status(403).json({ error: 'Gebruik een persoonlijk intern projectaccount.', recht: 'project' }); return null;
    }
    return g;
  }
  app.post('/api/bedrijf/overdracht/beeld', (req, res) => {
    const g = poort(req, res); if (!g) return;
    const r = beeld(g, req.body || {}, dag()); res.status(r.status || 200).json(r);
  });
  app.post('/api/bedrijf/overdracht/wijzig', async (req, res) => {
    if (!poort(req, res, true)) return;
    let r;
    await kern.bijeen(() => {
      const g = poort(req, res, true); if (!g) return;
      // Ook vóór het teruggeven van een bon: een andere persoon of ingetrokken
      // rol mag geen eerder toegestane ontvangst via de cache teruglezen.
      const b = (Object.hasOwn(req, 'body') && req.body) || {};
      r = mutatie.bevoegd(g, b);
      if (!r) r = praktijk.wijzig(g, 'overdracht', b, () => mutatie.wijzig(g, b));
    }, { duurzaam: true });
    if (r) res.status(r.status || 200).json(r);
  });
};
