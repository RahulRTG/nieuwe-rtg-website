'use strict';
const V = require('./praktijk-vorm');
module.exports = (sctx, toon) => {
  const { app, kern, werkPoort, save, nu, schoon, log } = sctx;
  const baken = require('./uitgave-bewaking')(sctx);
  const stuur = (res, r) => res.status(r.status || 200).json(r);
  function poort(req, res, schrijf) {
    res.set('Cache-Control', 'private, no-store');
    const g = werkPoort(req, res, 'geld'); if (!g) return null;
    if (schrijf && (g.directie || !g.l.id || g.alleenLezen || g.l.extern)) {
      stuur(res, { ...V.fout('Deze handeling vraagt een persoonlijk lid met actuele schrijfrechten.', 403), recht: 'geld' }); return null;
    }
    const u = V.pak(g.w.uitgaven, req.body?.id);
    if (!u) { stuur(res, V.fout('Deze uitgave staat niet in uw werkruimte.', 404)); return null; }
    return { g, u };
  }
  function beeld(g, u) {
    return { ok: true, uitgave: toon(g.w, u), versie: baken.versie(g.w, u),
      goedkeuringen: (u.goedkeuringen || []).map(k => ({ id: k.id, naam: k.naam, recht: k.recht, at: k.at,
        onbruikbaar: baken.onbruikbaar(g.w, u, k), ingetrokken: k.vervallen || null,
        magIntrekken: !u.betaald && !u.betaalGestart && !k.vervallen && !g.directie && !g.alleenLezen && !g.l.extern &&
          (k.lidId === g.l.id || ['werkruimte', 'geld.goedkeuren'].every(r => g.rechten.includes(r))) })) };
  }
  app.post('/api/bedrijf/uitgave/beoordeling', (req, res) => {
    const p = poort(req, res); if (p) stuur(res, beeld(p.g, p.u));
  });
  app.post('/api/bedrijf/uitgave/goedkeuring/intrekken', async (req, res) => {
    let r;
    await kern.bijeen(() => {
      const p = poort(req, res, true); if (!p) return;
      const { g, u } = p, b = (Object.hasOwn(req, 'body') && req.body) || {}, k = (u.goedkeuringen || []).find(k => k.id === b.goedkeuringId);
      if (!k) { r = V.fout('Deze goedkeuring hoort niet bij deze uitgave.', 404); return; }
      if (k.lidId !== g.l.id && !['werkruimte', 'geld.goedkeuren'].every(r => g.rechten.includes(r))) {
        r = { ...V.fout('U kunt alleen uw eigen goedkeuring intrekken. Een financieel beheerder kan herbeoordeling vragen.', 403), recht: 'geld.goedkeuren' }; return;
      }
      r = sctx.praktijk.wijzig(g, 'uitgave-goedkeuring-intrekken', b, () => {
        if (u.betaald || u.betaalGestart) return V.fout('Er is al een betaling gestart of genoteerd. Intrekken kan die betaling niet terugdraaien.', 409);
        if (b.versie !== baken.versie(g.w, u)) return V.fout('De uitgave of haar goedkeuringen zijn gewijzigd. Vernieuw eerst.', 409);
        if (k.vervallen) return V.fout('Deze goedkeuring is al ingetrokken.', 409);
        if (!Object.hasOwn(b, 'akkoord') || b.akkoord !== true || typeof b.reden !== 'string' || !b.reden.trim() || b.reden.length > 500)
          return V.fout('Bevestig de intrekking en geef een reden van maximaal 500 tekens.');
        k.vervallen = { reden: schoon(b.reden, 500), at: nu(), door: g.l.id, naam: g.l.naam };
        log(g.w, g.l, 'uitgave-goedkeuring-ingetrokken', u.id, k.vervallen.reden); save();
        return beeld(g, u);
      });
    }, { duurzaam: true });
    if (r) stuur(res, r);
  });
};
