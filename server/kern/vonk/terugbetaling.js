/* VONK: TERUG IS PAS TERUG ALS HET GELD TERUG IS. De teruggave die bij ./payment.js hoort.

   EEN BETALING EN HAAR TERUGGAVE ZIJN SAMEN EEN BEURT, met eigen sleutels. Binnen een beurt boekt nog eens vragen
   niet nog eens. Is alles terug, dan is de volgende betaling een nieuwe beurt: op de oude sleutels zou zij als al
   betaald gelden terwijl het geld terug is. De beurt wordt een keer gelezen, voor de eerste boeking: een tik van
   de ander kan hem intussen hebben afgesloten.

   TWEE DELEN, LOS VAN ELKAAR. Het deel van RTG gaat altijd meteen terug. De zaak kan haar deel al hebben laten
   uitbetalen; dat blijft dan open tot er weer iets bij haar binnenkomt. De beurt is rond als beide delen terug zijn.

   EENMAAL AAN HET SLUITEN BLIJFT DE MATCH SLUITEN (m.sluit), ook als de zaak weer meedoet: anders komt er een
   tafel op half geld. Is alles terug, dan kiest het paar opnieuw een plek. */
'use strict';
const { maakSleutel } = require('../../db/economische-identiteit');
const { werkStaat } = require('../../db/blijvend');

/* Elk deel van een Vonk-date boekt precies een keer, op een sleutel uit de match, de deelnemer, het deel en de beurt.
   Een vrije tekst (`'vonk:' + ...`) weigert de motor met 400 (db/economische-identiteit.js). */
const vonkSleutel = ref => maakSleutel('pay-vonk', [ref]);
const beurtVan = (m, wie) => (m.betaalbeurt && m.betaalbeurt[wie]) || 0;
const refVan = (mid, wie, deel, beurt) => mid + ':' + wie + ':' + deel + (beurt ? ':' + (beurt + 1) : '');
const terugRef = (mid, wie, deel, beurt) => refVan(mid, wie, 'participation-refund-' + deel, beurt);
const eur = centen => 'EUR ' + centen / 100;
const geenTafel = t => ({ code: 'TABLE_NOT_AVAILABLE', zaak: t.supplierCode, naam: t.supplierName,
  zin: (t.supplierName || 'De zaak') + ' kan jullie op ' + t.datum + ' om ' + t.tijd + ' geen tafel geven.' });

/* Wat er nog vastzit, voor de lijst van de betaalkamer. Zonder codenaam: wie er datet staat alleen bij de melding. */
const vastgelopen = v => ((v && v.meldingen) || []).filter(x => x.soort === 'teruggave' && x.status === 'open')
  .map(x => ({ ernst: 'kritiek', code: 'VONK-TERUGGAVE', sinds: x.at, tekst: x.reden + ' Melding ' + x.id + '.' }));

function beurtRond(m, wie, beurt) {
  if (beurtVan(m, wie) !== beurt) return false;   // al afgesloten door een andere tik
  m.betaalbeurt = m.betaalbeurt || {}; m.betaalbeurt[wie] = beurt + 1; delete m.betaald[wie];
  return true;
}

