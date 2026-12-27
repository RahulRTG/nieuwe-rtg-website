/* HET GELD BIJ EEN WIJZIGING (./order-rekenen beslist wat er mag, ./order-stand
   waar de airline voor instaat, ./order-voorwaarde wat er van een kaartje terugkomt).

   GING ER IETS MIS, dan telt wie ervoor instaat (./overstap):
   - gedekt: de airline schrapte de vlucht of er ging een beschermde overstap mis.
     Die vlucht en alles wat er beschermd aan vastzit is een blok, en dat boekt zij
     kosteloos om: van waar het begon tot waar het eindigde.
   - verloren: vluchten na een zelfstandige overstap die misging. Is zo'n vlucht nog
     niet weg en kennen we haar voorwaarde, dan telt mee wat er volgens die
     voorwaarde terugkomt. De rest is weg en blijft apart staan (`kwijt`), ook bij
     een latere wijziging.
   - tegoed: vluchten van voor het misgaan die de reiziger niet meer neemt.

   ANNULEREN EN OMBOEKEN ZEGGEN HETZELFDE. Wat een kaartje volgens zijn voorwaarde
   nog waard is, komt op een plek vandaan: `waarde` (./order-voorwaarde). Bijbetalen is
   dus nooit meer dan annuleren en dezelfde vluchten los kopen. */
'use strict';

const V = require('./verbinding');
const { stand, gedekt } = require('./order-stand');
const { voorwaarde, waarde, land, som } = require('./order-voorwaarde');

/* Vanaf welk stuk ging het mis? Gaat de terugreis alleen mee met de heenreis, dan is
   daar niets verloren: die vluchten gaan nog. */
function misVanaf(st) {
  const c = st.vb.stukken.findIndex((x, i) => i >= st.rest && x.v.status === 'geannuleerd');
  return Math.min(c < 0 ? Infinity : c, st.gemist == null ? Infinity : st.gemist);
}
/* Het geld van een richting verdeeld over nieuwe stukken, naar hun prijs in de
   verkoop; het restje van het afronden gaat naar het eerste. */
function verdeel(stukken, geld) {
  const lijst = x => x.v.verkoop.prijs, alles = stukken.reduce((n, x) => n + lijst(x), 0), uit = stukken.map(x => (alles ? Math.floor(geld * lijst(x) / alles) : 0));
  if (uit.length) uit[0] += geld - uit.reduce((a, b) => a + b, 0);
  return new Map(stukken.map((x, i) => [x.id, uit[i]]));
}

const prijs = stukken => stukken.reduce((n, x) => n + x.v.verkoop.prijs, 0);

/* Per reiziger: wat kost het omboeken, en hoe verdelen we wat hij al betaalde?
   `houdt` is wat verloren vluchten volgens hun voorwaarde nog waard zijn, `waard`
   datzelfde voor het tegoed. `pech` zegt of er echt iets gedekt of verloren was; zo
   niet, dan kiest de reiziger zelf iets anders en telt gewoon het verschil in prijs. */
