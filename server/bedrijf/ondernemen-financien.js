'use strict';
// Zakelijke lezers blijven van Onderneming. WorkOS geeft alleen de actuele
// eigenaar en gekozen werkruimte door; een leverancierscode uit invoer telt niet.
module.exports = sctx => {
  const { app, kern, werkPoort, praktijk, db } = sctx;
  const factuur = require('./ondernemen-factuur')(sctx);
  function poort(req, res, schrijf = false) {
    res.set('Cache-Control', 'private, no-store');
    const g = werkPoort(req, res, 'geld'); if (!g) return null;
    if (g.directie || g.l.extern || (schrijf && (g.alleenLezen || !g.rechten.includes('geld.goedkeuren')))) {
      res.status(403).json({ error: 'Gebruik een persoonlijk bevoegd financieel account.', recht: 'geld' }); return null;
    }
    const v = factuur.verkoper(g);
    if (v.error) { res.status(v.status).json(v); return null; }
    return { ...g, verkoper: v, o: kern.ondernemingVind(v.ondernemingId) };
  }
  app.post('/api/bedrijf/ondernemen/financien', (req, res) => {
    const g = poort(req, res); if (!g) return;
    const t = Date.now();
    res.json({ ok: true, verkoper: g.verkoper, gemetenOp: new Date(t).toISOString(), valuta: 'EUR',
      debiteuren: kern.ondernemingDebiteuren(g.o, t), crediteuren: kern.ondernemingCrediteuren(g.o, t),
      kas: kern.ondernemingKas13Weken(g.o, t),
      let: 'Dit financiële beeld volgt de gehele gekoppelde zaak; het is ruimer dan alleen de WorkOS-opdrachten.' });
  });
  app.post('/api/bedrijf/ondernemen/kassaldo', async (req, res) => {
    for (const bron of ['concern', 'ondernemingen', 'suppliers']) await db.verversVerzoekCollectie(bron, { bewaarLezing: true });
    let r;
    await kern.bijeen(() => {
      const g = poort(req, res, true); if (!g) return;
      const b = (Object.hasOwn(req, 'body') && req.body) || {};
      if (!Number.isSafeInteger(b.bedragMinor) || Math.abs(b.bedragMinor) > 1000000000 || !Object.hasOwn(b, 'akkoord') || b.akkoord !== true) {
        r = { status: 400, error: 'Bevestig een geldig zelf opgegeven saldo in EUR.' }; return;
      }
      r = praktijk.wijzig(g, 'kassaldo', { ...b, ondernemingId: g.o.id, entiteitId: g.verkoper.entiteitId },
        () => kern.ondernemingKasSaldo(g.o, b.bedragMinor / 100));
    }, { duurzaam: true });
    if (r) res.status(r.status || 200).json(r);
  });
};
