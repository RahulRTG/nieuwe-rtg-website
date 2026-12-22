/* DE REISVERZEKERAAR DENKT MEE TIJDENS DE VERSTORING, en niet pas achteraf.

   WIE BESLIST. De verzekeraar, en daar een mens. RTG rekent uit wat elke andere
   vlucht extra kost en legt dat voor; wat gedekt is, tot welk bedrag en of de
   verzekeraar rechtstreeks betaalt, vult RTG nooit zelf in. Een afwijzing zonder
   reden bestaat niet.

   TWEE KEER TOESTEMMING. Eerst koppelt het lid de polis (de verzekeraar nodigt
   uit, het lid zegt ja). Daarna gaat er per vraag een kleine lijst mee, en die
   ziet het lid vooraf: data, bedragen per soort en of de vlucht is geschrapt.
   Geen namen van hotels of zaken, geen notities, geen adres. Ontkoppelen kan
   altijd, ook in het Consent Center, en haalt de gestuurde lijsten weg.

   ER BEWEEGT GEEN GELD. "Rechtstreeks betalen" is een toezegging die RTG
   opschrijft en laat zien; betalen is niet aangesloten.

   EEN ANTWOORD HOORT BIJ EEN VERSIE VAN DE ORDER. Verandert de reis, dan is het
   antwoord oud, behalve als het lid precies een van de voorgelegde vluchten
   koos. Opslag per lid in `reispolis`, zodat vergeten alles meeneemt. */
'use strict';

const { reisnummerVan } = require('./reisoverzicht');
const DELEN = ['vlucht', 'rit', 'verblijf'];
const MAX_VRAGEN = 40;
const isDag = d => /^\d{4}-\d{2}-\d{2}$/.test(String(d || '')) && !Number.isNaN(Date.parse(d));
const plus = n => Math.max(0, Math.round(Number(n) || 0));

/* Puur: wat betaalt de verzekeraar bij deze vlucht, en wat het lid zelf? */
function verdeel(optie, a) {
  const gedekt = DELEN.reduce((n, d) => n + (a.dekt[d] ? optie.kosten[d] : 0), 0);
  const vergoed = Math.min(gedekt, a.max);
  return { vergoed, zelf: optie.totaal - vergoed };
}

