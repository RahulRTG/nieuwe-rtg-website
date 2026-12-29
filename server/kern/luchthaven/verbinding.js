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

   HET KENMERK legt vast wat een lid zag: welke vluchten, wanneer, bij wie en onder
   welke voorwaarde. Wie boekt of akkoord geeft stuurt het mee terug; is er
   intussen iets aan veranderd, dan gaat er niets door (./orders, ./order-wijzig).
   Alles hier is puur rekenwerk op de staat die binnenkomt; zoeken staat in
   ./verbinding-zoek. */
'use strict';

const { createHash } = require('node:crypto');
const klok = require('../../lib/klok');
const { HUIS_ZONE } = require('../tijdzone');
const { vertrek } = require('./reisinfo');
const { overstap, kaal, onthoud, MAX_WACHT } = require('./overstap');
const MIN = 60000, MAX_VLUCHTEN = 8, VELD = 'RTG Airport';
const norm = kaal;
const ids = id => (id ? String(id).split('+').slice(0, MAX_VLUCHTEN + 1) : []);
const TE_BOEKEN = { vertrek: ['gepland', 'inchecken'], aankomst: ['onderweg'], elders: ['gepland'] };

const vertrekOp = onthoud(v => vertrek(v).moment.getTime());
/* Een vlucht als stuk reis: van waar naar waar, en wanneer. Loopt een aankomst
   uit terwijl hij al vliegt, dan duurt hij langer dan de verkoper opgaf, en loopt hij
   in dan korter (`lucht`, ./vluchten); hij vertrekt niet opnieuw. */
function stuk(v) {
  const k = v.verkoop || {}, a = k.aankomst || {}, w = k.vertrek || {}, op = vertrekOp([v.datum, v.tijd, v.vertraging ? v.vertraging.minuten + '/' + v.vertraging.gepland : 0, v.zone || ''].join('|'), v);
  const komt = v.soort === 'aankomst', duur = komt ? (w.minuten ? Math.max(1, w.minuten + ((v.vertraging && v.vertraging.lucht) || 0)) : null) : a.minuten || null;
  return { id: v.id, v, van: v.soort === 'vertrek' ? VELD : w.plaats || null, naar: komt ? VELD : v.bestemming,
    op: komt ? (duur ? op - duur * MIN : op) : op, aan: komt ? op : duur ? op + duur * MIN : null,
    zoneVan: v.soort === 'vertrek' ? HUIS_ZONE : w.zone || null, zoneNaar: komt ? HUIS_ZONE : a.zone || null, wijze: v.wijze || 'vlucht', airline: k.airline || null, samen: k.samen || null, minOverstap: k.minOverstap || 0,
    puntVan: v.soort === 'vertrek' ? null : w, puntNaar: komt ? null : a,
    halteVan: v.soort === 'vertrek' ? VELD : w.label || null, halteNaar: komt ? VELD : a.label || null };
}
const loopt = v => (TE_BOEKEN[v.soort] || []).includes(v.status);
/* Is dit stuk al gevlogen of begonnen? Elders hebben we geen bord: de klok telt. */
const weg = s => s.v.status !== 'geannuleerd' && (!loopt(s.v) || (s.v.soort !== 'vertrek' && s.op <= klok.nu()));
/* Te koop zolang het vertrek nog komt. Het moment telt en niet de datum: ten
   westen van ons is het 's avonds nog de vorige dag. */
function teKoop(v) {
  if (!v || !v.verkoop || !loopt(v)) return false;
  return (v.soort === 'vertrek' || !!v.verkoop.vertrek) && stuk(v).op > klok.nu();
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
/* Waar die prijs vandaan komt: de verkoop van precies deze vluchten. */
const bron = vb => 'vluchtverkoop:' + vb.id;
/* De prijs zit niet in het kenmerk: die vergelijken de order en de wijziging zelf.
   `meer` is wat het lid er verder bij zag (./order-rekenen). */
const kenmerk = (vb, meer) => createHash('sha256').update(JSON.stringify([vb ? vb.stukken.map(x => [x.id, x.op, x.aan, x.halteVan, x.halteNaar, x.airline, x.samen, (x.v.verkoop || {}).terugDeel]) : null, meer || null])).digest('hex').slice(0, 24);

module.exports = { VELD, MAX_VLUCHTEN, norm, ids, stuk, loopt, weg, teKoop, verbinding, overstap, klopt, prijs, bron, kenmerk, MAX_WACHT };
