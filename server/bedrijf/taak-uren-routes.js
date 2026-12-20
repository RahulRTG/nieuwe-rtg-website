'use strict';
module.exports = sctx => {
  const { app, kern, werkPoort, praktijk, voortgang, dag } = sctx, V = require('./praktijk-vorm');
  const uren = require('./taak-uren')(sctx);
  function poort(req, res, schrijf) {
    res.set('Cache-Control', 'private, no-store');
    const g = werkPoort(req, res, 'project'); if (!g) return null;
    if (g.l.extern || (schrijf && (g.directie || !g.l.id || g.alleenLezen))) {
      res.status(403).json({ error: 'Gebruik een persoonlijk bevoegd projectaccount.', recht: 'project' }); return null;
    }
    return g;
  }
  app.post('/api/bedrijf/uren/beeld', (req, res) => {
    const g = poort(req, res); if (!g) return;
    const p = V.pak(g.w.projecten, req.body.projectId);
    if (!p) return res.status(404).json({ error: 'Project niet gevonden.' });
    const taken = Object.values(g.w.taken || {}).filter(t => t.projectId === p.id && !t.geannuleerd).map(t => ({
      id: t.id, titel: t.titel, uren: t.uren ?? null,
      regels: (t.urenlijst || []).map(r => ({ ...r, magCorrigeren: r.lidId === g.l.id && !r.factuurRef,
        magBeoordelen: !!g.l.id && !g.directie && g.rechten.includes('geld.goedkeuren') && r.lidId !== g.l.id && !!r.id && r.status === 'ingediend' && !r.factuurRef })) }));
    res.json({ ok: true, projectId: p.id, taken, vandaag: dag(), magSchrijven: !!g.l.id && !g.directie && !g.alleenLezen,
      let: 'Historische uren zonder identiteit en goedkeuring blijven zichtbaar, maar zijn geen goedgekeurde factureerbare uren.' });
  });
  async function schrijf(req, res, soort, legacy = false) {
    let r;
    await kern.bijeen(() => {
      const g = poort(req, res, true); if (!g) return;
      const b = (Object.hasOwn(req, 'body') && req.body) || {};
      const invoer = legacy ? { ...b, minuten: Math.round(Number(b.uren) * 60), datum: b.datum || dag(),
        factureerbaar: false, omschrijving: b.omschrijving || 'Urenregistratie via projectmodule' } : b;
      const doe = () => soort === 'schrijf' ? uren.schrijf(g, invoer) : uren.wijzig(g, invoer);
      r = legacy && !b.idem ? doe() : praktijk.wijzig(g, 'uren-' + soort, invoer, doe);
      if (legacy && r.ok) {
        const t = V.pak(g.w.taken, b.taakId), p = V.pak(g.w.projecten, t.projectId);
        r.project = p ? voortgang(g.w, p) : null;
        r.let = r.project?.overBudget ? 'Let op: dit project staat ' + (r.project.overBudget / 100).toFixed(2) +
          ' boven budget. Er wordt niets geblokkeerd; controleer de kosten en verwachtingen.' : null;
      }
    }, { duurzaam: true });
    if (r) res.status(r.status || 200).json(r);
  }
  app.post('/api/bedrijf/uren/schrijf', (req, res) => {
    if (!poort(req, res, true)) return;
    return schrijf(req, res, 'schrijf');
  });
  app.post('/api/bedrijf/uren/wijzig', (req, res) => {
    if (!poort(req, res, true)) return;
    return schrijf(req, res, 'wijzig');
  });
  app.post('/api/bedrijf/taak/uren', (req, res) => {
    if (!poort(req, res, true)) return;
    return schrijf(req, res, 'schrijf', true);
  });
};
