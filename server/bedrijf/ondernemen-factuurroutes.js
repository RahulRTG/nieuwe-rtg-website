'use strict';
const V = require('./praktijk-vorm');
module.exports = sctx => {
  const { app, kern, werkPoort, praktijk } = sctx;
  const factuur = require('./ondernemen-factuur')(sctx);
  const bank = require('./ondernemen-bank')(sctx, factuur);
  const herinnering = require('./ondernemen-herinnering')(sctx, factuur, poort);
  const stuur = (res, r) => res.status(r.status || 200).json(r);
  function poort(req, res, schrijf, { geenQuotum = false } = {}) {
    res.set('Cache-Control', 'private, no-store');
    // Interne voorcontrole: dezelfde rechten, zonder het verzoek of quotum te wijzigen.
    const verzoek = geenQuotum ? Object.assign(Object.create(Object.getPrototypeOf(req)), req, { geenQuotum: true }) : req;
    const g = werkPoort(verzoek, res); if (!g) return null;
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
    res.set('Cache-Control', 'private, no-store');
    const vooraf = Object.assign(Object.create(Object.getPrototypeOf(req)), req, { geenQuotum: true });
    if (!poort(req, res, true, { geenQuotum: true })) return;
    const b = (Object.hasOwn(req, 'body') && req.body) || {};
    const productie = sctx.productieIdentiteit?.productie || process.env.NODE_ENV === 'production';
    const keuze = req.werkosContext && JSON.stringify([req.werkosContext.werkruimte?.code,
      req.werkosContext.tenant?.org, req.werkosContext.lid?.id]);
    function boek(g, w, motor) {
      if (g.directie || g.l.extern || g.alleenLezen ||
          !['project', 'klant', 'geld', 'geld.goedkeuren'].every(r => g.rechten.includes(r)))
        return V.fout('Actuele persoonlijke financiële rechten zijn vereist.', 403);
      const vind = (lijst, veld, id) => { const r = lijst.filter(x => x?.[veld] === id); return r.length === 1 ? r[0] : null; };
      const bronKern = { ...kern, facturatie: motor,
        ondernemingVind: id => vind(w.ondernemingen, 'id', id), findSupplier: code => vind(w.suppliers, 'code', code) };
      const eigenaar = require('./ondernemen-factuur')({ ...sctx, kern: bronKern });
      const v = eigenaar.schrijver(g); if (v.error) return v;
      const p = V.project(g.w, b.projectId), x = V.details(g.w, p);
      if (x?.factuurRef) { const bestaand = eigenaar.vind(g, b); if (bestaand.error) return bestaand; }
      // Bon, domeinverwijzing en factuur delen deze fysieke commit; geen
      // gewone save binnen SQLite, en geen tweede PG-requestmutatie.
      return praktijk.wijzig(g, b.documentSoort === 'creditnota' ? 'creditnota' : 'factuur',
        b, () => eigenaar.boek(g, b), () => {});
    }
    if (productie) {
      if (!sctx.productieIdentiteit?.productie || !kern.concernWerk?.metBetaalBeleid)
        return stuur(res, V.fout('De actuele zakelijke factuurcommit is niet beschikbaar.', 503));
      let motor;
      const fysiekePoort = (vorm, werk, opties) => kern.facturatie.metCollecties(vorm, opties, (w, m) => {
        motor = m; return werk(w);
      });
      const commit = require('./experience-commit')(sctx, sctx.productieIdentiteit, fysiekePoort,
        null, (wortel, werk) => kern.concernWerk.metBetaalBeleid(wortel, werk),
        { ondernemingen: 'lijst', suppliers: 'lijst' });
      const uit = await commit(req, (g, gebonden, w) => {
        if (keuze !== JSON.stringify([gebonden.werkosContext.werkruimte?.code,
          gebonden.werkosContext.tenant?.org, gebonden.werkosContext.lid?.id]))
          return V.fout('De werkcontext is veranderd. Open het factuurvoorbeeld opnieuw.', 409);
        return boek(g, w, motor);
      });
      return stuur(res, uit.body ? { ...uit.body, status: uit.body.status || uit.status } : uit);
    }
    // De bestaande ontwikkelidentiteit blijft expliciet. De verse bron moet
    // exact dezelfde werkruimte zijn; bij drift geen oude rechten projecteren.
    // Haar bestaande quota-save gebeurt vóór de fysieke factuurtransactie.
    // De productievariant hierboven commit het quotum in dezelfde werkkopie.
    if (!poort(req, res, true)) return;
    const uit = await kern.facturatie.metCollecties({ werkruimtes: 'kaart', concern: 'kaart', ondernemingen: 'lijst' }, {}, (w, motor) => {
      let fout;
      const antwoord = { set() {}, status(n) { this.code = n; return this; }, json(b) { fout = { ...b, status: this.code }; } };
      const g = poort(vooraf, antwoord, true); if (!g) return fout;
      const ruimte = w.werkruimtes[g.w.code];
      if (!ruimte || JSON.stringify(ruimte) !== JSON.stringify(g.w)) return V.fout('De werkruimte is gewijzigd. Lees opnieuw.', 409);
      const lid = Object.values(ruimte.leden || {}).find(l => l.id === g.l.id);
      if (!lid) return V.fout('Het actuele werkruimtelid ontbreekt.', 403);
      return kern.concernWerk.metBetaalBeleid(w.concern, () => boek({ ...g, w: ruimte, l: lid }, w, motor));
    });
    stuur(res, uit);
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
