/* Reispolis (deelmodule): DE KANT VAN DE VERZEKERAAR. Uitnodigen, de vragen van
   gekoppelde leden zien en antwoorden. Alles op codenaam; elke functie kijkt
   alleen naar polissen en vragen van de eigen code. Een mens antwoordt, en een
   afwijzing heeft altijd een reden (zie ./reispolis.js). */
'use strict';

const MAX_BEDRAG = 5000000;   // centen: 50.000 euro per vraag

module.exports = ({ kern, save, schoon, keyVanCodenaam, notify, DELEN, id, nu, isDag, lees, schrijf, alle, naam, orderVan, standVan, vraagBeeld }) => {
  const vindVraag = (code, vid) => { for (const [key, d] of alle()) { const v = d.vragen.find(x => x.id === vid && x.code === code); if (v) return { key, v }; } return null; };

  async function overzicht(code) {
    const vragen = [], polissen = [];
    for (const [key, d] of alle()) {
      for (const p of d.polissen) if (p.code === code) polissen.push({ id: p.id, codenaam: p.codenaam, van: p.van, tot: p.tot, status: p.status });
      const mijne = d.vragen.filter(v => v.code === code && v.stand !== 'ingetrokken').slice(0, 10);
      if (!mijne.length) continue;
      const orders = (await kern.lucht.mijnOrders(key, true)).orders;
      for (const v of mijne) vragen.push(Object.assign({ codenaam: v.codenaam, van: v.van }, vraagBeeld(v, orders.find(o => o.id === v.orderId))));
    }
    vragen.sort((a, b) => (a.stand === 'open' ? 0 : 1) - (b.stand === 'open' ? 0 : 1) || b.at.localeCompare(a.at));
    const klaar = vragen.filter(v => v.stand === 'gekozen');
    return { ok: true, polissen: polissen.slice(0, 60), vragen: vragen.slice(0, 40), kpi: { gekoppeld: polissen.filter(p => p.status === 'gekoppeld').length,
      open: vragen.filter(v => v.stand === 'open').length, opgelost: klaar.length, toegezegd: klaar.reduce((n, v) => n + v.opties.filter(x => x.gekozen).reduce((m, x) => m + x.vergoed, 0), 0) } };
  }
  async function nodigUit(code, b, wie) {
    const codenaam = schoon(b.codenaam, 60);
    if (!codenaam) return { status: 400, error: 'Voor welke codenaam is deze polis?' };
    if (!isDag(b.van) || !isDag(b.tot) || b.tot < b.van || b.tot < nu().slice(0, 10)) return { status: 400, error: 'Geef een geldige begin- en einddatum.' };
    let lid = null; try { lid = await keyVanCodenaam(codenaam); } catch (e) { lid = null; }
    if (!lid || !lid.key) return { status: 404, error: 'Geen lid gevonden met die codenaam.' };
    if (lees(lid.key).polissen.some(p => p.code === code && ['uitgenodigd', 'gekoppeld'].includes(p.status))) return { status: 409, error: 'Voor dit lid loopt al een polis of uitnodiging.' };
    const p = { id: id('rp'), code, codenaam, van: b.van, tot: b.tot, status: 'uitgenodigd', door: schoon(wie, 60) || 'medewerker', at: nu() };
    const d = schrijf(lid.key); d.polissen.unshift(p); d.polissen.length = Math.min(d.polissen.length, 20); save();
    notify(lid.key, { icon: 'polis', title: naam(code), body: 'Wil uw reisverzekering koppelen. Bekijk het bij Mijn reizen; zonder uw ja gebeurt er niets.', scope: 'orders' });
    return { ok: true, polis: { id: p.id, codenaam, van: p.van, tot: p.tot, status: p.status } };
  }
  async function antwoord(code, b, wie) {
    const r = vindVraag(code, String(b.id || ''));
    if (!r || r.v.stand === 'ingetrokken') return { status: 404, error: 'Vraag niet gevonden.' };
    if (standVan(r.v, await orderVan(r.key, r.v.orderId)) !== 'open') return { status: 409, error: 'Deze vraag is al beantwoord of niet meer actueel.' };
    const dekt = Object.fromEntries(DELEN.map(d => [d, !!(b.dekt && b.dekt[d] === true)])), iets = DELEN.some(d => dekt[d]);
    const max = Number(b.max), toelichting = schoon(b.toelichting, 240);
    if (iets && (!Number.isInteger(max) || max < 1 || max > MAX_BEDRAG)) return { status: 400, error: 'Geef het hoogste bedrag dat u vergoedt.' };
    if (!toelichting) return { status: 400, error: iets ? 'Leg kort uit wat gedekt is; het lid leest dit.' : 'Afwijzen kan alleen met een reden; het lid leest die.' };
    r.v.antwoord = { dekt, max: iets ? max : 0, rechtstreeks: iets && b.rechtstreeks === true, toelichting, door: schoon(wie, 60) || 'medewerker', at: nu() };
    r.v.stand = 'antwoord'; save();
    notify(r.key, { icon: 'polis', title: naam(code), body: 'Heeft geantwoord op uw vraag over de andere vlucht.', scope: 'orders' });
    return { ok: true };
  }
  return { overzicht, nodigUit, antwoord };
};
