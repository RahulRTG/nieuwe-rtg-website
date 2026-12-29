/* DE COMMISSIE PER VERKOOP: vaststellen, inhouden en bij terugbetaling teruggeven.

   Het percentage komt uit ./commissiematrix.js, de afspraak uit
   ./verkoopafspraak.js. Hier komt de verkoop erbij: een bestelling, een rit of een
   boeking die via RTG is gedaan. De uitkomst staat als `verkoopcommissie` op die
   verkoop zelf, zodat het geld en de regel op de afrekening een bron delen.

   PAS NA LEVERING EN BETALING. Een aanvraag, een reservering of een betaalde maar
   nog niet geleverde bestelling kost de zaak niets.

   WELKE VERKOPEN NIET. Deurverkoop en de eigen kassa dragen geen lid en vallen
   weg: de afspraak gaat over verkopen via RTG en niet over de hele omzet.

   DE STANDEN
     geen          vastgesteld op 0 procent; er valt niets in te houden
     open          vastgesteld, nog niet geboekt (te weinig saldo bijvoorbeeld)
     verrekend     ingehouden
     uit-te-zoeken pas, abonnement of btw onbekend; een mens beslist, wij gokken niet
     vervallen     terugbetaald voordat er iets was ingehouden

   TERUG IS EEN TWEEDE BOEKING. De eerste blijft staan. Wat er terug moet, is het
   deel van de oorspronkelijke bedragen dat bij de terugbetaling hoort, min wat al
   terug is; zo kan het totaal nooit boven het origineel komen. */
'use strict';
const klok = require('../../lib/klok');
const { maakSleutel } = require('../../db/economische-identiteit');
const { naarCenten } = require('../geld/eenheid');
const matrix = require('./commissiematrix');

const KAS = 'rtg:commissie';
const GELEVERD = {
  bestelling: ['geserveerd', 'bezorgd', 'opgehaald'],
  rit: ['afgerond', 'gearriveerd'],
  boeking: ['afgerond']
};
const COLLECTIE = { bestelling: 'orders', rit: 'rides', boeking: 'boekingen' };
const TOTAAL = { bestelling: 'total', rit: 'quote', boeking: 'price' };
const WACHT = ['open', 'uit-te-zoeken'];

