/* HET GELD BIJ EEN WIJZIGING (./order-rekenen beslist wat er mag).

   GING ER IETS MIS, dan telt wie ervoor instaat (./overstap):
   - gedekt: de airline schrapte de vlucht of er ging een beschermde overstap mis.
     Die vlucht en alles wat er beschermd aan vastzit, boekt zij kosteloos om.
   - verloren: vluchten na een zelfstandige overstap die misging. Dat geld is weg
     en blijft apart staan (`kwijt`), ook bij een latere wijziging.
   - tegoed: vluchten van voor het misgaan die de reiziger niet meer neemt.
   Gedekt en verloren worden nooit tegen elkaar weggestreept.

   EEN GOEDKOPE VOORWAARDE GAAT MEE. Wie een kaartje zonder terugbetaling ruilt,
   houdt die voorwaarde; anders maakte een gratis ruil er geld van. Zonder
   voorwaarde heet het `onbekend`, en nooit stilletjes "terug". */
'use strict';

const V = require('./verbinding');
const R = require('./order-regels');

/* Welke stukken vanaf `rest` boekt de airline kosteloos om? */
function gedekt(st) {
  const s = st.vb.stukken, blok = [], goed = new Set(); let n = 0;
  const over = s.map((x, i) => (i ? V.overstap(s[i - 1], x) : st.vooraf ? Object.assign(V.overstap(st.vooraf, x), { teKort: true }) : null));
  over.forEach((o, i) => { if (i && !(o && o.beschermd)) n++; blok.push(n); });
  s.forEach((x, i) => { const o = over[i]; if (i >= st.rest && (x.v.status === 'geannuleerd' || (o && o.teKort && o.beschermd))) goed.add(blok[i]); });
  return s.map((x, i) => i >= st.rest && goed.has(blok[i]));
}
/* Vanaf welk stuk ging het mis? */
function misVanaf(st) {
  const c = st.vb.stukken.findIndex((x, i) => i >= st.rest && x.v.status === 'geannuleerd');
  return Math.min(c < 0 ? Infinity : c, st.gemist == null ? Infinity : st.gemist);
}
const voorwaarde = (deel, x, i) => (deel.terugDeel && deel.terugDeel[i] !== undefined ? deel.terugDeel[i] : x.v.verkoop && x.v.verkoop.terugDeel != null ? x.v.verkoop.terugDeel : null);
const strengste = rij => (rij.some(d => d == null) ? null : Math.min(...rij));

/* Per reiziger: wat kost het omboeken, en hoe verdelen we wat hij al betaalde? */
function omboeken(st, deel, naar, gratis) {
  const s = st.vb.stukken, oud = s.map(x => x.id), over = new Set(naar.stukken.map(x => x.id));
  const nieuw = naar.stukken.filter(x => !oud.includes(x.id)), dek = gratis ? gedekt(st) : [], mis = gratis ? misVanaf(st) : Infinity;
  let tegoed = 0, kwijt = 0, verloren = 0, gedektGeld = 0; const mee = [], vrij = new Set();
  s.forEach((x, i) => {
    if (over.has(x.id)) return;
    if (dek[i]) { gedektGeld += deel.prijzen[i]; mee.push(voorwaarde(deel, x, i)); }
    else if (gratis && i >= mis) { kwijt += deel.prijzen[i]; verloren++; }
    else { tegoed += deel.prijzen[i]; mee.push(voorwaarde(deel, x, i)); }
  });
  /* Een gedekt blok brengt u tot waar het eindigde: de nieuwe stukken tot daar
     zijn van de airline. Komt de nieuwe route daar niet langs, dan telt wat het
     blok kostte als tegoed. */
  if (gedektGeld || dek.some(Boolean)) {
    const plek = V.norm(s[dek.lastIndexOf(true)].naar), tot = naar.stukken.findIndex(x => V.norm(x.naar) === plek);
    if (!verloren) nieuw.forEach(x => vrij.add(x.id));
    else if (tot >= 0) naar.stukken.slice(0, tot + 1).forEach(x => vrij.add(x.id));
    else tegoed += gedektGeld;
  }
  const lijst = x => x.v.verkoop.prijs, zelf = nieuw.filter(x => !vrij.has(x.id)).reduce((n, x) => n + lijst(x), 0);
  const bij = !gratis ? zelf - tegoed : Math.max(0, zelf - tegoed);
  /* Wat betaald is en blijft, landt naar verhouding op de nieuwe stukken. */
  const som = deel.prijzen.reduce((n, p, i) => n + (over.has(oud[i]) ? 0 : p), 0) - kwijt + bij, alles = nieuw.reduce((n, x) => n + lijst(x), 0);
  const stukjes = nieuw.map(x => (alles ? Math.floor(som * lijst(x) / alles) : 0));
  if (stukjes.length) stukjes[0] += som - stukjes.reduce((a, b) => a + b, 0);
  const eigen = x => ((x.v.verkoop || {}).terugDeel == null ? null : x.v.verkoop.terugDeel);
  let k = 0;
  const uit = { boekingen: null, prijzen: [], terugDeel: [], kwijt: (deel.kwijt || 0) + kwijt };
  for (const x of naar.stukken) {
    const i = oud.indexOf(x.id);
    uit.prijzen.push(i >= 0 ? deel.prijzen[i] : stukjes[k++]);
    uit.terugDeel.push(i >= 0 ? voorwaarde(deel, s[i], i) : mee.length ? strengste(vrij.has(x.id) ? mee : mee.concat(eigen(x))) : eigen(x));
  }
  return { bij, kwijt, verloren, deel: uit };
}
/* Wat komt er terug als deze richtingen vervallen, in totaal en per vlucht? */
function terugVan(l, o, regels, richtingen) {
  const uit = { zeker: 0, onbekend: 0, kwijt: 0, per: [] };
  for (const r of richtingen) {
    const st = o[r] ? R.stand(l, o, r) : { weg: true }; if (st.weg) continue;
    const dek = gedekt(st);
    st.vb.stukken.forEach((s, i) => {
      const rij = { nummer: s.v.nummer, airline: s.airline, zeker: 0, onbekend: 0, kwijt: 0 };
      for (const x of regels) {
        const p = x[r].prijzen[i], d = dek[i] ? (st.vervallen ? 100 : null) : voorwaarde(x[r], s, i);
        if (d == null) rij.onbekend += p; else { const t = Math.round(p * d / 100); rij.zeker += t; rij.kwijt += p - t; }
      }
      for (const v of ['zeker', 'onbekend', 'kwijt']) uit[v] += rij[v];
      uit.per.push(rij);
    });
    for (const x of regels) uit.kwijt += x[r].kwijt || 0;
  }
  return uit;
}
module.exports = { gedekt, omboeken, terugVan };
