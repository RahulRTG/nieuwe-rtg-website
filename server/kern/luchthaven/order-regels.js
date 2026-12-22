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

const klok = require('../../lib/klok');
const V = require('./verbinding');
const B = require('./verbinding-beeld');
const { zoek } = require('./verbinding-zoek');
const MAX_REIZIGERS = 9, OPTIES = 5, NA_AANKOMST = 60, UUR = 3600000, DAG = 24 * UUR;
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
/* Een dag die bestaat: 31 februari is er geen. */
const isDag = d => /^\d{4}-\d{2}-\d{2}$/.test(String(d || '')) && !Number.isNaN(Date.parse(d)) && new Date(Date.parse(d)).toISOString().slice(0, 10) === String(d);
/* De lijsten hebben een grens. Weg gaat alleen wat klaar is: een vlucht waar nog
   een levende order of boeking aan hangt, blijft altijd staan. */
function snoei(l, vluchten = 5000, boekingen = 50000) {
  const dun = (rij, max, mag) => { for (let i = rij.length - 1; i >= 0 && rij.length > max; i--) if (mag(rij[i])) rij.splice(i, 1); };
  if (l.boekingen.length > boekingen) dun(l.boekingen, boekingen, b => b.status === 'geannuleerd' && !l.koffers.some(k => k.boekingId === b.id));
  if (l.vluchten.length <= vluchten) return;
  const vast = new Set(l.boekingen.filter(staatOp).map(b => b.vluchtId)), oud = klok.nu() - 2 * DAG;
  for (const o of l.orders || []) if (o.status === 'actief') for (const id of [o.vluchtId, ...V.ids(o.heen), ...V.ids(o.terug)]) vast.add(id);
  dun(l.vluchten, vluchten, v => !vast.has(v.id) && (Date.parse(v.datum) < oud || v.status === 'geannuleerd'));
}
const bezet = (l, vluchtId) =>
  l.boekingen.filter(b => b.vluchtId === vluchtId && b.status !== 'geannuleerd').length;
const vrij = (l, v) => (v.verkoop ? Math.max(0, v.verkoop.stoelen - bezet(l, v.id)) : 0);
const { teKoop } = V;
const levend = o => o.reizigers.filter(r => !r.weg);
/* Een reiziger heeft per richting zijn boekingen, met per stuk wat hij betaalde.
   `kwijt` is geld voor vluchten die verloren gingen: het hoort bij wat de reis
   kostte, en het komt nooit meer als tegoed of terugbetaling terug. */
const prijsVan = deel => (deel ? deel.prijzen.reduce((a, b) => a + b, 0) + (deel.kwijt || 0) : 0);
const totaal = o => levend(o).reduce((som, r) => som + prijsVan(r.heen) + prijsVan(r.terug), 0);
const boekingen = o => o.reizigers.flatMap(r => r.heen.boekingen.concat(r.terug ? r.terug.boekingen : []));
const staatOp = b => b.status !== 'geannuleerd';
const alOp = (l, key, vluchtId, eigen) =>
  l.boekingen.some(b => b.key === key && b.vluchtId === vluchtId && staatOp(b) && !(eigen && eigen.has(b.id)));

/* Past een groep van n op deze vlucht? De eigen plaatsen van deze order tellen
   mee: wie er al op zit, hoeft er geen nieuwe. */
function pastOp(l, key, n, o) {
  const eigen = new Set(o ? boekingen(o) : []), per = new Map(), mijn = new Set();
  for (const b of l.boekingen) if (staatOp(b)) {
    if (eigen.has(b.id)) { mijn.add(b.vluchtId); continue; }
    per.set(b.vluchtId, (per.get(b.vluchtId) || 0) + 1);
    if (b.key === key) per.set(b.vluchtId, Infinity);   // al een andere boeking van dit lid
  }
  return v => teKoop(v) && v.verkoop.stoelen - (per.get(v.id) || 0) >= n;
}

/* Hoe staat een richting ervoor? `rest` is het eerste stuk dat nog niet weg is.
   `teLaat`: de heenreis landt door vertraging te laat voor de terugreis. */
