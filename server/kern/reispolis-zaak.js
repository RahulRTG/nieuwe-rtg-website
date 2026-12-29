/* Reispolis (deelmodule): DE KANT VAN DE VERZEKERAAR. Uitnodigen, de vragen van
   gekoppelde leden zien en antwoorden. Alles op codenaam; elke functie kijkt
   alleen naar polissen en vragen van de eigen code. Een mens antwoordt, en een
   afwijzing heeft altijd een reden (zie ./reispolis.js).

   ANTWOORDEN OP EEN OUDE PRIJS KAN NIET. Bij een antwoord rekent RTG de vluchten
   uit de vraag opnieuw uit. Klopt een bedrag niet meer, dan vervalt de vraag en
   krijgt het lid bericht dat hij hem opnieuw kan stellen. */
'use strict';

const MAX_BEDRAG = 5000000;   // centen: 50.000 euro per vraag
const MAX_POLISSEN = 20;

module.exports = ({ kern, schoon, keyVanCodenaam, meldLid, DELEN, id, nu, isDag, inEenStap, alle, naam, standVan, vraagBeeld, nieuwste, anders, kostenNu }) => {
  const vindVraag = (code, vid) => { for (const [key, d] of alle()) { const v = d.vragen.find(x => x.id === vid && x.code === code); if (v) return { key, v }; } return null; };
  /* De sleutels van de order en de vluchten zijn van RTG en van het lid; hier
     volstaat een volgnummer. */
  function beeld(v, o) {
    const { orderId, opties, ...rest } = vraagBeeld(v, o);
    return Object.assign(rest, { codenaam: v.codenaam, van: v.van, opties: opties.map(({ id: vlucht, ...x }, i) => Object.assign({ nr: i + 1 }, x)) });
  }

  async function overzicht(code) {
    const vragen = [], polissen = [];
    for (const [key, d] of alle()) {
      for (const p of d.polissen) if (p.code === code) polissen.push({ id: p.id, codenaam: p.codenaam, van: p.van, tot: p.tot, status: p.status });
      const mijne = nieuwste(d.vragen.filter(v => v.code === code && v.stand !== 'ingetrokken')).slice(0, 10);
      if (!mijne.length) continue;
      const orders = (await kern.lucht.mijnOrders(key, true)).orders;
      for (const v of mijne) vragen.push(beeld(v, orders.find(o => o.id === v.orderId)));
    }
    /* Wie het langst op een antwoord wacht staat bovenaan; daarna de nieuwste. */
    vragen.sort((a, b) => (b.stand === 'open') - (a.stand === 'open') || (a.stand === 'open' ? 1 : -1) * a.at.localeCompare(b.at));
    const klaar = vragen.filter(v => v.stand === 'gekozen');
    return { ok: true, polissen: polissen.slice(0, 60), vragen: vragen.slice(0, 40), kpi: { gekoppeld: polissen.filter(p => p.status === 'gekoppeld').length,
      open: vragen.filter(v => v.stand === 'open').length, opgelost: klaar.length, toegezegd: klaar.reduce((n, v) => n + v.opties.filter(x => x.gekozen).reduce((m, x) => m + x.vergoed, 0), 0) } };
  }
  async function nodigUit(code, b, wie) {
    const codenaam = schoon(b.codenaam, 60), vandaag = nu().slice(0, 10);
    if (!codenaam) return { status: 400, error: 'Voor welke codenaam is deze polis?' };
    if (!isDag(b.van) || !isDag(b.tot) || b.tot < b.van || b.tot < vandaag) return { status: 400, error: 'Geef een geldige begin- en einddatum.' };
    let lid = null; try { lid = await keyVanCodenaam(codenaam); } catch (e) { lid = null; }
    if (!lid || !lid.key) return { status: 404, error: 'Geen lid gevonden met die codenaam.' };
    const p = { id: id('rp'), code, codenaam, van: b.van, tot: b.tot, status: 'uitgenodigd', door: schoon(wie, 60) || 'medewerker', at: nu() };
    const r = await inEenStap(lid.key, d => {
      if (require('./lidweg')(kern.accounts)(lid.key)) return { status: 404, error: 'Geen lid gevonden met die codenaam.' };
      if (d.polissen.some(x => x.code === code && ['uitgenodigd', 'gekoppeld'].includes(x.status) && x.van <= p.tot && p.van <= x.tot)) return { status: 409, error: 'Voor dit lid loopt in deze dagen al een polis of uitnodiging.' };
      /* Een volle lijst maakt plaats door wat voorbij is; nooit door een koppeling,
         want die moet het lid zelf kunnen intrekken. */
      if (d.polissen.length >= MAX_POLISSEN) {
        const i = d.polissen.findLastIndex(x => x.status === 'losgekoppeld' || (x.status === 'uitgenodigd' && x.tot < vandaag));
        if (i < 0) return { status: 409, error: 'Dit lid kan nu geen nieuwe uitnodiging krijgen.' };
        d.polissen.splice(i, 1);
      }
      d.polissen.unshift(p);
      return { ok: true };
    });
    if (r.error) return r;
    await meldLid(lid.key, naam(code), 'Wil uw reisverzekering koppelen. Bekijk het bij Mijn reizen; zonder uw ja gebeurt er niets.');
    return { ok: true, polis: { id: p.id, codenaam, van: p.van, tot: p.tot, status: p.status } };
  }
  /* Een vlucht die nu niet te kiezen is, of een post die nu niet te lezen is,
     zegt niets over het bedrag; die houden het antwoord niet tegen. */
  async function veranderd(key, v) {
    for (const x of v.opties) { const n = await kostenNu(key, v.orderId, x.id, x.richting); if (n && anders(x, n.kosten)) return true; }
    return false;
  }
  async function antwoord(code, b, wie) {
    const r = vindVraag(code, String(b.id || ''));
    if (!r || r.v.stand === 'ingetrokken') return { status: 404, error: 'Vraag niet gevonden.' };
    const dekt = Object.fromEntries(DELEN.map(d => [d, !!(b.dekt && b.dekt[d] === true)])), iets = DELEN.some(d => dekt[d]);
    const max = Number(b.max), toelichting = schoon(b.toelichting, 240), rechtstreeks = iets && b.rechtstreeks === true;
    /* Lag zijn antwoord al vast en kwam alleen het bericht daarvan niet door, dan stuurt de
       medewerker hetzelfde nog eens. Dat is geen tweede antwoord; iets anders sturen kan niet. */
    const inhoud = a => JSON.stringify([DELEN.map(d => a.dekt[d]), a.max, a.rechtstreeks, a.toelichting]);
    if (r.v.antwoord && inhoud(r.v.antwoord) === inhoud({ dekt, max: iets ? max : 0, rechtstreeks, toelichting })) return { ok: true, herhaald: true };
    const dicht = { status: 409, error: 'Deze vraag is al beantwoord of niet meer actueel.' };
    if (standVan(r.v, (await kern.lucht.mijnOrders(r.key, true)).orders.find(o => o.id === r.v.orderId)) !== 'open') return dicht;
    if (iets && (!Number.isInteger(max) || max < 1 || max > MAX_BEDRAG)) return { status: 400, error: 'Geef het hoogste bedrag dat u vergoedt.' };
    if (!toelichting) return { status: 400, error: iets ? 'Leg kort uit wat gedekt is; het lid leest dit.' : 'Afwijzen kan alleen met een reden; het lid leest die.' };
    const oud = await veranderd(r.key, r.v);
    const uit = await inEenStap(r.key, d => {
      const v = d.vragen.find(x => x.id === r.v.id && x.code === code);
      if (!v || v.stand !== 'open') return dicht;   // een collega was net eerder, of het lid heeft losgekoppeld
      if (oud) { v.stand = 'vervallen'; return { ok: true }; }
      v.antwoord = { dekt, max: iets ? max : 0, rechtstreeks, toelichting, door: schoon(wie, 60) || 'medewerker', at: nu() };
      v.stand = 'antwoord';
      return { ok: true };
    });
    if (uit.error) return uit;
    await meldLid(r.key, naam(code), oud ? 'Kon niet antwoorden: de prijzen zijn veranderd. Vraag het opnieuw bij Mijn reizen.' : 'Heeft geantwoord op uw vraag over de andere vlucht.');
    return oud ? { status: 409, error: 'De prijzen zijn veranderd sinds deze vraag. Het lid krijgt bericht om de vraag opnieuw te stellen.' } : { ok: true };
  }
  return { overzicht, nodigUit, antwoord };
};