function maakReispolis({ kern, db, save, crypto, schoon, keyVanCodenaam, notify, notifySupplier }) {
  const eigen = require('./eigencollectie')({ db, domein: 'kern/reispolis', bezit: { reispolis: 'kaart' } });
  const nu = () => new Date().toISOString(), id = p => p + '_' + crypto.randomBytes(8).toString('hex');
  const LEEG = () => ({ polissen: [], vragen: [] });
  const lees = key => eigen.kijk('reispolis')[key] || LEEG();
  const schrijf = key => { const k = eigen.bak('reispolis'); return k[key] || (k[key] = LEEG()); };
  const alle = () => Object.entries(eigen.kijk('reispolis'));
  const naam = code => ((db.data.suppliers || []).find(s => s.code === code) || {}).name || 'Uw verzekeraar';

  /* ---- wat het lid ziet ---- */
  const orderVan = async (key, oid) => (await kern.lucht.mijnOrders(key)).orders.find(o => o.id === oid) || null;
  function standVan(v, o) {
    if (['open', 'antwoord'].includes(v.stand) === false) return v.stand;
    if (!o || o.status === 'geannuleerd') return 'vervallen';
    if (o.versie === v.versie) return v.stand;
    return v.stand === 'antwoord' && o.versie === v.versie + 1 && v.opties.some(x => gekozen(o, x.id)) ? 'gekozen' : 'vervallen';
  }
  function vraagBeeld(v, o) {
    const stand = standVan(v, o), a = v.antwoord;
    const opties = v.opties.map(x => Object.assign({}, x, a ? verdeel(x, a) : {}, stand === 'gekozen' && gekozen(o, x.id) ? { gekozen: true } : {}));
    return { id: v.id, reisnummer: reisnummerVan(v.orderId), orderId: v.orderId, verzekeraar: naam(v.code), stand, at: v.at, geschrapt: v.geschrapt, reden: v.reden || (v.geschrapt ? 'geschrapt' : 'eigen-wens'), waarde: v.waarde, opties,
      antwoord: a ? { dekt: a.dekt, max: a.max, rechtstreeks: a.rechtstreeks, toelichting: a.toelichting, at: a.at } : null };
  }
  async function mijn(key) {
    const d = lees(key), orders = d.vragen.length ? (await kern.lucht.mijnOrders(key, true)).orders : [];
    return { ok: true, polissen: d.polissen.map(p => ({ id: p.id, verzekeraar: naam(p.code), van: p.van, tot: p.tot, status: p.status })),
      vragen: d.vragen.map(v => vraagBeeld(v, orders.find(o => o.id === v.orderId))) };
  }
  const gekozen = (o, id) => o.vlucht.id === id || !!(o.terug && o.terug.id === id);
  const polisOp = (key, datum) => lees(key).polissen.find(p => p.status === 'gekoppeld' && p.van <= datum && datum <= p.tot) || null;
  /* Voor het gevolgenoverzicht (kern/luchthaven/gevolgen.js): wat zegt de
     verzekeraar over precies deze vlucht? */
  function voorReis(key, orderId, versie, vluchtId, datum) {
    const d = lees(key), lopend = d.vragen.find(x => x.orderId === orderId && x.versie === versie && ['open', 'antwoord'].includes(x.stand));
    const p = (lopend && d.polissen.find(x => x.code === lopend.code && x.status === 'gekoppeld')) || polisOp(key, datum); if (!p) return null;
    const v = d.vragen.find(x => x.orderId === orderId && x.code === p.code && x.versie === versie && ['open', 'antwoord'].includes(x.stand));
    const o = v && v.opties.find(x => x.id === vluchtId);
    return { verzekeraar: naam(p.code), stand: !v ? 'niet-gevraagd' : v.stand, uitkomst: v && v.antwoord && o ? Object.assign({ totaal: o.totaal, rechtstreeks: v.antwoord.rechtstreeks }, verdeel(o, v.antwoord)) : null };
  }

  function koppel(key, b) {
    const p = lees(key).polissen.find(x => x.id === String(b.id || ''));
    if (!p) return { status: 404, error: 'Polis niet gevonden.' };
    const wil = b.ja === true ? 'gekoppeld' : 'losgekoppeld';
    if (p.status === wil) return { ok: true, status: 200, stand: wil };
    if (wil === 'gekoppeld' && p.status !== 'uitgenodigd') return { status: 409, error: 'Vraag de verzekeraar om een nieuwe uitnodiging.' };
    p.status = wil; p.gekoppeldAt = wil === 'gekoppeld' ? nu() : p.gekoppeldAt;
    if (wil === 'losgekoppeld') for (const v of lees(key).vragen.filter(x => x.code === p.code)) Object.assign(v, { stand: 'ingetrokken', opties: [], waarde: 0, antwoord: null });
    save();
    notifySupplier(p.code, { icon: 'polis', title: 'Reispolis', body: p.codenaam + (wil === 'gekoppeld' ? ' heeft de polis gekoppeld.' : ' heeft de polis losgekoppeld.') });
    return { ok: true, stand: wil };
  }

  /* Wat gaat er mee? Elke andere vlucht die er nu is, met de extra kosten per
     soort, uit hetzelfde voorstel dat het lid zelf te zien krijgt. */
  async function lijstVoor(sess, o) {
    const opties = [];
    for (const [a, richting] of o.alternatieven.map(x => [x, 'heen']).concat((o.terugAlternatieven || []).map(x => [x, 'terug']))) {
      const r = await kern.lucht.orderVoorstel(sess, o.id, { soort: 'verplaats', vluchtId: a.id, richting });
      if (r.error) continue;
      const g = r.voorstel.gevolgen, kosten = { vlucht: plus(r.voorstel.verschil), rit: plus(g.bijkomend),
        verblijf: g.regels.filter(x => x.soort === 'verblijf' && x.vervang).reduce((n, x) => n + plus(x.vervang.totaal - x.vervang.was), 0) };
      const n = a.nieuw || a;   // het eerste stuk dat anders wordt
      opties.push({ id: a.id, richting, nummer: n.nummer, datum: n.datum, tijd: n.tijd, aankomst: a.aankomst ? a.aankomst.datum + ' ' + a.aankomst.tijd : null, kosten, totaal: kosten.vlucht + kosten.rit + kosten.verblijf, bron: 'reis:' + reisnummerVan(o.id), zelfRegelen: g.regels.filter(x => x.uitkomst === 'zelf').length });
    }
    const reis = (await kern.reisoverzicht(sess)).reizen.find(r => r.orderId === o.id);
    const stand = [o.status, o.terugStatus], reden = stand.includes('vlucht-vervallen') ? 'geschrapt' : stand.includes('overstap-gemist') ? 'overstap-gemist' : 'eigen-wens';
    return { geschrapt: reden === 'geschrapt', reden, waarde: reis ? reis.bedrag : o.totaal, opties };
  }
  async function vraag(sess, b) {
    const o = await orderVan(sess.key, String(b.orderId || ''));
    if (!o || o.status === 'geannuleerd') return { status: 404, error: 'Order niet gevonden.' };
    const p = polisOp(sess.key, o.vlucht.datum);
    if (!p) return { status: 409, error: 'U heeft geen gekoppelde reisverzekering voor deze reis.' };
    const loopt = () => lees(sess.key).vragen.find(v => v.orderId === o.id && v.code === p.code && v.versie === o.versie && ['open', 'antwoord'].includes(v.stand));
    if (loopt()) return { ok: true, herhaald: true, vraag: vraagBeeld(loopt(), o) };
    const lijst = await lijstVoor(sess, o);
    if (!lijst.opties.length) return { status: 409, error: 'Er is nu geen andere vlucht om voor te leggen. Bel uw verzekeraar.' };
    const controle = require('node:crypto').createHash('sha256').update(JSON.stringify(lijst)).digest('hex').slice(0, 24);
    const deelt = 'Uw codenaam, het reisnummer, de reisdata, de bedragen hieronder en waarom u een andere vlucht zoekt. Geen namen van hotels of zaken.';
    if (b.akkoord !== true) return Object.assign({ ok: true, verzekeraar: naam(p.code), deelt, versie: o.versie, controle }, lijst);
    if (Number(b.versie) !== o.versie) return { status: 409, error: 'Uw reis is intussen veranderd. Bekijk opnieuw wat we sturen.' };
    /* Wat er weggaat is precies wat het lid zag. */
    if (b.controle !== controle) return { status: 409, error: 'De bedragen zijn intussen veranderd. Bekijk opnieuw wat we sturen.' };
    if (loopt()) return { ok: true, herhaald: true, vraag: vraagBeeld(loopt(), o) };   // een tweede tik tijdens het rekenen
    const v = Object.assign({ id: id('pv'), code: p.code, codenaam: p.codenaam, orderId: o.id, versie: o.versie, van: o.vlucht.datum, stand: 'open', antwoord: null, at: nu() }, lijst);
    const d = schrijf(sess.key); d.vragen.unshift(v); d.vragen.length = Math.min(d.vragen.length, MAX_VRAGEN); save();
    notifySupplier(p.code, { icon: 'polis', title: 'Vraag tijdens een reis', body: p.codenaam + ' vraagt wat er gedekt is bij een andere vlucht.' });
    return { ok: true, vraag: vraagBeeld(v, o) };
  }

  const { overzicht, nodigUit, antwoord } = require('./reispolis-zaak')({ kern, save, schoon, keyVanCodenaam, notify, DELEN, id, nu, isDag, lees, schrijf, alle, naam, orderVan, standVan, vraagBeeld });
  const koppelingen = key => lees(key).polissen.filter(p => p.status === 'gekoppeld').map(p => ({ id: p.id, code: p.code, naam: naam(p.code), tot: p.tot }));
  return { reispolis: { mijn, koppel, vraag, voorReis, koppelingen, overzicht, nodigUit, antwoord } };
}
module.exports = { maakReispolis, verdeel };