function maakCommissierekening({ db, save, afspraken, zaakMet, btwTarief, boekAsync, boekBekend, rekPartner, nu }) {
  const tijd = nu || klok.nu;

  function verkopen(code) {
    const uit = [];
    for (const [soort, naam] of Object.entries(COLLECTIE))
      for (const v of (db.data[naam] || []))
        if (v && v.supplierCode === code && v.customerKey && !v.deur) uit.push({ soort, v });
    return uit;
  }

  function regelsVan(soort, v) {
    const zaak = zaakMet(v.supplierCode), op = v.paidAt || v.at;
    if (!zaak) return [];
    if (soort !== 'bestelling')
      return [{ euro: Number(v[TOTAAL[soort]]) || 0, tarief: btwTarief(zaak, soort, null, op) }];
    return (v.items || []).map(r => ({ euro: Math.round((r.price || 0) * (r.qty || 1) * 100) / 100,
      tarief: btwTarief(zaak, soort, r, op) }));
  }

  /* Wat kost deze verkoop? Leest alleen. null = er geldt geen commissieafspraak. */
  function beoordeelVerkoop(soort, v) {
    const regime = afspraken.opMoment(v.supplierCode, v.at);
    if (!regime) return null;
    const koper = v.koperOnbekend ? (v.koperBesluit || null) : matrix.koperVan(v.customerTier);
    const regels = regelsVan(soort, v), pct = matrix.pctVoor(regime.verkoper, koper);
    const basis = { versie: regime.versie, verkoper: regime.verkoper, koper, pct,
      verkoopCenten: regels.reduce((s, r) => s + (naarCenten(r.euro) || 0), 0) };
    if (pct == null) return { ...basis, status: 'uit-te-zoeken',
      reden: koper ? 'Het abonnement van de zaak was op dat moment niet vastgelegd.' : 'De pas van de koper was op dat moment niet te bevestigen.' };
    if (!regels.length || regels.some(r => !Number.isFinite(r.tarief)))
      return { ...basis, status: 'uit-te-zoeken', reden: 'Het btw-tarief van deze verkoop is niet bekend.' };
    const grondslagCenten = matrix.grondslag(regels);
    const som = matrix.bereken(grondslagCenten, pct, regime.btwProfiel);
    if (!som) return { ...basis, grondslagCenten, status: 'uit-te-zoeken',
      reden: 'De btw op de dienst van RTG aan deze zaak is nog niet vastgesteld.' };
    return { ...basis, grondslagCenten, btwProfiel: regime.btwProfiel, ...som,
      status: som.inhoudingCenten ? 'open' : 'geen' };
  }

  const boekregel = (v, centen) => ({ van: rekPartner(v.supplierCode), naar: KAS, centen,
    soort: 'verkoopcommissie', oms: 'RTG-commissie ' + v.ref, ref: v.ref,
    economischeSleutel: maakSleutel('pay-handeling', ['verkoopcommissie', v.ref]) });
  const probeer = async (fn, regel) => { try { return await fn(regel); } catch (e) { return { error: String((e && e.message) || e) }; } };
  const geboekt = (c, r) => Object.assign(c, { status: 'verrekend', verrekendOp: tijd(),
    boekingRef: (r.boeking || {}).id || null, laatsteFout: null });

  /* Het deel dat bij een terugbetaling hoort; een volledige sluit op de cent. */
  function terugDoel(soort, v) {
    const heel = naarCenten(v[TOTAAL[soort]]) || 0;
    const terug = v.terugbetaling ? (naarCenten(v.terugbetaling.bedrag) || 0) : heel;
    const deel = heel > 0 ? Math.min(1, Math.max(0, terug) / heel) : 1, c = v.verkoopcommissie;
    const commissieCenten = Math.round(c.commissieCenten * deel), btwCenten = Math.round(c.btwCenten * deel);
    return { commissieCenten, btwCenten, inhoudingCenten: commissieCenten + btwCenten };
  }

  async function terugboeken(soort, v, uit) {
    const c = v.verkoopcommissie;
    if (c.status !== 'verrekend') {
      /* Een eerdere poging kan bij het grootboek zijn aangekomen terwijl het stempel
         verloren ging. Eerst vragen, dan pas laten vervallen. */
      const al = c.pogingOp && c.inhoudingCenten > 0 ? await probeer(boekBekend, boekregel(v, c.inhoudingCenten)) : null;
      if (al && al.ok) geboekt(c, al);
      else if (al && al.status !== 404) { c.laatsteFout = String(al.error || 'onbekend').slice(0, 200); uit.mislukt++; return; }
      else { Object.assign(c, { status: 'vervallen', laatsteFout: null }); return; }
    }
    const doel = terugDoel(soort, v), al = c.terug || { commissieCenten: 0, btwCenten: 0, inhoudingCenten: 0 };
    const nog = doel.inhoudingCenten - al.inhoudingCenten;
    if (nog <= 0) return;
    const r = await probeer(boekAsync, { van: KAS, naar: rekPartner(v.supplierCode), centen: nog,
      soort: 'verkoopcommissie-terug', oms: 'RTG-commissie terug ' + v.ref, ref: v.ref,
      economischeSleutel: maakSleutel('pay-handeling', ['verkoopcommissie-terug', v.ref, String(doel.inhoudingCenten)]) });
    if (r && !r.error) { c.terug = { ...doel, op: tijd(), boekingRef: (r.boeking || {}).id || null }; c.laatsteFout = null;
      uit.terug++; uit.terugCenten += nog; }
    else { c.laatsteFout = String((r && r.error) || 'onbekend').slice(0, 200); uit.mislukt++; }
  }

  /* Een mens beslist over wat wij niet weten: was de koper een gratis of een betaald
     lid, of rekenen we deze verkoop niet aan? Alleen op een verkoop die daarop wacht. */
  function beslisCommissie({ code, ref, besluit, door }) {
    const rij = verkopen(String(code || '').toUpperCase()).find(x => x.v.ref === ref);
    const c = rij && rij.v.verkoopcommissie;
    if (!c) return { status: 404, error: 'Deze verkoop staat niet op de lijst.' };
    if (c.status !== 'uit-te-zoeken') return { status: 409, error: 'Over deze verkoop is al besloten.' };
    if (!['gratis', 'betaald', 'niet-aanrekenen'].includes(besluit)) return { status: 400, error: 'Kies een besluit.' };
    if (!door) return { status: 403, error: 'Een besluit hoort een naam te dragen.' };
    const spoor = { besluit, door: String(door).slice(0, 80), op: tijd() };
    if (besluit === 'niet-aanrekenen') {
      rij.v.verkoopcommissie = { ...c, status: 'geen', commissieCenten: 0, btwCenten: 0, inhoudingCenten: 0, besluit: spoor };
    } else {
      if (c.koper) return { status: 409, error: 'De pas van de koper is bekend; hier ontbreekt iets anders.' };
      rij.v.koperBesluit = besluit;
      rij.v.verkoopcommissie = { ...beoordeelVerkoop(rij.soort, rij.v), at: c.at, besluit: spoor };
    }
    save();
    return { status: 200, ok: true, ref, stand: rij.v.verkoopcommissie.status };
  }

  async function verrekenCommissie({ maxPerRonde = 200 } = {}) {
    if (typeof boekAsync !== 'function') return { ok: false, error: 'geen boekfunctie' };
    afspraken.peilAlle();
    const uit = { ok: true, vastgesteld: 0, gelukt: 0, mislukt: 0, centen: 0, terug: 0, terugCenten: 0 };
    let werk = 0;
    for (const a of afspraken.alleAfspraken()) for (const { soort, v } of verkopen(a.code)) {
      if (werk >= maxPerRonde) break;
      let c = v.verkoopcommissie;
      if (v.refunded) { if (c && c.status !== 'geen' && c.status !== 'vervallen') { werk++; await terugboeken(soort, v, uit); } continue; }
      if (!v.paid || !GELEVERD[soort].includes(v.status)) continue;
      if (c && !WACHT.includes(c.status)) continue;
      if (!c || c.status === 'uit-te-zoeken') {
        const nieuw = beoordeelVerkoop(soort, v);
        if (!nieuw) continue;
        if (!c) uit.vastgesteld++;
        c = v.verkoopcommissie = { ...nieuw, at: (c && c.at) || tijd(), ...(c && c.besluit ? { besluit: c.besluit } : {}) };
      }
      if (c.status !== 'open') continue;
      werk++;
      c.pogingOp = tijd();
      const r = await probeer(boekAsync, boekregel(v, c.inhoudingCenten));
      if (r && !r.error) { geboekt(c, r); uit.gelukt++; uit.centen += c.inhoudingCenten; }
      else { c.laatsteFout = String((r && r.error) || 'onbekend').slice(0, 200); uit.mislukt++; }
    }
    save();
    return uit;
  }

  const { commissieMaand, commissieOpen } = require('./commissieoverzicht')({ afspraken, verkopen, tijd });
  return { beoordeelVerkoop, beslisCommissie, verrekenCommissie, commissieMaand, commissieOpen };
}

module.exports = { maakCommissierekening, KAS };
