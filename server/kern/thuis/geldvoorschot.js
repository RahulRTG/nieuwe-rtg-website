/* RTG Thuis, deel "geldvoorschot": HET GELD IS AL BIJ DE VERHUURDER EN DE GAST KRIJGT HET
   TERUG. RTG betaalt de gast meteen en houdt dat bedrag in op de volgende uitbetalingen van
   die verhuurder. Besluit van de eigenaar, 1 januari 2027.

   HOE HET LOOPT. RTG vult de rekening van dit ene verblijf aan (`vulAan`) en daarna gaat het
   langs de gewone terugweg naar de gast (./geld.js `terug`). Zo heeft elke euro een eigen
   regel in het grootboek: van RTG naar het verblijf, en van het verblijf naar de gast.

   HET PLAN LIGT VAST VOOR ER IETS BEWEEGT (`b.geld.plan`). Valt er iets weg, dan maakt de
   uurronde het af, en zolang er een plan is gaat er niets naar de verhuurder.

   HET RISICO IS VAN RTG en daarom begrensd: met de eigen knop kan een verhuurder een
   voorschot tegelijk open hebben. Een volgend loopt via een medewerker. Komt er nooit meer
   een uitbetaling, dan blijft het bedrag staan als taak voor het kantoor (./geldrest.js). */
'use strict';
const { maakSleutel } = require('../../db/economische-identiteit');
const { stukken } = require('./geldstukken');
const huisklok = require('../../lib/klok').nu;
const REK_RTG = 'extern:treasury'; // dezelfde tegenrekening als ../pay/huis.js
const nu = () => new Date(huisklok()).toISOString();
const som = (rij, f) => (rij || []).reduce((s, x) => s + f(x), 0);

module.exports = ({ geld, boekingen, save }) => {
  const { vind, vast, terug, pay, terugTotaal } = geld;

  /* Wat RTG van dit verblijf nog tegoed heeft. Wat ergens wordt ingehouden telt meteen mee,
     ook als die boeking nog loopt: zo houden twee uitbetalingen nooit hetzelfde in. */
  const open = b => Math.max(0, som(b && b.geld && b.geld.voorschot, v => v.centen)
    - som(boekingen(), x => som(x && x.geld && x.geld.inhoud, i => (i.ref === b.ref ? i.centen : 0))));
  const openBij = host => boekingen().filter(b => b && b.geld && b.geld.voorschot && b.host === host && open(b) > 0);

  async function boek(van, naar, centen, oms, ref, delen) {
    const p = pay();
    if (!p) return { error: 'RTG Pay is niet bereikbaar.' };
    for (const [i, c] of stukken(centen).entries()) {
      let r;
      try { r = await p.boekAsync({ van, naar, centen: c, soort: 'verblijf', oms, ref, economischeSleutel: maakSleutel('pay-handeling', i ? delen.concat(String(i + 1)) : delen) }); }
      catch (e) { r = null; }
      if (!r || r.error) return r || { error: 'RTG Pay gaf geen antwoord.' };
    }
    return { ok: true };
  }

  /* Leg vast wat de gast terugkrijgt. `zet` verandert de stand in dezelfde vastlegging. */
  function maakPlan(b, centen, waarom, zet) {
    b.geld.plan = { centen, waarom, voorschot: Math.max(0, centen - vast(b)) };
    if (zet) zet(b);
    save();
  }
  async function voltooi(ref) {
    let b = vind(ref);
    const plan = b && b.geld && b.geld.plan;
    if (!plan) return { ok: true, centen: 0 };
    if (plan.voorschot > 0 && !(b.geld.voorschot || []).some(v => v.waarom === plan.waarom)) {
      const r = await boek(REK_RTG, pay() && pay().rekPartner(ref), plan.voorschot, 'Voorschot van RTG voor een verblijf', ref, ['thuis-voorschot', ref, plan.waarom]);
      if (r.error) return { status: 503, error: r.error };
      b = vind(ref);
      b.geld.voorschot = (b.geld.voorschot || []).concat({ waarom: plan.waarom, centen: plan.voorschot, op: nu() });
      save();
    }
    const t = await terug(b, plan.centen, plan.waarom);
    if (t.error) return t;
    b = vind(ref); delete b.geld.plan;
    // een zaak schreef een factuur bij de uitbetaling: die krijgt een creditnota (../commercie/verkoopcredit.js)
    if (b.geld.vrij && b.geld.vrij.factuur) b.creditnota = { stand: 'open', deel: b.geld.terug.length };
    save();
    return { ok: true, centen: plan.centen };
  }

  /* De volgende uitbetaling aan dezelfde verhuurder: eerst wat RTG voorschoot. Geeft terug
     wat er voor hem overblijft, of een fout als nog niet alles is ingehouden. */
  async function houdIn(b, centen) {
    if (!b.geld.inhoud) {
      let over = centen; const inhoud = [];
      for (const s of openBij(b.host)) { const c = Math.min(over, open(s)); if (c > 0) { inhoud.push({ ref: s.ref, centen: c }); over -= c; } }
      if (!inhoud.length) return { ok: true, centen: vast(b) };
      b.geld.inhoud = inhoud; save();
    }
    const ref = b.ref;
    for (const i of b.geld.inhoud.filter(x => !x.op)) {
      const r = await boek(pay() && pay().rekPartner(ref), REK_RTG, i.centen, 'Voorschot van RTG ingehouden', ref, ['thuis-inhoud', ref, i.ref]);
      if (r.error) return r;
      vind(ref).geld.inhoud.find(x => x.ref === i.ref).op = nu(); save();
    }
    return { ok: true, centen: vast(vind(ref)) };
  }

  const ruimte = b => b.geld.centen - terugTotaal(b); // wat de gast hooguit nog terug kan krijgen
  return { open, openBij, boek, maakPlan, voltooi, houdIn, ruimte };
};

/* Een verblijf van een zaak als verkoop, voor de creditnota. Schrijft op de boeking zelf. */
module.exports.teruggeefVerblijven = rijen => (rijen || []).filter(b => b && b.creditnota && b.geld).map(b => ({ ref: b.ref, refunded: true, deel: b.creditnota.deel || 1,
  supplierCode: String(b.host || '').replace(/^zaak:/, ''), payTerugCenten: som(b.geld.terug, t => t.centen),
  houdtCenten: b.geld.centen - som(b.geld.terug, t => t.centen), get creditnota() { return b.creditnota; }, set creditnota(c) { b.creditnota = c; } }));
