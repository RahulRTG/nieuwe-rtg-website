'use strict';
module.exports = sctx => {
  const { app, kern, werkPoort, praktijk, dag } = sctx;
  const beeld = require('./overdracht-beeld'), mutatie = require('./overdracht-mutatie')(sctx);
  // Keep the original account and the existing authority resolver across a
  // storage wait. This is a recheck, never an identity supplied in the body.
  function binding(req) {
    const session = req.session, account = session?.account, key = session?.key, authority = req.lidAuthority, pad = req.path;
    const nodig = process.env.NODE_ENV === 'production' || !!account;
    return { key: nodig ? key : null, geldig() {
      if (req.path !== pad || req.session !== session || req.lidAuthority !== authority || session?.account !== account || session?.key !== key) return false;
      if (!nodig) return true;
      try { return !!account && Number.isSafeInteger(account.id) && account.id > 0 && key === 'user-' + account.id &&
        typeof authority === 'function' && authority(pad) === true; } catch (_) { return false; }
    } };
  }
  function poort(req, res, schrijf, gebonden) {
    res.set('Cache-Control', 'private, no-store');
    if (!gebonden.geldig()) {
      res.status(403).json({ error: 'Uw actuele RTG-accountbevoegdheid kon niet worden bevestigd.', code: 'HANDOFF_AUTHORITY_REQUIRED' }); return null;
    }
    const g = werkPoort(req, res, 'project'); if (!g) return null;
    if (g.directie || !g.l.id || g.l.extern || (schrijf && g.alleenLezen) || (gebonden.key && g.l.rtgKey !== gebonden.key)) {
      res.status(403).json({ error: 'Gebruik een persoonlijk intern projectaccount.', recht: 'project' }); return null;
    }
    return g;
  }
  app.post('/api/bedrijf/overdracht/beeld', (req, res) => {
    const g = poort(req, res, false, binding(req)); if (!g) return;
    const r = beeld(g, req.body || {}, dag()); res.status(r.status || 200).json(r);
  });
  app.post('/api/bedrijf/overdracht/wijzig', async (req, res) => {
    const gebonden = binding(req);
    if (!poort(req, res, true, gebonden)) return;
    let r;
    await kern.bijeen(() => {
      const g = poort(req, res, true, gebonden); if (!g) return;
      // Ook vóór het teruggeven van een bon: een andere persoon of ingetrokken
      // rol mag geen eerder toegestane ontvangst via de cache teruglezen.
      const b = (Object.hasOwn(req, 'body') && req.body) || {};
      r = mutatie.bevoegd(g, b);
      if (!r) r = praktijk.wijzig(g, 'overdracht', b, () => mutatie.wijzig(g, b));
    }, { duurzaam: true });
    if (r) res.status(r.status || 200).json(r);
  });
};
