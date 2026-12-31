'use strict';
const { bindBevoegdheid } = require('./experience-commit');
// Zakelijke lezers blijven van Onderneming. WorkOS geeft alleen de actuele
// eigenaar en gekozen werkruimte door; een leverancierscode uit invoer telt niet.
module.exports = sctx => {
  const { app, kern, werkPoort, praktijk, db, productieIdentiteit } = sctx;
  const bronnen = ['concern', 'ondernemingen', 'suppliers', 'facturen'];
  const productie = () => productieIdentiteit?.productie || process.env.NODE_ENV === 'production';
  const gekozen = req => {
    const c = req.werkosContext;
    return c?.autoritatief && c.werkruimte ? { werkruimte: c.werkruimte.code,
      tenant: c.tenant?.org || null, entiteit: c.werkruimte.entiteitId || null } : null;
  };
  function zelfdeKeuze(req, res, keuze) {
    const nu = gekozen(req);
    if (!keuze || !nu || Object.keys(keuze).some(k => keuze[k] !== nu[k])) {
      res.status(409).json({ error: 'De werkruimte, tenant of entiteit is gewijzigd. Open de financiële gegevens opnieuw.' });
      return false;
    }
    return true;
  }
  function uitBronnen(waarden) {
    const vind = (lijst, veld, id) => {
      const rij = Array.isArray(lijst) ? lijst.filter(x => x && x[veld] === id) : [];
      return rij.length === 1 ? rij[0] : null;
    };
    return { ...kern,
      concernWerk: { ...kern.concernWerk, entiteitVind: id => waarden.concern?.entiteiten &&
        typeof waarden.concern.entiteiten === 'object' && !Array.isArray(waarden.concern.entiteiten)
        ? kern.concernWerk.entiteitVind(id) : null },
      ondernemingVind: id => vind(waarden.ondernemingen, 'id', id),
      findSupplier: code => vind(waarden.suppliers, 'code', code) };
  }
  function bevoegd(g, res, schrijf = false, bronKern = kern) {
    if (!g) return null;
    if (g.directie || g.l.extern || !g.rechten.includes('geld') ||
        (schrijf && (g.alleenLezen || !g.rechten.includes('geld.goedkeuren')))) {
      res.status(403).json({ error: 'Gebruik een persoonlijk bevoegd financieel account.', recht: 'geld' }); return null;
    }
    const v = require('./ondernemen-factuur')({ ...sctx, kern: bronKern }).verkoper(g);
    if (v.error) { res.status(v.status).json(v); return null; }
    return { ...g, verkoper: v, o: bronKern.ondernemingVind(v.ondernemingId) };
  }
  function wijzig(g, b) {
    if (!Number.isSafeInteger(b.bedragMinor) || Math.abs(b.bedragMinor) > 1000000000 || !Object.hasOwn(b, 'akkoord') || b.akkoord !== true)
      return { status: 400, error: 'Bevestig een geldig zelf opgegeven saldo in EUR.' };
    return praktijk.wijzig(g, 'kassaldo', { ...b, ondernemingId: g.o.id, entiteitId: g.verkoper.entiteitId },
      () => kern.ondernemingKasSaldo(g.o, b.bedragMinor / 100));
  }
  app.post('/api/bedrijf/ondernemen/financien', async (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    const keuze = gekozen(req), sessieGeldig = bindBevoegdheid(req);
    if (productie() && !sessieGeldig())
      return res.status(401).json({ error: 'Een actueel persoonlijk RTG-account is vereist.' });
    try {
      if (typeof db.verversVerzoekCollectie !== 'function') throw Error('Financiële bronlezing ontbreekt');
      for (const bron of bronnen) await db.verversVerzoekCollectie(bron, { bewaarLezing: true });
      const lees = () => {
        if (productie()) {
          if (!req.session?.account || !kern.accounts.isActief(req.session.account) ||
              !sessieGeldig())
            return res.status(401).json({ error: 'Een actueel persoonlijk RTG-account is vereist.' });
          if (!zelfdeKeuze(req, res, keuze)) return;
        }
        const g = bevoegd(werkPoort(req, res, 'geld'), res, false, uitBronnen(db.data)); if (!g) return;
        const t = Date.now();
        res.json({ ok: true, verkoper: g.verkoper, gemetenOp: new Date(t).toISOString(), valuta: 'EUR',
          debiteuren: kern.ondernemingDebiteuren(g.o, t), crediteuren: kern.ondernemingCrediteuren(g.o, t),
          kas: kern.ondernemingKas13Weken(g.o, t),
          let: 'Dit financiële beeld volgt de gehele gekoppelde zaak; het is ruimer dan alleen de WorkOS-opdrachten.' });
      };
      if (productieIdentiteit?.productie) return await productieIdentiteit.laadContext(req, res, lees);
      if (productie()) throw Error('Actuele WerkOS-identiteit ontbreekt');
      return lees();
    } catch (_) {
      return res.status(503).json({ error: 'De actuele financiële bronnen konden niet worden gelezen.' });
    }
  });
  app.post('/api/bedrijf/ondernemen/kassaldo', async (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    // Weiger ontbrekende toegang vóór opslagwerk. Deze afzonderlijke check
    // telt geen quotum; geld vraagt ook geen schrijvende inzageregistratie.
    // Het originele verzoek behoudt de volledige poort binnen de commit.
    const vooraf = Object.assign(Object.create(Object.getPrototypeOf(req)), req, { geenQuotum: true });
    if (!werkPoort(vooraf, res, 'geld')) return;
    if (productie()) {
      if (!productieIdentiteit?.productie || typeof kern.concernWerk?.metBetaalBeleid !== 'function')
        return res.status(503).json({ error: 'De actuele zakelijke collectiecommit is niet beschikbaar.' });
      const keuze = gekozen(req);
      const b = (Object.hasOwn(req, 'body') && req.body) || {};
      const commit = require('./experience-commit')(sctx, productieIdentiteit,
        sctx.bewerkCollectie || require('../db').bewerkCollectie, null,
        (wortel, werk) => kern.concernWerk.metBetaalBeleid(wortel, werk),
        { ondernemingen: 'lijst', suppliers: 'lijst' });
      const uit = await commit(req, (g, gebonden, waarden) => {
        let fout;
        const antwoord = { status(n) { this.code = n; return this; },
          json(b) { fout = { ...b, status: this.code }; return this; } };
        if (!zelfdeKeuze(gebonden, antwoord, keuze)) return fout;
        // De bestaande verkopercontrole leest alleen de vergrendelde bronnen.
        // Een dubbel of verdwenen bronobject is geen geldige eigenaarsketen.
        const huidig = bevoegd(g, antwoord, true, uitBronnen(waarden)); if (!huidig) return fout;
        // PostgreSQL: de bestaande kas- en bonfuncties wijzigen uitsluitend
        // deze werkkopie; hun save hoort bij de omliggende collectiecommit.
        const verzoek = require('../db/verzoekcontext'), h = verzoek.huidige();
        return verzoek.eigenWerk(() => wijzig(huidig, b), h && h.naCommit);
      });
      return res.status(uit.body.status || uit.status).json(uit.body);
    }
    for (const bron of ['concern', 'ondernemingen', 'suppliers']) await db.verversVerzoekCollectie(bron, { bewaarLezing: true });
    let r;
    await kern.bijeen(() => {
      const g = bevoegd(werkPoort(req, res, 'geld'), res, true); if (!g) return;
      r = wijzig(g, (Object.hasOwn(req, 'body') && req.body) || {});
    }, { duurzaam: true });
    if (r) res.status(r.status || 200).json(r);
  });
};
