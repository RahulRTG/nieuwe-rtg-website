/* De AI-bedrijfsagent: de zaak koppelt een vaste leverancier (groothandel);
   de AI stelt inkooplijsten voor op basis van de eigen verkoop, de mise en
   place en de verwachte drukte, en maakt een weekroostervoorstel op de
   verwachte drukte per dag. Niets gaat vanzelf de deur uit: de gemachtigde
   (manager) keurt goed, past aan of wijst af. Pas bij akkoord wordt de
   bestelling echt bij de gekoppelde groothandel geplaatst. */

const { dagContext } = require('./context');
const tijdzone = require('./tijdzone');
const klok = require('../lib/klok');

function maakAgent({ db, crypto, findSupplier, notifySupplier, ghBijbestelVoorstel, ghPlaatsBestelling, accounts, weekdagFactor, SHIFT_NAMES, save, logActivity, afwezigOp }) {
  const agentVan = s => {
    const a = (s.agent = s.agent || { partnerCode: null, auto: false, voorstellen: [], rooster: null });
    // een zaak kan meerdere groothandels hebben; oude databases (een enkele
    // partnerCode) schuiven geruisloos door naar de lijst
    if (!Array.isArray(a.partners)) a.partners = a.partnerCode ? [a.partnerCode] : [];
    return a;
  };

  function agentPubliek(s) {
    const a = agentVan({ agent: s.agent && { ...s.agent } }); // een los exemplaar: kijken legt niets aan
    const partners = a.partners
      .map(code => { const g = findSupplier(code); return g ? { code, naam: g.name } : null; })
      .filter(Boolean);
    return { partners,
             partnerCode: partners.length ? partners[0].code : null,
             partnerNaam: partners.length ? partners[0].naam : null,
             auto: a.auto,
             voorstellen: a.voorstellen.slice(-10).reverse(), rooster: a.rooster };
  }

  // een groothandel koppelen (erbij) of loskoppelen (weg); auto geldt zaakbreed
  function agentKoppel(s, partnerCode, auto, weg) {
    const a = agentVan(s);
    if (partnerCode) {
      const g = findSupplier(partnerCode);
      if (!g || g.type !== 'groothandel') return { status: 404, error: 'Groothandel niet gevonden.' };
      a.partners = weg ? a.partners.filter(c => c !== partnerCode)
                       : [...new Set([...a.partners, partnerCode])].slice(0, 10);
    } else if (weg) {
      a.partners = [];
    }
    a.partnerCode = a.partners[0] || null;
    if (auto != null) a.auto = !!auto;
    save();
    return { status: 200, ok: true, agent: agentPubliek(s) };
  }

  /* Het inkoopvoorstel: de AI-bijbestellijst van de gekoppelde groothandel
     (verkoop + mise en place van de afgelopen twee weken), opgeschaald met
     de verwachte drukte uit de MEP-voorspelling. */
  function agentVoorstel(s, wie) {
    const a = agentVan(s);
    if (!a.partners.length) return { status: 409, error: 'Koppel eerst een vaste leverancier (groothandel) in het Kantoor.' };
    /* meerdere groothandels: de AI maakt per groothandel de bijbestellijst en
       kiest de slimste (beste dekking; bij gelijke dekking de laagste prijs) */
    let basis = null, basisCode = null;
    for (const code of a.partners) {
      const kand = ghBijbestelVoorstel(s, code);
      if (kand.error) continue;
      const beter = !basis
        || kand.regels.length > basis.regels.length
        || (kand.regels.length === basis.regels.length
            && kand.regels.reduce((n, r) => n + r.aantal * r.prijs, 0) < basis.regels.reduce((n, r) => n + r.aantal * r.prijs, 0));
      if (beter) { basis = kand; basisCode = code; }
    }
    if (!basis) return { status: 409, error: 'Geen van de gekoppelde groothandels heeft passende producten.' };
    a.partnerCode = a.partners[0]; // compat: eerste blijft de weergave-partner
    const dms = s.dailyMeps || {};
    const vandaag = tijdzone.datumIn(klok.datum());
    const morgen = tijdzone.plusDagen(vandaag, 1);
    const plan = dms[morgen] || dms[vandaag];
    const stoelen = (s.tables || []).reduce((n, t) => n + (t.seats || 0), 0);
    // de dagcontext weegt mee, als de temperatuur bekend is
    const ctx = dagContext();
    const factor = (plan && stoelen ? Math.max(0.6, Math.min(2, plan.covers / (stoelen * 2))) : 1) * ctx.factor;
    const regels = basis.regels.map(r => ({ ...r, aantal: Math.max(1, Math.round(r.aantal * factor)) }));
    const totaal = Math.round(regels.reduce((n, r) => n + r.aantal * r.prijs, 0) * 100) / 100;
    /* Een verse MEP-berekening mag een nieuw voorstel opleveren, maar nooit
       twee gelijktijdig goed te keuren automatische bestellingen voor dezelfde
       operationele stap. Bewaar het oude voorstel voor de audit en maak het
       onuitvoerbaar voordat het nieuwe wordt toegevoegd. Handmatig gevraagde
       voorstellen blijven afzonderlijke bewuste opdrachten. */
    if (wie === 'AI-agent (na de MEP-voorspelling)') {
      for (const oud of a.voorstellen) {
        if (oud.door === wie && oud.status === 'wacht-op-goedkeuring') oud.status = 'vervallen';
      }
    }
    const v = {
      id: crypto.randomBytes(4).toString('hex'), at: klok.datum().toISOString(), soort: 'inkoop',
      groothandelCode: basisCode, groothandelNaam: basis.groothandelNaam,
      regels: regels.slice(0, 40), totaal,
      uitleg: basis.uitleg
        + (a.partners.length > 1 ? ' Gekozen uit ' + a.partners.length + ' gekoppelde groothandels (beste dekking en prijs): ' + basis.groothandelNaam + '.' : '')
        + (plan && stoelen ? ' Aantallen geschaald op de verwachte drukte (' + plan.covers + ' couverts, factor ' + factor.toFixed(1) + ').' : '') + ' ' + ctx.zin,
      status: 'wacht-op-goedkeuring', door: wie || 'AI-agent', ref: null
    };
    a.voorstellen.push(v);
    if (a.voorstellen.length > 20) a.voorstellen = a.voorstellen.slice(-20);
    save();
    notifySupplier(s.code, { icon: '\u{1F9E0}', title: 'AI-inkoopvoorstel', body: regels.length + ' regel(s), € ' + totaal + '. De gemachtigde kan goedkeuren of aanpassen in het Kantoor.' });
    return { status: 200, ok: true, voorstel: v };
  }

  // de gemachtigde beslist: goedkeuren (eventueel met aangepaste regels) of afwijzen
  function agentBeslis(s, id, actie, regels, wie) {
    const a = agentVan(s);
    const v = a.voorstellen.find(x => x.id === id);
    if (!v) return { status: 404, error: 'Voorstel niet gevonden.' };
    if (v.status !== 'wacht-op-goedkeuring') return { status: 409, error: 'Dit voorstel is al behandeld (' + v.status + ').' };
    if (actie === 'afwijzen') {
      v.status = 'afgewezen'; v.doorBeslist = wie || null;
      save();
      return { status: 200, ok: true, voorstel: v };
    }
    const koop = Array.isArray(regels) && regels.length
      ? regels.map(r => ({ productId: r.productId, aantal: Math.max(1, parseInt(r.aantal, 10) || 1) }))
      : v.regels.map(r => ({ productId: r.productId, aantal: r.aantal }));
    const r = ghPlaatsBestelling(v.groothandelCode, { soort: 'partner', id: s.code, naam: s.name }, koop, { bezorgen: true, bron: 'ai-agent' });
    if (r.error) return r;
    v.status = 'besteld'; v.ref = r.order.ref; v.doorBeslist = wie || null;
    save();
    logActivity(s.code, wie || 'manager', 'keurde het AI-inkoopvoorstel goed (' + r.order.ref + ')');
    return { status: 200, ok: true, voorstel: v, order: r.order };
  }

  const { roosterVoorstel, roosterBeslis } = require('./agent-rooster')({
    accounts: Object.freeze({ listStaff: accounts.listStaff, publicStaff: accounts.publicStaff }),
    weekdagFactor, SHIFT_NAMES, agentVan, save, logActivity, afwezigOp, notifySupplier });

  return { agentKoppel, agentPubliek, agentVoorstel, agentBeslis, roosterVoorstel, roosterBeslis };
}

module.exports = { maakAgent };
