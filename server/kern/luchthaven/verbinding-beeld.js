/* Hoe een verbinding eruitziet voor een mens, en welke RTG aanraadt.

   ELKE TIJD IS DE TIJD TER PLAATSE, of er staat bij dat we die niet kennen.
   Prijzen zijn in euro; vraagt een vervoerder een andere munt, dan staat zijn
   eigen bedrag ernaast. RTG rekent zelf geen koersen om: we hebben er geen bron
   voor, dus de verkoper zet de europrijs vast.

   VIER AANBEVELINGEN, elk met een regel die u kunt narekenen. "Betrouwbaar" gaat
   over bescherming en ruimte tussen vluchten; cijfers over vertragingen hebben we
   niet en dat staat erbij. Een route die drie keer zo lang duurt als de snelste
   raden we niet aan, ook niet als goedkoopste: hij blijft wel in de lijst. */
'use strict';

const V = require('./verbinding');
const tz = require('../tijdzone');
const { risicoVan, lastVan } = require('./verbinding-zoek');
const UUR = 3600000, MAX_LIJST = 24;

const op = (ms, zone) => (ms == null ? null : { datum: tz.datumIn(new Date(ms), zone), tijd: tz.hhmmIn(new Date(ms), zone), at: new Date(ms).toISOString(), nlTijd: !zone });
const laatste = vb => vb.stukken[vb.stukken.length - 1];
const nummer = vb => vb.vluchten.map(v => v.nummer).join(' + ');
const overstappen = vb => vb.stukken.slice(1).map((x, i) => V.overstap(vb.stukken[i], x));

function beeld(vb, papierVan) {
  const s = vb.stukken, over = overstappen(vb), eerst = op(s[0].op, s[0].zoneVan);
  return { id: vb.id, nummer: nummer(vb), van: s[0].van, naar: laatste(vb).naar, datum: eerst.datum, tijd: eerst.tijd,
    overstappen: s.length - 1, aankomst: op(laatste(vb).aan, laatste(vb).zoneNaar), minuten: laatste(vb).aan == null ? null : Math.round((laatste(vb).aan - s[0].op) / 60000),
    delen: s.map((x, i) => ({ id: x.id, nummer: x.v.nummer, wijze: x.wijze, airline: x.airline, van: x.van, naar: x.naar, halteVan: x.halteVan, halteNaar: x.halteNaar, status: x.v.status,
      vertrek: op(x.op, x.zoneVan), aankomst: op(x.aan, x.zoneNaar), prijs: x.v.verkoop ? x.v.verkoop.prijs : null, valuta: (x.v.verkoop && x.v.verkoop.valuta) || null,
      overstap: i && over[i - 1] ? Object.assign({}, over[i - 1], { papier: papierVan ? papierVan(over[i - 1]) : null }) : null })) };
}
/* Vertrek en landing van het geheel, in de vorm die de rest van de reis leest. */
function tijden(vb) {
  const s = vb.stukken, a = (laatste(vb).v.verkoop || {}).aankomst;
  const plek = p => (p && p.lat != null ? { lat: p.lat, lng: p.lng, label: p.label } : null);
  return { id: vb.id, nummer: nummer(vb), bestemming: laatste(vb).naar, datum: op(s[0].op, s[0].zoneVan).datum, tijd: op(s[0].op, s[0].zoneVan).tijd, landt: (op(laatste(vb).aan, laatste(vb).zoneNaar) || op(s[0].op, s[0].zoneVan)).datum,
    vertrekAt: new Date(s[0].op).toISOString(), aankomstAt: laatste(vb).aan == null ? null : new Date(laatste(vb).aan).toISOString(), aankomst: plek(a), wissels: wissels(vb) };
}
/* Overstappen waarbij de reiziger naar een andere luchthaven of station moet, en
   we allebei de plekken kennen. Daar kan RTG vervoer voor plannen. */
function wissels(vb) {
  return vb.stukken.slice(1).map((x, i) => {
    const a = vb.stukken[i], o = V.overstap(a, x), van = (a.v.verkoop || {}).aankomst, naar = (x.v.verkoop || {}).vertrek;
    return o && o.wissel && van && naar && van.lat != null && naar.lat != null ? { plaats: o.plaats, landt: new Date(a.aan).toISOString(), vertrekt: new Date(x.op).toISOString(),
      van: { lat: van.lat, lng: van.lng, label: van.label }, naar: { lat: naar.lat, lng: naar.lng, label: naar.label } } : null;
  }).filter(Boolean);
}

const duur = vb => (laatste(vb).aan == null ? Infinity : laatste(vb).aan - vb.stukken[0].op);
function maten(vb) {
  const o = overstappen(vb), som = f => o.reduce((n, x) => n + f(x), 0), d = duur(vb);
  /* `bron`: de prijs in de vergelijking is de som van de verkoopprijzen van precies deze vluchten. */
  return { id: vb.id, prijs: V.prijs(vb), bron: 'vluchtverkoop:' + vb.id, duur: d, los: o.filter(x => !x.beschermd).length,
    comfort: 2 * o.length + som(lastVan) + (d === Infinity ? 8 : d / (3 * UUR)), risico: o.length + som(risicoVan) };
}
/* Een vlucht zonder bekende landing kan best de goedkoopste zijn; alleen de
   snelste kan hij niet heten. */
function keuzes(rij) {
  const m = rij.map(maten), snelst = Math.min(...m.map(x => x.duur)), mee = m.filter(x => x.duur === Infinity || x.duur <= 3 * snelst);
  const beste = (...velden) => (mee.slice().sort((a, b) => { for (const v of velden) if (a[v] !== b[v]) return a[v] - b[v]; return 0; })[0] || {}).id || null;
  return { goedkoopst: beste('prijs', 'duur', 'comfort'), snelst: snelst === Infinity ? null : beste('duur', 'prijs', 'comfort'),
    comfortabelst: beste('comfort', 'prijs'), betrouwbaarst: beste('risico', 'los', 'prijs', 'comfort') };
}
/* De lijst is begrensd; wat we aanraden valt er nooit buiten. */
function lijst(rij, papierVan) {
  const k = rij.length ? keuzes(rij) : {}, vast = new Set(Object.values(k));
  const kort = rij.filter(vb => vast.has(vb.id)).concat(rij.filter(vb => !vast.has(vb.id)).sort((a, b) => a.stukken.length - b.stukken.length || a.stukken[0].op - b.stukken[0].op)).slice(0, MAX_LIJST);
  return { keuzes: k, meer: rij.length - kort.length, routes: kort.sort((a, b) => a.stukken[0].op - b.stukken[0].op).map(vb => Object.assign(beeld(vb, papierVan), { prijs: V.prijs(vb) })) };
}
module.exports = { beeld, tijden, wissels, keuzes, maten, lijst, nummer, overstappen };
