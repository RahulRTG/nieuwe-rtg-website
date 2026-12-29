/* De regels van een vluchtorder: hoeveel plaatsen zijn er vergeven, en wat volgt op
   wat. Hoe een reis ervoor staat staat in ./order-stand, waar zij nog naartoe kan in
   ./order-keuzes, wat een wijziging kost in ./order-rekenen. Alles is puur: lezen op
   de staat die de aanroeper in handen heeft.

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
const { DAG, NA_AANKOMST, stand, probleem, laatste, voorbij } = require('./order-stand');
const MAX_REIZIGERS = 9;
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

/* Past een groep van n op deze vlucht? Wie er al op zit, heeft geen nieuwe plek nodig. */
function pastOp(l, key, n, o) {
  const eigen = new Set(o ? boekingen(o) : []), per = new Map(), mijn = new Set();
  for (const b of l.boekingen) if (staatOp(b)) {
    if (eigen.has(b.id)) { mijn.add(b.vluchtId); continue; }
    per.set(b.vluchtId, (per.get(b.vluchtId) || 0) + 1);
    if (b.key === key) per.set(b.vluchtId, Infinity);   // al een andere boeking van dit lid
  }
  return v => teKoop(v) && v.verkoop.stoelen - (per.get(v.id) || 0) >= n;
}

/* Is een van deze reizigers al ingecheckt? Dan kan een eigen wens alleen nog aan
   de balie; het scherm en het rekenen vragen dat allebei hier. */
const ingecheckt = (l, regels, welke) => regels.some(x => welke.some(r => x[r] && x[r].boekingen.some(id => (l.boekingen.find(b => b.id === id) || {}).status === 'ingecheckt')));
const eersteKeer = vb => vb.stukken[0].op;
/* Terug kan pas een uur na de landing; kennen we die niet, dan een etmaal na het vertrek. */
const klaar = heen => { const a = laatste(heen); return a.aan != null ? a.aan + NA_AANKOMST : a.op + DAG; };
const volgtOp = (heen, terug) => eersteKeer(terug) >= klaar(heen);

/* Weg, of er al: dan kan deze vlucht niet meer uitvallen of vertragen. De gate houdt hij nog
   wel (./index, `actief`): een kist met bagage op de band staat er gewoon. */
const GESLOTEN = ['vertrokken', 'geland', 'bagage-op-band', 'afgerond', 'geannuleerd'];
module.exports = { GESLOTEN, MAX_REIZIGERS, RICHTINGEN, isDag, snoei, normaal, bezet, vrij, teKoop, levend, prijsVan, totaal, boekingen, alOp, pastOp, stand, probleem, voorbij, ingecheckt, eersteKeer, klaar, volgtOp, laatste };
