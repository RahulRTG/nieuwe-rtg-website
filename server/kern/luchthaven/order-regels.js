/* De regels van een vluchtorder: hoeveel plaatsen zijn er vergeven, hoe staat
   een reis ervoor en waar kan zij naartoe. Wat een wijziging kost staat in
   ./order-rekenen. Alles is puur: lezen op de staat die de aanroeper binnen zijn
   transactie in handen heeft.

   EEN WAARHEID VOOR DE PLAATSEN. Er is geen teller die mee moet lopen: bezet is
   het aantal levende boekingen op de vlucht. Een teller naast de boekingen kan
   ervan afwijken, en dan is een stoel dubbel verkocht zonder dat iets klaagt.

   TWEE RICHTINGEN. Een order heeft een `heen` en misschien een `terug`, elk een
   verbinding (./verbinding). Een richting wijzigt in haar geheel. Alleen als er
   onderweg iets misgaat (een vlucht geschrapt, een overstap te kort) blijft wat
   al gevlogen is staan, en zoekt RTG verder vanaf waar de reiziger dan is. */
'use strict';

const V = require('./verbinding');
const B = require('./verbinding-beeld');
const MAX_REIZIGERS = 9, OPTIES = 5, NA_AANKOMST = 60;
const RICHTINGEN = ['heen', 'terug'];

/* Een order van voor de retourvluchten had een vlucht en een boeking per
   reiziger. Hier krijgt hij de vorm van nu; daarna kent de rest er maar een. */
function normaal(l) {
  for (const o of l.orders) if (o.heen === undefined) {
    o.heen = o.vluchtId; o.terug = null; delete o.vluchtId;
    for (const r of o.reizigers) { r.heen = { boekingen: [r.boekingId], prijzen: [r.prijs] }; r.terug = null; delete r.boekingId; delete r.prijs; }
  }
  return l;
}
const bezet = (l, vluchtId) =>
  l.boekingen.filter(b => b.vluchtId === vluchtId && b.status !== 'geannuleerd').length;
const vrij = (l, v) => (v.verkoop ? Math.max(0, v.verkoop.stoelen - bezet(l, v.id)) : 0);
const { teKoop } = V;
const levend = o => o.reizigers.filter(r => !r.weg);
/* Een reiziger heeft per richting zijn boekingen, met per stuk wat hij betaalde. */
const prijsVan = deel => (deel ? deel.prijzen.reduce((a, b) => a + b, 0) : 0);
const totaal = o => levend(o).reduce((som, r) => som + prijsVan(r.heen) + prijsVan(r.terug), 0);
const boekingen = o => o.reizigers.flatMap(r => r.heen.boekingen.concat(r.terug ? r.terug.boekingen : []));
const staatOp = b => b.status !== 'geannuleerd';
const alOp = (l, key, vluchtId, eigen) =>
  l.boekingen.some(b => b.key === key && b.vluchtId === vluchtId && staatOp(b) && !(eigen && eigen.has(b.id)));

/* Past een groep van n op deze vlucht? De eigen plaatsen van deze order tellen
   mee: wie er al op zit, hoeft er geen nieuwe. */
function pastOp(l, key, n, vandaag, o) {
  const eigen = new Set(o ? boekingen(o) : []), per = new Map(), mijn = new Set();
  for (const b of l.boekingen) if (staatOp(b)) {
    if (eigen.has(b.id)) { mijn.add(b.vluchtId); continue; }
    per.set(b.vluchtId, (per.get(b.vluchtId) || 0) + 1);
    if (b.key === key) per.set(b.vluchtId, Infinity);   // al een andere boeking van dit lid
  }
  return v => teKoop(v, vandaag) && v.verkoop.stoelen - (per.get(v.id) || 0) >= n;
}

/* Hoe staat een richting ervoor? `rest` is het eerste stuk dat nog niet weg is. */
function stand(l, o, r) {
  const vb = V.verbinding(l, o[r]);
  if (!vb) return { weg: true };
  const s = vb.stukken; let rest = s.findIndex(x => !V.weg(x));
  if (rest < 0) return { vb, gevlogen: true, rest: s.length };
  const kapot = s.slice(rest).some(x => x.v.status === 'geannuleerd');
  let gemist = null;
  for (let i = Math.max(1, rest); i < s.length; i++) { const w = V.overstap(s[i - 1], s[i]); if (w && w.teKort) { gemist = i; break; } }
  return { vb, rest, vervallen: kapot, teKort: !kapot && gemist != null, gemist };
}
const probleem = st => !!(st.vervallen || st.teKort);
const eersteKeer = vb => vb.stukken[0].op;
const laatste = vb => vb.stukken[vb.stukken.length - 1];
/* Terug kan pas na de landing; kennen we die niet, dan pas een dag later. */
function volgtOp(heen, terug) {
  const a = laatste(heen).aan;
  return a != null ? eersteKeer(terug) - a >= NA_AANKOMST * 60000 : B.tijden(terug).datum > B.tijden(heen).datum;
}
const pastBijAnder = (l, o, r, vb) => {
  const ander = o[r === 'heen' ? 'terug' : 'heen'] && V.verbinding(l, o[r === 'heen' ? 'terug' : 'heen']);
  return !ander || (r === 'heen' ? volgtOp(vb, ander) : volgtOp(ander, vb));
};
const samen = (st, nieuw) => (st.rest ? { id: st.vb.stukken.slice(0, st.rest).map(x => x.id).concat(nieuw.id).join('+'),
  vluchten: st.vb.vluchten.slice(0, st.rest).concat(nieuw.vluchten), stukken: st.vb.stukken.slice(0, st.rest).concat(nieuw.stukken) } : nieuw);

/* Waar deze order in zijn geheel naartoe kan. Geen aantallen vrije plaatsen: een
   lid krijgt geen schaarste voorgehouden, alleen of het past. */
function alternatieven(l, o, r, vandaag, st = stand(l, o, r)) {
  if (st.weg || st.gevlogen || (st.rest && !probleem(st))) return [];
  const s = st.vb.stukken, voor = st.rest ? s[st.rest - 1] : null;
  if (voor && voor.aan == null) return [];
  const uit = V.zoek(l, { van: voor ? voor.naar : s[0].van, naar: laatste(st.vb).naar, max: V.MAX_VLUCHTEN - st.rest,
    vanaf: voor ? voor.aan + 60 * 60000 : 0, past: pastOp(l, o.key, levend(o).length, vandaag, o) })
    .map(vb => samen(st, vb)).filter(vb => vb.id !== st.vb.id && (!st.rest || V.klopt({ stukken: vb.stukken.slice(st.rest - 1) })) && pastBijAnder(l, o, r, vb));
  return uit.slice(0, OPTIES);
}
/* Een terugreis voor een order die er nog geen heeft. */
function terugOpties(l, o, vandaag) {
  const heen = V.verbinding(l, o.heen);
  if (o.terug || !heen) return [];
  return V.zoek(l, { van: laatste(heen).naar, naar: heen.stukken[0].van, vanaf: eersteKeer(heen), past: pastOp(l, o.key, levend(o).length, vandaag, o) })
    .filter(vb => volgtOp(heen, vb)).slice(0, OPTIES);
}

module.exports = { MAX_REIZIGERS, RICHTINGEN, normaal, bezet, vrij, teKoop, levend, prijsVan, totaal, boekingen, alOp, pastOp, stand, probleem, volgtOp, laatste, alternatieven, terugOpties, pastBijAnder };
