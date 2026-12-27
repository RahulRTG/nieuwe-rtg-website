/* EEN VERBINDING: een of meer vluchten achter elkaar, met tot zeven overstappen.
   Zijn id is de rij vlucht-id's met een plus ertussen, dus een rechtstreekse
   vlucht heeft als verbinding gewoon zijn eigen id.

   DRIE SOORTEN VLUCHTEN. `vertrek` gaat van de eigen luchthaven, `aankomst` komt
   er aan (op het bord staat dan de landingstijd), en `elders` vliegt tussen twee
   andere plaatsen. Van de laatste twee kennen we de vertrekplaats alleen omdat
   de verkoper hem opgaf.

   ZONDER LANDINGSTIJD GEEN OVERSTAP. We raden niet hoe lang een vlucht duurt.
   Hoe een overstap verloopt (hoe lang minstens, wie ervoor instaat, waar de
   koffer blijft) staat in ./overstap. Een stuk hoeft geen vlucht te zijn: een
   trein, bus of boot die de verkoper zo opgaf, telt net zo mee.
   Alles hier is puur rekenwerk op de staat die binnenkomt. */
'use strict';

const klok = require('../../lib/klok');
const { HUIS_ZONE } = require('../tijdzone');
const { vertrek } = require('./reisinfo');
const { overstap, MAX_WACHT } = require('./overstap');
const MIN = 60000, MAX_VLUCHTEN = 8, VELD = 'RTG Airport', PER_STAP = 4;
const norm = p => String(p || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
const ids = id => (id ? String(id).split('+').slice(0, MAX_VLUCHTEN + 1) : []);
const TE_BOEKEN = { vertrek: ['gepland', 'inchecken'], aankomst: ['onderweg'], elders: ['gepland'] };

/* Een vlucht als stuk reis: van waar naar waar, en wanneer. */
function stuk(v) {
  const k = v.verkoop || {}, a = k.aankomst || {}, w = k.vertrek || {}, op = vertrek(v).moment.getTime();
  const komt = v.soort === 'aankomst', duur = (komt ? w.minuten : a.minuten) || null;
  return { id: v.id, v, van: v.soort === 'vertrek' ? VELD : w.plaats || null, naar: komt ? VELD : v.bestemming,
    op: komt ? (duur ? op - duur * MIN : op) : op, aan: komt ? op : duur ? op + duur * MIN : null,
    zoneVan: v.soort === 'vertrek' ? HUIS_ZONE : w.zone || null, zoneNaar: komt ? HUIS_ZONE : a.zone || null, wijze: v.wijze || 'vlucht', airline: k.airline || null, samen: k.samen || null, minOverstap: k.minOverstap || 0,
    halteVan: v.soort === 'vertrek' ? VELD : w.label || null, halteNaar: komt ? VELD : a.label || null };
}
const loopt = v => (TE_BOEKEN[v.soort] || []).includes(v.status);
/* Is dit stuk al gevlogen of begonnen? Elders hebben we geen bord: de klok telt. */
const weg = s => s.v.status !== 'geannuleerd' && (!loopt(s.v) || (s.v.soort !== 'vertrek' && s.op <= klok.nu()));
function teKoop(v, vandaag) {
  if (!v || !v.verkoop || !loopt(v) || v.datum < vandaag) return false;
  return v.soort === 'vertrek' || (!!(v.verkoop.vertrek) && stuk(v).op > klok.nu());
}

/* Van id naar verbinding; null als er een vlucht ontbreekt. */
function verbinding(l, id) {
  const rij = ids(id).map(x => l.vluchten.find(v => v.id === x));
  if (!rij.length || rij.length > MAX_VLUCHTEN || rij.some(v => !v)) return null;
  return { id: rij.map(v => v.id).join('+'), vluchten: rij, stukken: rij.map(stuk) };
}
/* Sluit het aan, en gaat het nergens twee keer langs? */
function klopt(vb) {
  const s = vb.stukken, langs = new Set([norm(s[0].van)]);
  return s.every((x, i) => {
    if (langs.has(norm(x.naar))) return false;
    langs.add(norm(x.naar));
    if (!i) return !!x.van;
    const o = overstap(s[i - 1], x);
    return norm(s[i - 1].naar) === norm(x.van) && !!o && !o.krap && o.minuten <= MAX_WACHT;
  });
}
const prijs = vb => vb.vluchten.reduce((n, v) => n + v.verkoop.prijs, 0);

/* Zoeken, ronde voor ronde: na ronde k kennen we per laatste vlucht de beste
   wegen met k vluchten. Per vlucht en ronde houden we er enkele over die elkaar
   niet verslaan (later weg, goedkoper, minder risico), zodat het zoeken ook met acht vluchten
   klein blijft. `past(v)` zegt of er plaats is voor iedereen. */
function zoek(l, w) {
  const doel = norm(w.naar), start = norm(w.van), max = Math.min(MAX_VLUCHTEN, w.max || MAX_VLUCHTEN);
  const s = l.vluchten.filter(v => w.past(v)).map(stuk).filter(x => x.van && x.op >= (w.vanaf || 0) && (!w.tot || x.op <= w.tot));
  const naarPlaats = new Map(), klaar = [];
  for (const x of s) { const p = norm(x.van); if (!naarPlaats.has(p)) naarPlaats.set(p, []); naarPlaats.get(p).push(x); }
  let ronde = s.filter(x => norm(x.van) === start && norm(x.naar) !== start && (!w.eerst || w.eerst(x))).map(x => ({ rij: [x], op: x.op, prijs: x.v.verkoop.prijs, risico: 0, langs: [start, norm(x.naar)] }));
  for (let k = 1; k <= max && ronde.length; k++) {
    klaar.push(...ronde.filter(r => r.langs[k] === doel));
    if (k === max) break;
    const per = new Map();
    for (const r of ronde) {
      const laatst = r.rij[k - 1];
      if (r.langs[k] === doel || laatst.aan == null) continue;
      for (const x of naarPlaats.get(r.langs[k]) || []) {
        const m = (x.op - laatst.aan) / MIN, p = norm(x.naar);
        if (m <= 0 || m > MAX_WACHT || r.langs.includes(p)) continue;
        const o = overstap(laatst, x);
        if (o.krap) continue;
        const nieuw = { rij: r.rij.concat(x), op: r.op, prijs: r.prijs + x.v.verkoop.prijs, risico: r.risico + (o.beschermd ? 0 : 1) + (o.wissel ? 1 : 0), langs: r.langs.concat(p) };
        const al = per.get(x.id) || [];
        if (al.some(y => y.op >= nieuw.op && y.prijs <= nieuw.prijs && y.risico <= nieuw.risico)) continue;
        per.set(x.id, al.filter(y => !(nieuw.op >= y.op && nieuw.prijs <= y.prijs && nieuw.risico <= y.risico)).concat(nieuw).sort((a, b) => a.prijs - b.prijs).slice(0, PER_STAP));
      }
    }
    ronde = [...per.values()].flat();
  }
  const eind = r => r.rij[r.rij.length - 1].aan || Infinity;
  /* Wat in alles slechter is dan een ander (eerder weg, later aan, duurder, vaker
     overstappen) is geen keuze. Een onbekende landing verslaat niemand. */
  const beter = (a, b) => a !== b && a.op >= b.op && eind(a) <= eind(b) && a.prijs <= b.prijs && a.risico <= b.risico && a.rij.length <= b.rij.length && eind(a) < Infinity &&
    (a.op > b.op || eind(a) < eind(b) || a.prijs < b.prijs || a.risico < b.risico || a.rij.length < b.rij.length);
  return klaar.filter(b => !(b.rij.length > 1 && klaar.some(a => beter(a, b)))).sort((a, b) => a.op - b.op || a.rij.length - b.rij.length)
    .map(r => ({ id: r.rij.map(x => x.id).join('+'), vluchten: r.rij.map(x => x.v), stukken: r.rij }));
}

module.exports = { VELD, MAX_VLUCHTEN, norm, ids, stuk, loopt, weg, teKoop, verbinding, overstap, klopt, prijs, zoek };
