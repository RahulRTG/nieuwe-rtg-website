/* WAT EEN VERKOPER VAN EEN REIS OPGEEFT: stoelen, prijs, waar hij begint en eindigt,
   en de afspraken voor de reiziger. Hier wordt het nagekeken; ./order-verkoop zet het
   op de vlucht. Wat niet is opgegeven heet verderop onbekend en wordt nooit geraden. */
'use strict';

const tz = require('../tijdzone');
const V = require('./verbinding');
const heel = (n, van, tot) => Number.isInteger(n) && n >= van && n <= tot;

module.exports = ({ schoon, nu }) => {
  /* Een plek aan een kant van de reis, met wat we ervan moeten weten. */
  function plek(a, metDuur, metPlaats) {
    const minuten = Number(a.minuten), lat = Number(a.lat), lng = Number(a.lng), label = schoon(a.label, 60), plaats = schoon(a.plaats, 60), zone = a.zone ? String(a.zone) : null;
    if ((metDuur && !heel(minuten, 10, 1440)) || !label || (metPlaats && !plaats) || a.lat == null || a.lng == null || !(Math.abs(lat) <= 90) || !(Math.abs(lng) <= 180)) return null;
    return Object.assign({ label, lat, lng, zone }, metDuur ? { minuten } : {}, metPlaats ? { plaats } : {});
  }
  /* Wat er bij een vlucht is opgegeven; het formulier begint met wat er staat. */
  const opzet = k => ({ aankomst: k.aankomst || null, vertrek: k.vertrek || null, airline: k.airline || null, samen: k.samen || null,
    minOverstap: k.minOverstap || 0, terugDeel: k.terugDeel == null ? null : k.terugDeel, valuta: k.valuta || null });
  /* De verkoop zoals hij op de vlucht komt te staan, of een weigering. Wat de
     verkoper weglaat blijft zoals het was; wat hij leeg opstuurt, vervalt. */
  function verkoopVan(soort, oud, d, actor) {
    const fout = error => ({ status: 400, error }), was = oud || {}, stoelen = Number(d.stoelen), prijs = Number(d.prijs);
    const uit = Object.assign({ stoelen, prijs }, opzet(was));
    if (!heel(stoelen, 1, 900)) return fout('Geef 1 tot 900 stoelen op.');
    if (!heel(prijs, 0, 10000000)) return fout('Geef de prijs per stoel in hele centen.');
    if ([d.aankomst, d.vertrek].some(p => p && p.zone && !tz.geldigeZone(String(p.zone)))) return fout('Deze tijdzone kennen we niet. Schrijf hem zoals Europe/Lisbon.');
    if (d.aankomst === null) uit.aankomst = null;
    else if (d.aankomst && soort !== 'aankomst') { uit.aankomst = plek(d.aankomst, true, false); if (!uit.aankomst) return fout('Geef bij de aankomst een naam, een plek en de reisduur in minuten.'); }
    if (d.vertrek === null) uit.vertrek = null;
    else if (d.vertrek && soort !== 'vertrek') { uit.vertrek = plek(d.vertrek, soort === 'aankomst', true); if (!uit.vertrek) return fout('Geef bij het vertrek een plaats, een naam en een plek op' + (soort === 'aankomst' ? ', met de reisduur in minuten.' : '.')); }
    if (soort !== 'vertrek' && !uit.vertrek) return fout('Geef op waar deze reis vertrekt.');
    if (uit.vertrek && V.norm(uit.vertrek.plaats) === V.norm(V.VELD)) return fout('Een reis van of naar deze luchthaven maakt u op het bord.');
    if (soort === 'elders' && !uit.aankomst) return fout('Geef op waar en wanneer deze reis aankomt.');
    if (d.airline !== undefined) uit.airline = schoon(d.airline, 40) || null;
    if (d.samen !== undefined) uit.samen = schoon(d.samen, 40) || null;
    if (d.minOverstap !== undefined) { uit.minOverstap = Number(d.minOverstap); if (!heel(uit.minOverstap, 0, 600)) return fout('De kortste overstap is 0 tot 600 minuten.'); }
    if (d.terugDeel === null) uit.terugDeel = null; else if (d.terugDeel !== undefined) { uit.terugDeel = Number(d.terugDeel); if (!heel(uit.terugDeel, 0, 100)) return fout('Geef 0 tot 100 procent terug bij annuleren.'); }
    if (d.valuta === null) uit.valuta = null; else if (d.valuta) { const code = String(d.valuta.code || ''), bedrag = schoon(d.valuta.bedrag, 20); if (!/^[A-Z]{3}$/.test(code) || !/^\d+([.,]\d{1,3})?$/.test(bedrag)) return fout('Geef een munt van drie letters en een bedrag op.'); uit.valuta = { code, bedrag }; }
    return { verkoop: Object.assign(uit, { door: schoon(actor, 60), at: nu() }) };
  }
  const PLEK = ['label', 'plaats', 'lat', 'lng', 'zone', 'minuten'], plekAf = p => PLEK.map(x => (p && p[x] != null ? p[x] : '')).join('|');
  /* Een plek die er nog niet stond mag erbij. De afspraken blijven zoals de reiziger
     ze bij het boeken las, ook als er toen niets stond. */
  const VAST = [k => k.airline, k => k.samen, k => k.terugDeel, k => k.minOverstap || 0], PLEKKEN = ['aankomst', 'vertrek'];
  const verschuift = (was, k) => VAST.some(f => (f(was) == null ? null : f(was)) !== f(k)) || PLEKKEN.some(p => was[p] && plekAf(was[p]) !== plekAf(k[p]));
  return { opzet, verkoopVan, verschuift };
};
