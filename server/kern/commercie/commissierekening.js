/* DE COMMISSIE PER VERKOOP: vaststellen, inhouden en bij terugbetaling teruggeven.

   Het percentage komt uit ./commissiematrix.js, de afspraak uit
   ./verkoopafspraak.js, het oordeel per verkoop uit ./commissiebeoordeling.js. Hier
   komt de verkoop erbij: een bestelling, rit of boeking via RTG, of een reis van een
   ander reisbureau (./reisverkopen.js), een hotelkamer of RTG Eten (./huisverkopen.js). De uitkomst staat als `verkoopcommissie` op die
   verkoop zelf, zodat het geld en de regel op de afrekening een bron delen.

   PAS NA LEVERING EN BETALING. Een aanvraag, een reservering of een betaalde maar
   nog niet geleverde bestelling kost de zaak niets.

   WELKE VERKOPEN NIET. Deurverkoop en de eigen kassa: die lopen niet via RTG.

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
const { prijsverschilCenten } = require('./prijsverschil');
const maakBeoordeling = require('./commissiebeoordeling');
const { TOTAAL } = maakBeoordeling;

const KAS = 'rtg:commissie';
const GELEVERD = {
  bestelling: ['geserveerd', 'bezorgd', 'opgehaald'],
  rit: ['afgerond', 'gearriveerd'],
  boeking: ['afgerond'],
  verblijf: ['uitgecheckt'],
  reis: ['geleverd']
};
const WACHT = ['open', 'uit-te-zoeken'];

function maakCommissierekening({ verkopen, save, afspraken, zaakMet, btwTarief, boekAsync, boekBekend, rekPartner, nu }) {
  const tijd = nu || klok.nu;

  const beoordeelVerkoop = maakBeoordeling({ afspraken, zaakMet, btwTarief });
  const boekregel = (v, centen) => ({ van: rekPartner(v.supplierCode), naar: KAS, centen,
    soort: 'verkoopcommissie', oms: 'RTG-commissie ' + v.ref, ref: v.ref,
    economischeSleutel: maakSleutel('pay-handeling', ['verkoopcommissie', v.ref]) });
  const probeer = async (fn, regel) => { try { return await fn(regel); } catch (e) { return { error: String((e && e.message) || e) }; } };
  const geboekt = (c, r) => Object.assign(c, { status: 'verrekend', verrekendOp: tijd(),
    boekingRef: (r.boeking || {}).id || null, laatsteFout: null });

  /* Het deel dat bij een terugbetaling hoort; een volledige sluit op de cent. Een betaald
     prijsverschil (./prijsverrekening.js) is ook een terugbetaling en telt erbij op. */
  function terugDoel(soort, v) {
    const heel = naarCenten(v[TOTAAL[soort]]) || 0;
    const terug = !v.refunded ? 0 : v.terugbetaling ? (naarCenten(v.terugbetaling.bedrag) || 0) : heel;
    const c = v.verkoopcommissie, verschil = c.verkoopCenten > 0 ? prijsverschilCenten(v) / c.verkoopCenten : 0;
    const deel = heel > 0 ? Math.min(1, Math.max(0, terug) / heel + verschil) : 1;
    /* Eerst het totaal, dan de btw daarin: zo verdeelt de creditnota het ook. */
    const inhoudingCenten = Math.round(c.inhoudingCenten * deel);
    const btwCenten = c.inhoudingCenten ? Math.round(c.btwCenten * inhoudingCenten / c.inhoudingCenten) : 0;
    return { commissieCenten: inhoudingCenten - btwCenten, btwCenten, inhoudingCenten };
  }

  async function terugboeken(soort, v, uit) {
    const c = v.verkoopcommissie;
    if (c.status !== 'verrekend') {
      /* Een eerdere poging kan toch geboekt zijn: eerst vragen, dan pas vervallen. */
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
     lid, of rekenen we deze verkoop niet aan? */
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
    for (const a of afspraken.alleAfspraken()) { let teVeel = Infinity; for (const { soort, v } of verkopen(a.code)) {
      if (werk >= maxPerRonde) break;
      let c = v.verkoopcommissie;
      if (v.refunded) { if (c && c.status !== 'geen' && c.status !== 'vervallen') { werk++; await terugboeken(soort, v, uit); } continue; }
      if (c && c.status === 'verrekend' && prijsverschilCenten(v)) await terugboeken(soort, v, uit);
      if (!v.paid || !GELEVERD[soort].includes(v.status)) continue;
      if (c && !WACHT.includes(c.status)) continue;
      if (!c || c.status === 'uit-te-zoeken') {
        const nieuw = beoordeelVerkoop(soort, v);
        if (!nieuw) continue;
        if (!c) uit.vastgesteld++;
        c = v.verkoopcommissie = { ...nieuw, at: (c && c.at) || tijd(), ...(c && c.besluit ? { besluit: c.besluit } : {}) };
      }
      /* Te weinig saldo voor een kleiner bedrag: een groter lukt deze ronde ook niet. Zo houdt een
         zaak zonder saldo de ronde niet vol voor de andere zaken. */
      if (c.status !== 'open' || c.inhoudingCenten >= teVeel) continue;
      c.pogingOp = tijd();
      const r = await probeer(boekAsync, boekregel(v, c.inhoudingCenten));
      if (r && !r.error) { geboekt(c, r); werk++; uit.gelukt++; uit.centen += c.inhoudingCenten;
        if (prijsverschilCenten(v)) await terugboeken(soort, v, uit); }
      else { c.laatsteFout = String((r && r.error) || 'onbekend').slice(0, 200); uit.mislukt++; teVeel = c.inhoudingCenten; }
    } }
    save();
    return uit;
  }

  /* Wat betekent deze reis voor de commissie van het bureau? Voor de afrekening van de
     reis zelf; de vastgestelde stand gaat voor een verse berekening. */
  function reisCommissie(code, ref) {
    const rij = verkopen(code).find(x => x.soort === 'reis' && x.v.ref === ref);
    if (!rij) return null;
    const c = rij.v.verkoopcommissie;
    if (c) return { ...c, vastgesteld: true };
    const nu = beoordeelVerkoop('reis', rij.v);
    return nu && { ...nu, vastgesteld: false };
  }

  const rekening = { reisCommissie, beoordeelVerkoop, beslisCommissie, verrekenCommissie };
  /* `wachtOp` komt er later bij (./commissiefactuur.js), dus hij wordt bij het lezen gevraagd. */
  return Object.assign(rekening, require('./commissieoverzicht')({ afspraken, verkopen, tijd,
    wachtOp: code => (rekening.wachtOp ? rekening.wachtOp(code) : null) }));
}

module.exports = { maakCommissierekening, KAS };
