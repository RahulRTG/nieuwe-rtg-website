'use strict';
const { createHash } = require('node:crypto');
const { drempelCenten } = require('./regel-invoer');
const { projecteer } = require('./regelvoorstel');
function versieVan(w) {
  const regels = Object.values(w.regels || {}).map(r => ({ id: r.id, soort: r.soort,
    bovenCenten: r.bovenCenten, besluitSoort: r.besluitSoort, land: r.land,
    afdeling: r.afdeling, eist: [...r.eist].sort() })).sort((a, b) => a.id.localeCompare(b.id));
  return 'regels_' + createHash('sha256').update(JSON.stringify([w.org || null, w.code, w.valuta, regels])).digest('hex');
}
function controleerVersie(req, res, w) {
  if (req.body?.regelsVersie != null && req.body.regelsVersie !== versieVan(w)) {
    res.status(409).json({ error: 'De regels zijn gewijzigd. Lees ze opnieuw voordat u wijzigt.' });
    return false;
  }
  return true;
}
function monteer(sctx, regelsVoor, normaliseer) {
  const { app, werkPoort } = sctx;
  app.post('/api/bedrijf/regels/simulatie', (req, res) => {
    const g = werkPoort(req, res, 'werkruimte'); if (!g) return;
    res.setHeader('Cache-Control', 'private, no-store');
    const b = req.body || {};
    if (!['contract', 'uitgave'].includes(b.soort))
      return res.status(400).json({ error: 'Bedragsimulatie bestaat voor contract en uitgave.' });
    if (!Array.isArray(b.proeven) || !b.proeven.length || b.proeven.length > 20)
      return res.status(400).json({ error: 'Geef één tot twintig proefbedragen.' });
    const versie = versieVan(g.w);
    if (b.regelsVersie != null && b.regelsVersie !== versie)
      return res.status(409).json({ error: 'De regels zijn gewijzigd. Lees ze opnieuw voordat u vergelijkt.' });
    let projectie;
    if (Object.hasOwn(b, 'voorstel')) {
      projectie = projecteer(b, g.w, normaliseer);
      if (projectie.error) return res.status(projectie.status).json({ error: projectie.error });
    }
    const uitkomst = (w, obj) => {
      const regels = regelsVoor(w, b.soort, obj);
      return { ...obj, regels: regels.map(r => r.id),
        eist: [...new Set(sctx.basisEis(b.soort).concat(regels.flatMap(r => r.eist)))],
        ontbrekendeVoorwaarden: Object.values(w.regels || {}).filter(r => r.soort === b.soort &&
          ((r.land && !obj.land) || (r.afdeling && !obj.afdeling))).map(r => r.id) };
    };
    const proeven = [];
    const huidigeProeven = [];
    for (const p of b.proeven) {
      if (!p || typeof p !== 'object' || Array.isArray(p) ||
          Object.keys(p).some(k => !['waarde', 'land', 'afdeling'].includes(k)) ||
          (p.land != null && (typeof p.land !== 'string' || (p.land !== '' && !/^[a-z]{2}$/i.test(p.land)))) ||
          (p.afdeling != null && (typeof p.afdeling !== 'string' || p.afdeling.length > 40)))
        return res.status(400).json({ error: 'Een proef bevat alleen waarde, land en afdeling.' });
      const waardeCenten = drempelCenten(p.waarde);
      if (waardeCenten == null) return res.status(400).json({ error: 'Ongeldig proefbedrag.' });
      const obj = { waardeCenten, land: (p.land || '').toUpperCase(), afdeling: p.afdeling || '' };
      proeven.push(uitkomst(projectie ? projectie.werkruimte : g.w, obj));
      if (projectie) huidigeProeven.push(uitkomst(g.w, obj));
    }
    res.json({ ok: true, simulatie: true, uitgevoerd: false, regelsVersie: versie,
      soort: b.soort, valuta: g.w.valuta, proeven,
      ...(projectie ? { voorstel: projectie.regel, huidigeProeven, geactiveerd: false } : {}),
      nietBeoordeeld: ['handtekeningen', 'goedkeuringen', 'bestuursmandaat', 'tekengrenzen',
        'actuele bevoegdheid bij uitvoering', 'valutaomrekening', 'btw-grondslag'],
      uitleg: 'Dit toont regel- en basiseisen voor opgegeven waarden in de werkruimtevaluta. Een voorstel is alleen een tijdelijke vergelijking met de huidige stand en wordt niet bewaard. Het verleent geen goedkeuring en voert niets uit. Ontbrekend land of afdeling kan een specifieke regel uitsluiten.' });
  });
}
module.exports = { monteer, versieVan, controleerVersie };