module.exports = ({ stap, vast, boek, save, nu, codenaamVan, volgendeDatum, notify, sseToOffice, RTG, RTG_CENTEN, REST }) => {
  /* Een deel terug naar het lid. Zegt of het er staat. */
  async function geef(ref, wie, van, centen) {
    try {
      const r = await boek({ van, naar: 'lid:' + codenaamVan(wie), centen, soort: 'terug',
        oms: 'Vonk-date niet doorgegaan, teruggeboekt', ref, economischeSleutel: vonkSleutel(ref) });
      return !!(r && r.ok);
    } catch (e) { return false; }
  }
  /* Een hele betaling terug: { rtg, zaak } zegt per deel of het lukte. */
  async function heelTerug(mid, wie, beurt, zaak) {
    const refs = ['rtg', 'partner'].map(deel => terugRef(mid, wie, deel, beurt));
    return { rtg: await geef(refs[0], wie, RTG, RTG_CENTEN), zaak: await geef(refs[1], wie, 'partner:' + zaak, REST) };
  }
  /* De betaling stopte na het deel van RTG: alleen dat hoeft terug. Op dezelfde sleutel als hierboven, want per
     beurt gaat elk deel hooguit een keer terug. */
  async function halfTerug(mid, wie, beurt) {
    if (!await geef(terugRef(mid, wie, 'rtg', beurt), wie, RTG, RTG_CENTEN)) throw Error('terug');
    await stap(mid, m => m && beurtRond(m, wie, beurt));
    werkStaat();   // betaald en terug: ook al is het antwoord een nee, dat hoort te blijven staan
  }

  /* Alles is terug: deze tafel is voorbij. Kon alleen de zaak niet, dan houdt het paar zijn moment en de andere
     plekken. Was de dag zelf al voorbij, dan komt er een nieuwe en blijft deze zaak er gewoon bij staan. Een nieuwe
     tafel krijgt een eigen aanvraagsleutel (tafelbeurt). */
  function kiesOpnieuw(m) {
    const { code, zaak } = m.sluit, t = m.tafel, hw = m.halfweg || {};
    if (code === 'PARTNER_NOT_PARTICIPATING') {
      m.participationClosedAt = nu(); m.halfweg = { opties: [], waarom: { deelname: 1 }, keuzes: {} }; m.tafel = null;
    } else if (code === 'TABLE_NOT_AVAILABLE') {
      const blijft = !!t && (t.datum > nu().slice(0, 10) || !volgendeDatum);
      const moment = t ? { ...t, datum: blijft ? t.datum : volgendeDatum() } : hw.moment;
      m.halfweg = { ...hw, opties: (hw.opties || []).filter(o => !blijft || o.supplierCode !== zaak), keuzes: {}, moment }; m.tafel = null;
    }
    m.status = 'wacht-op-betaling'; m.tafelbeurt = (m.tafelbeurt || 0) + 1; m.reserveringId = null;
    for (const veld of ['sluit', 'reservationInFlight', 'reservationBy', 'reservationTrust', 'reservationEvidence', 'reserveringStatus']) delete m[veld];
  }

  /* `reden` is { code, zin, zaak, naam } en telt alleen voor wie het sluiten begint; daarna staat hij in de match. */
  async function sluit(mid, reden) {
    const plan = await stap(mid, m => {
      if (!m) return null;
      const s = m.sluit = m.sluit || { at: nu(), ...reden }, ronde = m.tafelbeurt || 0;
      const delen = [m.a, m.b].filter(k => m.betaald[k]).map(k => ({ wie: k, kant: k === m.a ? 'a' : 'b',
        beurt: beurtVan(m, k), zaak: (m.betaaldBij && m.betaaldBij[k]) || s.zaak }));
      if (delen.length) m.status = 'terugbetaling-loopt'; else kiesOpnieuw(m);
      return { code: s.code, zin: s.zin, naam: s.naam, ronde, delen };
    });
    if (!plan) return { status: 404, error: 'Deze match bestaat niet.' };
    for (const p of plan.delen) p.terug = await heelTerug(mid, p.wie, p.beurt, p.zaak);
    const uit = plan.delen.length ? await stap(mid, (m, v) => boekBij(m, v, mid, plan)) : { rond: [], open: [], nieuw: [] };
    const verder = plan.code === 'CONNECTION_CLOSED' ? ' Neem contact op met RTG.' : ' RTG weet ervan; in Vonk kunt u het bij deze match opnieuw proberen.';
    const kies = uit.plekken === undefined ? '' : uit.plekken ? ' Kies samen opnieuw een plek.' : ' Spreek zelf iets af in de chat.';
    const zeg = (p, title, body) => { try { notify(p.wie, { icon: 'bar', title, body: plan.zin + body }); } catch (e) {} };
    for (const p of uit.rond) zeg(p, 'Uw betaling is terug', ' Uw ' + eur(RTG_CENTEN + REST) + ' is teruggeboekt.' + kies);
    for (const p of uit.nieuw) zeg(p, 'Nog niet alles is terug', (p.terug.rtg ? ' ' + eur(RTG_CENTEN) + ' is teruggeboekt, het deel van de zaak nog niet.'
      : ' Uw betaling is nog niet helemaal teruggeboekt.') + verder);
    if (uit.nieuw.length) try { sseToOffice('sync', { scope: 'vonk' }); } catch (e) {}
    save(); werkStaat(); // het antwoord is een nee, en wat hier staat is waar: wie zijn geld terug heeft en wie nog niet
    if (uit.rond.length || uit.nieuw.length) await vast();
    return { status: 409, code: plan.code, error: plan.zin + (!uit.open.length ? ' De betaling is teruggedraaid.' + kies
      : plan.code === 'CONNECTION_CLOSED' ? ' Uw betaling is nog niet teruggedraaid; neem contact op met RTG.'
        : ' Nog niet alles is teruggedraaid. RTG weet ervan; u kunt het hier opnieuw proberen.') };
  }

  /* Wat er terug is in de match zetten. Loopt een deel vast, dan hoort het lid dat een keer en staat het een keer
     bij de meldingen van het kantoor, niet bij elke tik. */
  function boekBij(m, v, mid, plan) {
    const uit = { rond: [], open: [], nieuw: [] }, lijst = v.meldingen || [];
    for (const p of plan.delen) {
      const melding = mid + ':' + plan.ronde + ':' + p.kant;
      if (p.terug.rtg && p.terug.zaak) {
        if (!m || !beurtRond(m, p.wie, p.beurt)) continue;
        m.participationRefunded = { ...m.participationRefunded, [p.wie]: nu() }; uit.rond.push(p);
        for (const x of lijst) if (x.id === melding) x.status = 'opgelost';
        continue;
      }
      if (m && beurtVan(m, p.wie) !== p.beurt) continue;   // een andere tik maakte het af
      uit.open.push(p);
      if (lijst.some(x => x.id === melding)) continue;
      uit.nieuw.push(p);
      lijst.unshift({ id: melding, soort: 'teruggave', van: 'RTG Vonk', over: codenaamVan(p.wie), at: nu(), status: 'open',
        reden: 'Teruggave loopt vast: ' + [!p.terug.rtg && eur(RTG_CENTEN) + ' van RTG', !p.terug.zaak && eur(REST) + ' van ' + (plan.naam || p.zaak)]
          .filter(Boolean).join(' en ') + ' staat nog open.' });
    }
    if (uit.nieuw.length) v.meldingen = lijst.slice(0, 500);
    if (m && m.sluit && (m.tafelbeurt || 0) === plan.ronde && !m.betaald[m.a] && !m.betaald[m.b]) {
      kiesOpnieuw(m);
      if (plan.code === 'TABLE_NOT_AVAILABLE') uit.plekken = m.halfweg.opties.length;
    }
    return uit;
  }

  return { sluit, heelTerug, halfTerug };
};
Object.assign(module.exports, { vonkSleutel, beurtVan, refVan, geenTafel, vastgelopen });
