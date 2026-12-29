/* Een verse LEZING van contract en bestaande Pay-boeking. Geen reisledger,
   geen allocatieboeking, geen Connect-aanvraag en geen afsluitbevoegdheid. */
'use strict';
const C = require('./reisbureau-ketencontract');
const { verschuldigd } = require('./reisbureau-ketenscenario');
const { VERSIE } = require('./commercie/commissiematrix');
const { maakSleutel } = require('../db/economische-identiteit');
module.exports = ({ O, payVan, toegang, nu, commissie, terug }) => {
  const uitkomst = (status, centen = null) => ({ status, ontvangenCenten: centen });
  async function inning(a) {
    const k = a.keten, p = k.betaling, o = k.offerte;
    if (!p) return uitkomst('niet-geclaimd', 0);
    if (!k.akkoord || k.akkoord.offerteHash !== o.hash || k.akkoord.actorRef !== a.customerKey ||
        typeof p.van !== 'string' || !p.van.trim() ||
        p.centen !== o.totaalCenten || !['bezig', 'betaald'].includes(p.status) ||
        p.sleutel !== maakSleutel('pay-handeling', ['reisketen-inning', a.ref, o.hash])) return uitkomst('afwijking');
    let pay;
    try { pay = payVan(); } catch (_) { return uitkomst('onbekend'); }
    if (!pay || typeof pay.boekBekend !== 'function' || typeof pay.rekPartner !== 'function') return uitkomst('onbekend');
    let verwacht;
    try { verwacht = k.verkoper.supplierCode ? pay.rekPartner(k.verkoper.supplierCode) : 'rtg:reisbureau'; }
    catch (_) { return uitkomst('onbekend'); }
    if (p.naar !== verwacht) return uitkomst('afwijking');
    const vraag = { van: p.van, naar: p.naar, centen: p.centen, soort: 'reisbetaling', ref: a.ref, economischeSleutel: p.sleutel };
    let r;
    try { r = await pay.boekBekend(vraag); } catch (_) { return uitkomst('onbekend'); }
    if (r && r.status === 404 && r.onbekend === true && r.code === 'PAY_BOEKING_ONBEKEND')
      return uitkomst(p.status === 'betaald' ? 'afwijking' : 'niet-geboekt', p.status === 'betaald' ? null : 0);
    if (!r || r.ok !== true) return uitkomst('onbekend');
    const bewijs = r.boeking;
    if (!bewijs || typeof bewijs.id !== 'string' || !bewijs.id.trim() ||
        !['van', 'naar', 'centen', 'soort', 'ref'].every(key => bewijs[key] === vraag[key]) ||
        (p.status === 'betaald' && p.boekingRef !== bewijs.id)) return uitkomst('afwijking');
    return { ...uitkomst(p.status === 'betaald' ? 'bevestigd' : 'reisherstel-nodig', bewijs.centen), boekingRef: bewijs.id };
  }
  function leesReisafrekenbron(actor, b) {
    return O.schrijf(lijst => {
      const a = lijst.find(x => x.keten && x.ref === b.ref && O.eigenaar(x, actor));
      if (!a) return C.fout(404, 'Reis niet gevonden in deze werkruimte.');
      if (a.keten.versie !== b.versie || !C.geldigeOfferte(a.keten.offerte) || a.keten.offerte.hash !== b.offerteHash)
        return C.fout(409, 'De reis of offerte is gewijzigd. Lees opnieuw voordat u de afrekening controleert.');
      return { reis: C.kopie(a) };
    });
  }
  async function lees(actor, b) {
    if (!Number.isSafeInteger(b.versie) || !C.tekst(b.ref, 160) || !C.tekst(b.offerteHash, 160))
      return C.fout(400, 'Controle vraagt een reis, exacte versie en offertehash.');
    const eerste = await leesReisafrekenbron(actor, b);
    if (eerste.error) return eerste;
    const a = eerste.reis, k = a.keten, o = k.offerte, betaling = await inning(a);
    // De bron kan tijdens de grootboeklezing wijzigen. Lever dan geen gemengd
    // oud/nieuw beeld en controleer ook de actuele tenantbinding opnieuw.
    const tweede = await leesReisafrekenbron(actor, b);
    if (tweede.error) return tweede;
    const zaak = toegang.ontvanger(actor.supplierCode);
    if (!zaak || zaak.error || zaak.org !== actor.org || (zaak.supplierCode || null) !== (actor.supplierCode || null))
      return C.fout(403, 'De verkoper is niet meer bevoegd om deze afrekening te lezen.');
    if (C.hash(tweede.reis.keten) !== C.hash(k)) return C.fout(409, 'De financiële bron is tijdens de controle veranderd. Controleer opnieuw.');
    const nazorg = terug.metKantoor(C.kopie(C.lidbeeld(a))).nazorg;
    const som = lijst => lijst.reduce((s, v) => s + v.teruggave.centen, 0), rechten = nazorg.filter(v => v.teruggave && v.teruggave.status !== 'afgewezen');
    const terugbetaaldCenten = som(rechten.filter(v => v.teruggave.status === 'terugbetaald'));
    const regels = o.onderdelen.map(p => ({ p, l: k.leveringen.find(x => x.id === p.id) })).map(({ p, l }) => ({ id: p.id, wat: p.wat, supplierCode: p.supplierCode, naam: p.naam,
      verkoopCenten: p.centen, leverancierCenten: verschuldigd(l || p),
      verkopersVerschilCenten: p.centen - verschuldigd(l || p),
      levering: (l || {}).status || 'niet-uitgezet',
      gedektDoorInningCenten: betaling.status === 'bevestigd' ? p.centen : null,
      uitbetaaldCenten: null, settlement: 'niet-aangesloten' }));
    const leveranciersCenten = regels.reduce((s, p) => s + p.leverancierCenten, 0);
    return { ok: true, afrekening: { ref: a.ref, versie: k.versie, offerteHash: o.hash, gelezenOp: nu(), valuta: 'EUR',
      status: 'niet-afgewikkeld', betaling, regels, verkoopCenten: o.totaalCenten, leveranciersCenten,
      verkopersVerschilCenten: o.totaalCenten - leveranciersCenten - som(rechten), terugTeBetalenCenten: som(rechten) - terugbetaaldCenten,
      pspKostenCenten: null, terugbetaaldCenten, uitbetaaldCenten: null,
      beleid: { bron: 'PRIJZEN.md §9.3', versie: VERSIE, providerkeuze: 'Stripe Payments / Connect' },
      commissie: commissie.beeld(a),
      blokkades: [
        ...(betaling.status !== 'bevestigd' ? ['Inning is niet volledig aangesloten op contract en grootboek.'] : []),
        'Ordergebonden transfer en payout zijn niet aangesloten op deze contractketen.',
        'Contractscope, fiscale grondslag, rechten op het acceptatiemoment en werkelijke providerkosten zijn nog niet gekwalificeerd.'
      ], uitleg: 'Momentcontrole van het interne Pay-grootboek, geen bankbewijs. Verkoop min leveranciers en terugbetalingen is geen nettowinst of vrij uitbetaalbaar saldo. Onbekende kosten en uitbetalingen zijn geen nul. Voorstellen wijzigen deze afrekening niet.' } };
  }
  return { lees };
};
