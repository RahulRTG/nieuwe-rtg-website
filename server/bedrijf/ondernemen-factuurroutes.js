'use strict';
const V = require('./praktijk-vorm');
module.exports = sctx => {
  const { app, kern, werkPoort, praktijk } = sctx;
  const factuur = require('./ondernemen-factuur')(sctx);
  const bank = require('./ondernemen-bank')(sctx, factuur);
  const herinnering = require('./ondernemen-herinnering')(sctx, factuur, poort);
  const stuur = (res, r) => res.status(r.status || 200).json(r);
  function poort(req, res, schrijf) {
    res.set('Cache-Control', 'private, no-store');
    const g = werkPoort(req, res); if (!g) return null;
    const rechten = ['project', 'klant', 'geld', ...(schrijf ? ['geld.goedkeuren'] : [])];
    if (g.directie || g.l.extern || (schrijf && g.alleenLezen) || !rechten.every(r => g.rechten.includes(r))) {
      stuur(res, { ...V.fout('Factureren vraagt een persoonlijk bevoegd account en actuele financiële rechten.', 403), recht: rechten.join('+') }); return null;
    }
    return g;
  }
  app.post('/api/bedrijf/ondernemen/factuur/voorbeeld', (req, res) => {
    const g = poort(req, res); if (!g) return;
    const s = factuur.schrijver(g); if (s.error) return stuur(res, s); // geen voorbeeld van wat daarna niet mag
    stuur(res, req.body?.documentSoort === 'bankafstemming' ? bank.voorbeeld(g, req.body) : factuur.voorbereiding(g, req.body || {}));
  });
  app.post('/api/bedrijf/ondernemen/factuur/boek', async (req, res) => {
    let r;
    for (const bron of ['concern', 'ondernemingen', 'suppliers'])
      await sctx.db.verversVerzoekCollectie(bron, { bewaarLezing: true });
    await kern.bijeen(() => {
      const g = poort(req, res, true); if (!g) return;
      const b = (Object.hasOwn(req, 'body') && req.body) || {};
      // Ook vóór het herhalen van een ontvangst wordt de verkopersbinding herlezen.
      const v = factuur.schrijver(g); if (v.error) { r = v; return; }
      const p = V.project(g.w, b.projectId), x = V.details(g.w, p);
      if (x?.factuurRef) { const bestaand = factuur.vind(g, b); if (bestaand.error) { r = bestaand; return; } }
      r = praktijk.wijzig(g, b.documentSoort === 'creditnota' ? 'creditnota' : 'factuur', b, () => factuur.boek(g, b));
    }, { duurzaam: true });
    if (r) stuur(res, r);
  });
  app.post('/api/bedrijf/ondernemen/factuur/beeld', (req, res) => {
    const g = poort(req, res); if (!g) return;
    const r = factuur.vind(g, req.body || {});
    stuur(res, r.error ? r : { ok: true, factuur: kern.facturatie.publiek(r.factuur),
      betaaldGenoteerd: r.factuur.betaald === true, vervaldatum: r.factuur.vervaldatum,
      afwikkeling: kern.facturatie.afwikkeling(r.factuur),
      betaalregeling: kern.facturatie.betaalregeling(r.factuur),
      herinnering: kern.facturatie.herinnering(r.factuur),
      herinneringContacten: herinnering.contacten(g, req.body || {}),
      creditruimte: kern.facturatie.creditruimte(r.factuur),
      bankafstemming: bank.beeld(g, r.factuur, req.body || {}),
      creditnotas: (r.factuur.afwikkelingen || []).filter(x => x.soort === 'creditnota').map(x => {
        const c = kern.facturatie.vind(x.creditnotaId);
        return c?.creditVan?.id === r.factuur.id && c.verkoper.code === r.factuur.verkoper.code ? kern.facturatie.publiek(c) : { ontbreekt: true };
      }),
      let: 'Een betaalnotitie is geen onafhankelijke bankreconciliatie.' });
  });
  app.post('/api/bedrijf/ondernemen/factuur/afwikkelen', async (req, res) => {
    for (const bron of ['concern', 'ondernemingen', 'suppliers'])
      await sctx.db.verversVerzoekCollectie(bron, { bewaarLezing: true });
    let r;
    await kern.bijeen(() => {
      const g = poort(req, res, true); if (!g) return;
      const s = factuur.schrijver(g); if (s.error) { r = s; return; }
      const b = (Object.hasOwn(req, 'body') && req.body) || {}, gevonden = factuur.vind(g, b);
      if (gevonden.error) { r = gevonden; return; }
      const f = gevonden.factuur;
      if (['bank-koppel', 'bank-ontkoppel'].includes(b.soort)) {
        r = praktijk.wijzig(g, 'factuur-bankafstemming', { ...b, factuurId: f.id }, () => bank.wijzig(g, b)); return;
      }
      if (['regeling-vastleggen', 'regeling-stop'].includes(b.soort)) {
        r = praktijk.wijzig(g, 'factuur-betaalregeling', { ...b, factuurId: f.id }, () => {
          const uit = kern.facturatie.regelingInBundel({ ...b, factuurId: f.id, verkoperCode: f.verkoper.code, actor: g.l.id });
          if (!uit.error) sctx.log(g.w, g.l, b.soort, f.id, b.reden);
          return uit;
        }); return;
      }
      r = praktijk.wijzig(g, 'factuur-afwikkelen', { ...b, factuurId: f.id }, () => {
        if (!Object.hasOwn(b, 'akkoord') || b.akkoord !== true) return V.fout('Controleer en bevestig deze opgave.');
        const uit = kern.facturatie.afwikkelInBundel({ ...b, factuurId: f.id, verkoperCode: f.verkoper.code, actor: g.l.id });
        if (!uit.error) sctx.log(g.w, g.l, 'factuur-afwikkeling', f.id, b.soort);
        return uit;
      });
    }, { duurzaam: true });
    if (r) stuur(res, r);
  });
  app.post('/api/bedrijf/ondernemen/factuur/pdf', (req, res) => {
    const g = poort(req, res); if (!g) return;
    const r = factuur.vind(g, req.body || {}); if (r.error) return stuur(res, r);
    if (req.body?.creditnotaId) {
      const c = kern.facturatie.vind(req.body.creditnotaId);
      if (!c || c.documentSoort !== 'creditnota' || c.creditVan?.id !== r.factuur.id || c.verkoper.code !== r.factuur.verkoper.code ||
          !r.factuur.afwikkelingen?.some(x => x.creditnotaId === c.id)) return stuur(res, V.fout('Geen passende creditnota gevonden.', 404));
      r.factuur = c;
    }
    res.set('Content-Type', 'application/pdf');
    res.set('Content-Disposition', 'attachment; filename="' + r.factuur.nummer.replace(/[^\w.-]/g, '') + '.pdf"');
    res.send(kern.facturatie.pdf(r.factuur));
  });
};
