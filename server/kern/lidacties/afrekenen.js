/* De betaalnaad: geld in Pay, een vast afhandelplan in dezelfde ontvangst, en
   bevestiging onder de collectiepoort. Een crash is te
   herstellen zonder opnieuw innen. */
'use strict';
const subsidie = require('../commercie/subsidie');
const kosteloos = require('./kosteloze-boeking');
const maakPunten = require('../ervaring/leden/punten');
const vluchten = new WeakMap();
const kopie = x => JSON.parse(JSON.stringify(x));
const cent = x => Math.round((Number(x) || 0) * 100);
const conflict = () => ({ status: 409, code: 'BETAALBEWIJS_CONFLICT',
  error: 'Deze betaling vereist controle van de bestaande betaalontvangst.' });

module.exports = ctx => {
  const { db, pay, liveCodename, herstelTegoed, bewerkCollectie, store } = ctx;
  if (!vluchten.has(ctx)) vluchten.set(ctx, new Map());
  const bezig = vluchten.get(ctx);
  async function metBetaalslot(session, werk) {
    const vorig = bezig.get(session.key) || Promise.resolve();
    const nu = vorig.catch(() => {}).then(werk);
    bezig.set(session.key, nu);
    try { return await nu; } finally { if (bezig.get(session.key) === nu) bezig.delete(session.key); }
  }
  function bron(o, soort) {
    return JSON.stringify([o.ref, o.customerKey || o.customerTier, o.supplierCode,
      soort === 'rit' ? o.quote : soort === 'boeking' ? o.price : o.total, !!o.paid, o.status || null, !!o.refunded,
      o.paidAt || null, o.payBetaaldCenten ?? null, o.payBijgelegdCenten ?? null,
      o.fooi || 0, o.puntenKorting || 0, o.regieKorting || 0,
      ...(soort === 'boeking' ? [o.wanneer, o.service, o.betaalClaim] : [])]);
  }
  function verdeel(totaal, gewichten) {
    const som = gewichten.reduce((n, g) => n + g, 0);
    if (!som) return gewichten.map(() => 0);
    const ruw = gewichten.map(g => totaal * g / som), heel = ruw.map(Math.floor);
    const orde = ruw.map((x, i) => ({ i, r: x - heel[i] })).sort((a, b) => b.r - a.r);
    let rest = totaal - heel.reduce((n, x) => n + x, 0);
    for (const { i } of orde) if (rest-- > 0) heel[i]++;
    return heel;
  }
  function maakPlan(a, historisch = false) {
    const { session, onderwerpen, soort, fooi = 0 } = a;
    const factuurOpdracht = soort === 'boeking' ? ctx.boekingFactuur.opdracht(a) : null;
    if (factuurOpdracht?.error) return factuurOpdracht;
    const at = new Date().toISOString();
    let korting = 0, voordeel = 0;
    const regels = onderwerpen.map((o, i) => {
      const totaal = Number(soort === 'rit' ? o.quote : soort === 'boeking' ? o.price : o.total) || 0;
      const k = historisch ? 0 : ctx.pasTegoedToe(session.key, totaal);
      const v = historisch ? 0 : ctx.ledenvoordeelVoor(ctx.findSupplier(o.supplierCode), totaal - k);
      korting += k; voordeel += v;
      const na = { paid: true, paidAt: at, puntenKorting: k, regieKorting: v };
      if (soort !== 'rit') na.betaaldMet = 'app';
      if (o.status === 'wacht-op-betaling') na.status = ['rit', 'boeking'].includes(soort) ? 'aangevraagd' : 'nieuw';
      if (v && soort !== 'rit') na.voordeelOpbouw = subsidie.opbouwVan(totaal - k, v);
      if (soort === 'boeking') na.betaalClaim = { ...o.betaalClaim, fase: 'betaald' };
      if (soort === 'rekening') na.rekeningVoldaan = true;
      if (i === 0 && fooi) na.fooi = soort === 'rekening' ? (o.fooi || 0) + fooi : fooi;
      return { ref: o.ref, bron: bron(o, soort), na, sparen: totaal - k - v,
        reden: o.supplierName, gewicht: cent(totaal + (i === 0 ? fooi : 0)) };
    });
    return { versie: 1, klant: session.key, codenaam: a.codenaam, soort, collectie: a.collectie,
      supplierCode: a.supplierCode, idem: a.idem, at, fooi, korting, voordeel, regels,
      ...(factuurOpdracht ? { factuurOpdracht } : {}) };
  }
  function pasPlanToe(waarden, a, ontvangen, plan) {
    if (a.soort === 'boeking' && a.actueel() !== true)
      return { status: 403, error: 'Uw bevoegdheid voor deze betaling is veranderd.' };
    const bewijs = pay.ontvangstZaak(a, waarden);
    if (!bewijs || bewijs.error || JSON.stringify(bewijs.afhandeling) !== JSON.stringify(ontvangen.afhandeling))
      return conflict();
    if (plan.versie !== 1 || plan.klant !== a.session.key || plan.codenaam !== a.codenaam || plan.soort !== a.soort ||
        plan.supplierCode !== a.supplierCode || plan.collectie !== a.collectie || plan.idem !== a.idem ||
        !Array.isArray(plan.regels) || !plan.regels.length) return conflict();
    let rijen = plan.regels.map(r => waarden[a.collectie].find(o => o.ref === r.ref));
    if (new Set(plan.regels.map(r => r.ref)).size !== plan.regels.length ||
        rijen.some(o => !o || (o.customerKey || o.customerTier) !== a.session.key ||
          o.supplierCode !== a.supplierCode || o.refunded || ['geweigerd', 'geannuleerd', 'terugbetaald'].includes(o.status)))
      return conflict();
    if (bewijs.lidBevestigd === true && rijen.every(o => o.paid))
      return { status: 409, error: 'Al betaald.' };
    if (rijen.some((o, i) => bron(o, a.soort) !== plan.regels[i].bron)) return conflict();
    const gewichten = plan.regels.map(r => r.gewicht);
    if (gewichten.reduce((n, x) => n + x, 0) !== bewijs.betaaldCenten + bewijs.bijgelegdCenten ||
        cent(plan.korting + plan.voordeel) !== bewijs.bijgelegdCenten) return conflict();
    if (kosteloos.betreft(a, plan) && (rijen.length !== 1 ||
        !kosteloos.geldig(plan, a.session, a.codenaam, rijen[0], bewijs, false))) return conflict();
    const zelf = verdeel(bewijs.betaaldCenten, gewichten), bij = verdeel(bewijs.bijgelegdCenten, gewichten);
    // Bestaande rijen zijn bevroren (../../db/collectie-vast.js): eerst losmaken.
    const bak = waarden[a.collectie], los = (b, k) => (b[k] = kopie(b[k]));
    rijen = rijen.map(o => los(bak, bak.indexOf(o)));
    if (Object.hasOwn(waarden.punten, a.session.key)) los(waarden.punten, a.session.key);
    // De echte punteneigenaar werkt op de transactionele kopie.
    const punten = maakPunten({ db: { data: waarden }, save() {}, nu: () => plan.at });
    for (const r of plan.regels) punten.verdienPunten(a.session.key, r.sparen, r.reden);
    rijen.forEach((o, i) => Object.assign(o, plan.regels[i].na,
      { payBetaaldCenten: zelf[i], payBijgelegdCenten: bij[i] }));
    const ontvangst = los(waarden.payIdem, 'zaakbetaling:' + a.codenaam + ':' + a.idem);
    ontvangst.lidBevestigd = true;
    if (!ontvangst.afhandeling) { ontvangst.afhandeling = JSON.stringify(plan); ontvangst.zaakRef = a.ref; }
    return { ...bewijs, ok: true, herhaald: false, korting: plan.korting, voordeel: plan.voordeel, fooi: plan.fooi };
  }
  async function bevestig(a, geld, nieuw) {
    let plan;
    if (geld.afhandeling) {
      try { plan = JSON.parse(geld.afhandeling); } catch { return conflict(); }
    } else {
      // Oude rekening/tegoedbetalingen bewijzen de verdiende punten niet:
      // alleen het exacte, onbetwiste cash-pad kan worden herleid.
      if (['rekening', 'boeking'].includes(a.soort) || geld.bijgelegdCenten !== 0 || a.fooi ||
          geld.betaaldCenten !== cent(a.bedrag) || a.onderwerpen.some(o => o.fooi || o.puntenKorting || o.regieKorting)) return conflict();
      plan = maakPlan(a, true);
    }
    const descriptor = { [a.collectie]: 'vastelijst', punten: 'vastekaart', payIdem: 'vastekaart', payIdemAfdruk: 'vastekaart',
      ...(!geld.afhandeling ? { payBoekingen: 'vastelijst' } : {}) };
    if (nieuw && store === 'postgres') {
      if (!require('../../db/verzoekvak').commitVoorAntwoord()) return conflict();
      // Nieuwe PG-geldmutaties zijn nog request-COW: hun responsecommit blijft
      // eigenaar van geld EN afhandeling.
      const waarden = Object.fromEntries(Object.keys(descriptor).map(k => [k, kopie(db.data[k] || (descriptor[k] === 'vastelijst' ? [] : {}))]));
      const uit = pasPlanToe(waarden, a, geld, plan);
      if (uit.error) return uit;
      for (const k of [a.collectie, 'punten', 'payIdem']) db.data[k] = waarden[k];
      ctx.save([a.collectie, 'punten', 'payIdem']);
      return { ...uit, naRequestCommit: true };
    }
    const werk = waarden => pasPlanToe(waarden, a, geld, plan);
    return kosteloos.betreft(a, plan) ? kosteloos.metPoort(bewerkCollectie, descriptor, werk)
      : bewerkCollectie(descriptor, werk, { duurzaam: true });
  }
  async function rekenAf(a) {
    a = { ...a, codenaam: liveCodename(a.session) };
    if (a.soort === 'boeking' && a.actueel() !== true)
      return { status: 403, error: 'Uw bevoegdheid voor deze betaling is veranderd.' };
    let oud;
    if (a.onderwerpen) {
      oud = pay.ontvangstZaak(a);
      if (oud?.error) return oud;
      if (oud) return bevestig(a, oud, false);
    }
    let plan;
    if (a.onderwerpen) {
      plan = maakPlan(a); if (plan.error) return plan; a.korting = plan.korting; a.voordeel = plan.voordeel;
      if (!plan.klant || !plan.codenaam || !plan.supplierCode ||
          !plan.regels.length || new Set(plan.regels.map(r => r.ref)).size !== plan.regels.length ||
          ![plan.korting, plan.voordeel, plan.fooi].every(n => Number.isFinite(n) && n >= 0) ||
          plan.regels.some(r => !r.ref || !Number.isSafeInteger(r.gewicht) || r.gewicht < 0 ||
            !Number.isFinite(r.sparen) || r.sparen < 0) ||
          plan.regels.reduce((n, r) => n + r.gewicht, 0) !== cent((Number(a.bedrag) || 0) + (Number(a.fooi) || 0))) {
        herstelTegoed(a.session.key, a.korting); return conflict();
      }
    }
    const bij = cent((Number(a.korting) || 0) + (Number(a.voordeel) || 0));
    const zelf = Math.max(0, cent((Number(a.bedrag) || 0) + (Number(a.fooi) || 0)) - bij);
    const r = await pay.betaalZaak({ codenaam: a.codenaam, supplierCode: a.supplierCode,
      centen: zelf, bijlageCenten: bij, soort: a.soort,
      oms: (a.soort === 'rit' ? 'Rit met ' : a.soort === 'rekening' ? 'Rekening bij ' : a.soort === 'boeking' ? 'Boeking bij ' : 'Bestelling bij ') + (a.supplierNaam || a.supplierCode),
      ref: a.ref, idem: a.idem }, { ...(plan ? { afhandeling: JSON.stringify(plan) } : {}),
      ...(a.korting > 0 ? { registreerBijdrage: () => ctx.save(['punten']) } : {}) });
    if (r.error || r.herhaald) herstelTegoed(a.session.key, a.korting);
    if (r.error || !plan) return r;
    return bevestig(a, r, !r.herhaald);
  }
  return { rekenAf, metBetaalslot };
};