function stand(l, o, r) {
  const vb = V.verbinding(l, o[r]);
  if (!vb) return { weg: true };
  const s = vb.stukken, rest = s.findIndex(x => !V.weg(x));
  if (rest < 0) return { vb, gevlogen: true, rest: s.length };
  const kapot = s.slice(rest).some(x => x.v.status === 'geannuleerd');
  let gemist = null;
  for (let i = Math.max(1, rest); i < s.length; i++) { const w = V.overstap(s[i - 1], s[i]); if (w && w.teKort) { gemist = i; break; } }
  const heen = r === 'terug' && !rest ? V.verbinding(l, o.heen) : null, komt = heen && laatste(heen);
  const teLaat = !!(komt && komt.v.status !== 'geannuleerd' && komt.aan != null && s[0].op - komt.aan < NA_AANKOMST * 60000 / 2);
  if (teLaat) gemist = 0;
  return { vb, rest, vervallen: kapot, teKort: !kapot && gemist != null, gemist, teLaat, vooraf: teLaat ? komt : null };
}
const probleem = st => !!(st.vervallen || st.teKort);
const eersteKeer = vb => vb.stukken[0].op;
const laatste = vb => vb.stukken[vb.stukken.length - 1];
/* Terug kan pas na de landing; kennen we die niet, dan een etmaal na het vertrek. */
function volgtOp(heen, terug) {
  const a = laatste(heen);
  return eersteKeer(terug) >= (a.aan != null ? a.aan + NA_AANKOMST * 60000 : a.op + DAG);
}
const pastBijAnder = (l, o, r, vb) => {
  const ander = o[r === 'heen' ? 'terug' : 'heen'] && V.verbinding(l, o[r === 'heen' ? 'terug' : 'heen']);
  return !ander || (r === 'heen' ? volgtOp(vb, ander) : volgtOp(ander, vb));
};
const samen = (st, nieuw) => (st.rest ? { id: st.vb.stukken.slice(0, st.rest).map(x => x.id).concat(nieuw.id).join('+'),
  vluchten: st.vb.vluchten.slice(0, st.rest).concat(nieuw.vluchten), stukken: st.vb.stukken.slice(0, st.rest).concat(nieuw.stukken) } : nieuw);

/* Waar deze order in zijn geheel naartoe kan: de keuzes die het dichtst bij het
   oude vertrek liggen, eerst binnen twee weken en anders verder. Geen aantallen
   vrije plaatsen: een lid krijgt geen schaarste voorgehouden, alleen of het past. */
function alternatieven(l, o, r, st = stand(l, o, r)) {
  if (st.weg || st.gevlogen || (st.rest && !probleem(st))) return [];
  const s = st.vb.stukken, voor = st.rest ? s[st.rest - 1] : null, was = s[st.rest].op, over = s.slice(st.rest);
  if (voor && voor.aan == null) return [];
  const basis = { van: voor ? voor.naar : s[0].van, naar: laatste(st.vb).naar, max: V.MAX_VLUCHTEN - st.rest, zonder: over.map(x => x.id).join('+'),
    vanaf: Math.max(klok.nu(), voor ? voor.aan + UUR : 0), past: pastOp(l, o.key, levend(o).length, o) };
  const goed = w => zoek(l, w).map(vb => samen(st, vb)).filter(vb => (!st.rest || V.klopt({ stukken: vb.stukken.slice(st.rest - 1) })) && pastBijAnder(l, o, r, vb));
  let uit = goed(Object.assign({}, basis, { vanaf: Math.max(basis.vanaf, was - 7 * DAG), tot: was + 14 * DAG }));
  if (!uit.length) uit = goed(basis);
  const afstand = vb => Math.abs(vb.stukken[st.rest].op - was);
  return uit.sort((a, b) => afstand(a) - afstand(b)).slice(0, OPTIES).sort((a, b) => a.stukken[st.rest].op - b.stukken[st.rest].op);
}
/* Een terugreis voor een order die er nog geen heeft: per dag de voordeligste,
   zodat er ook een latere dag te kiezen is. */
function terugOpties(l, o) {
  const heen = V.verbinding(l, o.heen);
  if (o.terug || !heen) return [];
  const per = new Map(), van = Math.max(klok.nu(), eersteKeer(heen));
  for (const vb of zoek(l, { van: laatste(heen).naar, naar: heen.stukken[0].van, vanaf: van, tot: van + 45 * DAG, past: pastOp(l, o.key, levend(o).length, o) })) {
    const dag = B.tijden(vb).datum, al = per.get(dag);
    if (volgtOp(heen, vb) && (!al || V.prijs(vb) < V.prijs(al))) per.set(dag, vb);
  }
  return [...per.values()].slice(0, 2 * OPTIES);
}

module.exports = { MAX_REIZIGERS, RICHTINGEN, isDag, snoei, normaal, bezet, vrij, teKoop, levend, prijsVan, totaal, boekingen, alOp, pastOp, stand, probleem, volgtOp, laatste, alternatieven, terugOpties, pastBijAnder };
