'use strict';
const V = require('./praktijk-vorm'), B = require('./contract-beheer-kern');
module.exports = sctx => {
  const actueel = fn => require('./contract-persoon').metActueleBron(sctx, fn, 'werkruimtes');
  const { app, kern, werkPoort, save, log, nu, dag, schoon, rid } = sctx;
  const stuur = (res, r) => res.status(r.status || 200).json(r);
  function poort(req, res, schrijf) {
    res.set('Cache-Control', 'private, no-store');
    const g = werkPoort(req, res, 'recht'); if (!g) return null;
    if (schrijf && (g.directie || !g.l.id || g.alleenLezen || g.l.extern)) {
      stuur(res, { ...V.fout('Contractbeheer vraagt een persoonlijk lid met schrijfrechten.', 403), recht: 'recht' }); return null;
    }
    const c = V.pak(g.w.contracten, req.body?.contractId);
    if (!c) { stuur(res, V.fout('Dit contract staat niet in uw werkruimte.', 404)); return null; }
    return { g, c };
  }
  app.post('/api/bedrijf/contract/beheer/beeld', actueel((req, res) => {
    const p = poort(req, res); if (p) stuur(res, B.beeld(p.g, p.c, dag()));
  }));
  app.post('/api/bedrijf/contract/beheer/zet', actueel(async (req, res) => {
    let r;
    await kern.bijeen(() => {
      const p = poort(req, res, true); if (!p) return;
      const { g, c } = p, b = (Object.hasOwn(req, 'body') && req.body) || {};
      if (b.licentieProduct !== undefined && !g.rechten.includes('it')) {
        r = { ...V.fout('Een licentiekoppeling wijzigen vraagt IT-rechten.', 403), recht: 'it' }; return;
      }
      r = sctx.praktijk.wijzig(g, 'contract-beheer', b, () => {
        const v = B.voorstel(g, c, b, dag(), nu(), schoon); if (v.error) return v;
        c.beheer = v; (c.beheerHistorie || (c.beheerHistorie = [])).push({ id: rid(8), ...v });
        log(g.w, g.l, 'contract-beheer', c.id, v.besluit); save();
        return { ok: true, contractId: c.id, beheer: v };
      });
    }, { duurzaam: true });
    if (r) stuur(res, r);
  }));
};
