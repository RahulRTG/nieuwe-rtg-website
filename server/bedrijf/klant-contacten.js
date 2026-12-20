'use strict';
const V = require('./praktijk-vorm');
module.exports = sctx => {
  const { app, kern, crypto, werkPoort, save, schoon } = sctx;
  const versie = k => crypto.createHash('sha256').update(JSON.stringify(k.contacten || [])).digest('hex');
  const beeld = k => ({ ok: true, klantId: k.id, naam: k.naam, versie: versie(k), contacten: k.contacten || [] });
  const stuur = (res, r) => res.status(r.status || 200).json(r);
  function poort(req, res, schrijf) {
    res.set('Cache-Control', 'private, no-store');
    const g = werkPoort(req, res, 'klant'); if (!g) return null;
    if (schrijf && (g.alleenLezen || g.l.extern)) {
      stuur(res, { ...V.fout('Uw huidige klantrechten staan deze wijziging niet toe.', 403), recht: 'klant' }); return null;
    }
    const klant = V.pak(g.w.klanten, req.body?.klantId);
    if (!klant) { stuur(res, V.fout('Deze klant staat niet in uw werkruimte.', 404)); return null; }
    return { g, klant };
  }
  app.post('/api/bedrijf/klant/contacten/beeld', (req, res) => {
    const p = poort(req, res); if (p) stuur(res, beeld(p.klant));
  });
  app.post('/api/bedrijf/klant/contacten/zet', async (req, res) => {
    let r;
    await kern.bijeen(() => {
      const p = poort(req, res, true); if (!p) return;
      const b = (Object.hasOwn(req, 'body') && req.body) || {};
      r = sctx.praktijk.wijzig(p.g, 'klant-contacten', b, () => {
        if (b.versie !== versie(p.klant)) return V.fout('De klantcontacten zijn gewijzigd. Vernieuw eerst.', 409);
        if (!Array.isArray(b.contacten) || b.contacten.length > 20) return V.fout('Maximaal twintig contactpersonen per klant.');
        const contacten = [];
        for (const c of b.contacten) {
          if (!c || typeof c.naam !== 'string' || !c.naam.trim() || c.naam.length > 60 ||
            ['rol', 'email', 'telefoon'].some(k => c[k] != null && (typeof c[k] !== 'string' || c[k].length > ({ rol: 40, email: 80, telefoon: 24 })[k])))
            return V.fout('Iedere contactpersoon vraagt een naam en geldige contactvelden.');
          const email = String(c.email || '').trim().toLowerCase();
          if (email && !/^[^\s@<>]+@[^\s@<>]+$/.test(email)) return V.fout('Controleer het e-mailadres van iedere contactpersoon.');
          contacten.push({ naam: schoon(c.naam, 60), rol: schoon(c.rol, 40) || null, email: email || null, telefoon: schoon(c.telefoon, 24) || null });
        }
        p.klant.contacten = contacten;
        sctx.log(p.g.w, p.g.l, 'klant-contacten', p.klant.id, contacten.length + ' contactpersonen');
        save(); return beeld(p.klant);
      });
    }, { duurzaam: true });
    if (r) stuur(res, r);
  });
};