function omboeken(st, deel, naar, gratis) {
  const s = st.vb.stukken, oud = s.map(x => x.id), over = new Set(naar.stukken.map(x => x.id));
  const nieuw = naar.stukken.filter(x => !oud.includes(x.id)), dek = gratis ? gedekt(st) : [], mis = gratis ? misVanaf(st) : Infinity;
  let kwijt = 0, houdt = 0, waard = 0, verloren = 0, korting = 0; const los = [], vast = [], vrij = new Set(), blokken = new Map();
  const erbij = (i, d) => { waard += waarde(deel, s[i], i, dek[i]).zeker; los.push([deel.prijzen[i], d, s[i]]); };
  s.forEach((x, i) => {
    if (over.has(x.id)) return;
    if (dek[i]) return blokken.set(dek[i].blok, (blokken.get(dek[i].blok) || []).concat(i));
    if (i < mis) return erbij(i, voorwaarde(deel, x, i));
    const nog = waarde(deel, x, i).zeker; houdt += nog; kwijt += deel.prijzen[i] - nog; verloren++;
  });
  /* Ging er niets verloren, dan is de hele nieuwe route voor de airline. Anders, en
     als zij alleen haar deel van een goede terugreis laat meegaan, is dat wat ligt tussen
     begin en eind van een gedekt blok. Komt de nieuwe route daar niet langs, of kost
     dat minder dan het blok bij annuleren zeker teruggeeft, dan telt het blok als
     tegoed: wat de airline schrapte komt helemaal terug, en van de rest moet zij het
     zeggen. Een nieuwe vlucht telt voor een blok, ook als hij op de weg van twee ligt.
     We beginnen achteraan: wat alleen meegaat met de heenreis zit vooraan en komt dus
     het laatst. */
  const heel = !verloren && !(st.mee && los.length && mis === Infinity);
  for (const [blok, wie] of [...blokken].reverse()) {
    const b = s.filter((x, i) => dek[i] && dek[i].blok === blok), langs = (kant, plaats) => naar.stukken.findIndex(x => V.norm(x[kant]) === V.norm(plaats));
    const van = langs('van', b[0].van), tot = langs('naar', b[b.length - 1].naar), zij = van < 0 ? [] : naar.stukken.slice(van, tot + 1).filter(x => !oud.includes(x.id) && !vrij.has(x.id));
    if (heel) nieuw.forEach(x => vrij.add(x.id));
    else if (zij.length && prijs(zij) >= wie.reduce((n, i) => n + waarde(deel, s[i], i, dek[i]).zeker, 0)) zij.forEach(x => vrij.add(x.id));
    else { wie.forEach(i => { const d = voorwaarde(deel, s[i], i); erbij(i, dek[i].geschrapt || d === 100 ? 100 : null); }); continue; }
    vast.push(...wie.map(i => [deel.prijzen[i], voorwaarde(deel, s[i], i), s[i]]));
    /* Gaat dit blok alleen mee met de heenreis, dan is dat nooit duurder dan het zelf wisselen. */
    if (st.mee && wie.at(-1) < mis) korting = Math.max(0, wie.reduce((n, i) => n + deel.prijzen[i], 0) - prijs(zij));
  }
  const door = nieuw.filter(x => vrij.has(x.id)), eigen = nieuw.filter(x => !vrij.has(x.id)), tegoed = som(los), pech = !!(verloren || blokken.size);
  let bij = prijs(eigen) - tegoed - houdt - korting;
  /* Bij pech komt er niets uit, behalve wat na een verlies volgens de voorwaarde nog
     van de reiziger was: dat mag niet verdampen als de nieuwe vlucht goedkoper is. */
  const onder = verloren ? 0 - houdt - waard : 0;
  if (pech) bij = Math.max(bij, onder);
  /* Wat betaald is en blijft, landt op de nieuwe stukken: het geld van een gedekt blok
     op wat de airline ervoor in de plaats geeft, de rest op wat de reiziger koos. */
  const rest = tegoed + houdt + bij, op = door.length && eigen.length ? new Map([...verdeel(door, som(vast)), ...verdeel(eigen, rest)]) : verdeel(nieuw, som(vast) + rest);
  const geland = land({ door, eigen, vast, los, vers: Math.max(0, houdt + bij), op, eruit: deel.eruit });
  const uit = { boekingen: null, prijzen: [], terugDeel: [], kwijt: (deel.kwijt || 0) + kwijt };
  if (geland.eruit.length) uit.eruit = geland.eruit;
  for (const x of naar.stukken) {
    const i = oud.indexOf(x.id);
    uit.prijzen.push(i >= 0 ? deel.prijzen[i] : op.get(x.id));
    uit.terugDeel.push(i >= 0 ? voorwaarde(deel, s[i], i) : geland.per.get(x.id));
  }
  return { bij, kwijt, houdt, verloren, pech, deel: uit };
}
/* Wat komt er terug als deze richtingen vervallen, in totaal en per vlucht? */
function terugVan(l, o, regels, richtingen) {
  const uit = { zeker: 0, onbekend: 0, kwijt: 0, per: [] };
  for (const r of richtingen) {
    const st = o[r] ? stand(l, o, r) : { weg: true }; if (st.weg) continue;
    const dek = gedekt(st);
    st.vb.stukken.forEach((s, i) => {
      const rij = { nummer: s.v.nummer, airline: s.airline, zeker: 0, onbekend: 0, kwijt: 0 };
      for (const x of regels) { const w = waarde(x[r], s, i, dek[i]); for (const v in w) rij[v] += w[v]; }
      for (const v of ['zeker', 'onbekend', 'kwijt']) uit[v] += rij[v];
      uit.per.push(rij);
    });
    const eerder = regels.reduce((n, x) => n + (x[r].kwijt || 0), 0);
    if (eerder) { uit.kwijt += eerder; uit.per.push({ nummer: 'Eerder gemiste vluchten', airline: null, zeker: 0, onbekend: 0, kwijt: eerder }); }
  }
  return uit;
}
module.exports = { omboeken, terugVan };
