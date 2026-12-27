/* VERBINDINGEN ZOEKEN, ronde voor ronde: na ronde k kennen we per laatste vlucht
   de beste wegen met k vluchten.

   WAT WE MOGEN WEGLATEN. Een weg valt alleen af als een andere met dezelfde
   laatste vlucht op ALLES minstens zo goed is waar we later op aanraden: later
   weg, niet duurder, niet meer risico, niet meer last, en zonder ergens geweest
   te zijn waar deze niet was (die plaats kan hij later nog nodig hebben). Een
   maat die hier ontbreekt, maakt de aanbeveling stil slechter.

   DE GRENS is een noodrem: per laatste vlucht houden we er hoogstens `ruimte`
   over. Van elke maat blijft de beste staan (bij gemak telt GEMAK korter reizen
   als een last minder). De rest ligt gespreid over het vertrek: de goedkoopste
   zijn vaak de vroegste, en die raden we later niet aan omdat ze te lang duren.

   TE LANG is een weg met twee of meer overstappen die al MAX_KEER zo lang duurt als
   de snelste route van die dag: die raden we nooit aan (./verbinding-beeld). Hij
   blijft gewoon staan, maar is er geen ruimte, dan gaat hij als eerste weg; en zijn
   er meer dan DRUK wegen tegelijk, dan rekenen we hem niet verder uit. Met `alles`
   wel: wie gestrand is heeft misschien niets aan de snelste, en deze is dan zijn
   enige weg. PER DAG, want een snelle vlucht van volgende week zegt niets over
   vandaag. De dag is die op de plaats van vertrek, zoals het lid hem kiest.

   Het zoeken leest alleen, en hoort dus niet binnen een schrijftransactie. */
'use strict';

const V = require('./verbinding');
const tz = require('../tijdzone');
const { norm, stuk } = V;
const MIN = 60000, GEMAK = 3 * 3600000, MAX_KEER = 3, DRUK = 200;
const ruimte = vluchten => (vluchten <= 2 ? 32 : vluchten === 3 ? 12 : 6);

/* Dezelfde maten als de aanbevelingen (./verbinding-beeld). */
const risicoVan = o => (o.beschermd ? 0 : 3) + (o.wissel ? 1 : 0) + (o.minuten < 1.5 * o.minimaal ? 1 : 0);
const lastVan = o => (o.nacht === false ? 0 : 3) + (o.wissel ? 3 : 0) + (o.bagage === 'ophalen' ? 1 : 0);

const verslaat = (y, n) => y.op >= n.op && y.prijs <= n.prijs && y.risico <= n.risico && y.last <= n.last;
const binnen = (y, n) => y.langs.every(p => n.langs.includes(p));

function erbij(al, nieuw, teLang) {
  if (al.some(y => !y.eigen && verslaat(y, nieuw) && binnen(y, nieuw))) return al;
  let rij = (nieuw.eigen ? al : al.filter(y => !(verslaat(nieuw, y) && binnen(nieuw, y)))).concat(nieuw);
  const plek = ruimte(nieuw.rij.length);
  if (rij.length > plek && !rij.every(teLang)) rij = rij.filter(r => !teLang(r));
  if (rij.length <= plek) return rij;
  const beste = f => rij.reduce((a, b) => ((f(b) - f(a) || b.prijs - a.prijs || a.op - b.op) < 0 ? b : a));
  const vast = new Set([beste(r => -r.op), beste(r => r.prijs), beste(r => r.risico), beste(r => r.last - r.op / GEMAK)]);
  const rest = rij.filter(r => !vast.has(r)).sort((a, b) => a.op - b.op), n = plek - vast.size;
  return [...vast, ...Array.from({ length: n }, (_, i) => rest[Math.floor(i * rest.length / n)])];
}

/* Uit welke plaatsen is het doel nog te halen, en met hoeveel vluchten minstens? */
function naarDoel(s, doel) {
  const vanuit = new Map(), ver = new Map([[doel, 0]]);
  for (const x of s) { if (!vanuit.has(x.pNaar)) vanuit.set(x.pNaar, new Set()); vanuit.get(x.pNaar).add(x.pVan); }
  let rand = [doel];
  while (rand.length) { const volgende = []; for (const p of rand) for (const q of vanuit.get(p) || []) if (!ver.has(q)) { ver.set(q, ver.get(p) + 1); volgende.push(q); } rand = volgende; }
  return ver;
}
/* De eerste vlucht na dit moment, in een rij op volgorde van vertrek. */
function vanaf(rij, op) {
  let a = 0, b = rij.length;
  while (a < b) { const m = (a + b) >> 1; if (rij[m].op <= op) a = m + 1; else b = m; }
  return a;
}

/* `past(v)` zegt of er plaats is voor iedereen, `eerst` keurt de eerste vlucht,
   en `zonder` is de verbinding die het lid al heeft: die is zelf geen keuze en
   mag dus ook geen andere wegdrukken. Een weg die er het begin van is, heet
   daarom `eigen`. Wie een paar keer na elkaar zoekt, geeft zijn `stukken` zelf
   mee: hun tijden uitrekenen kost meer dan het zoeken. */
function zoek(l, w) {
  const doel = norm(w.naar), start = norm(w.van), max = Math.min(V.MAX_VLUCHTEN, w.max || V.MAX_VLUCHTEN);
  const s = (w.stukken || l.vluchten.filter(v => w.past(v)).map(stuk)).filter(x => x.van && x.op >= (w.vanaf || 0) && (!w.tot || x.op <= w.tot))
    .map(x => Object.assign(x, { pVan: norm(x.van), pNaar: norm(x.naar), prijs: x.v.verkoop.prijs }));
  const ver = naarDoel(s, doel), al = w.zonder ? w.zonder.split('+') : [];
  if (!ver.has(start)) return [];
  const per = new Map(), klaar = [], bekend = new Map();
  for (const x of s) if (ver.has(x.pNaar)) { if (!per.has(x.pVan)) per.set(x.pVan, []); per.get(x.pVan).push(x); }
  for (const rij of per.values()) rij.sort((a, b) => a.op - b.op);
  const tussen = (a, b) => { const k = a.id + '>' + b.id; if (!bekend.has(k)) { const o = V.overstap(a, b); bekend.set(k, o.krap ? null : { risico: risicoVan(o), last: lastVan(o) }); } return bekend.get(k); };

  const snelst = new Map(), snel = r => (snelst.has(r.dag) ? snelst.get(r.dag) : Infinity);
  let ronde = new Map((per.get(start) || []).filter(x => x.pNaar !== start && (!w.eerst || w.eerst(x)))
    .map(x => [x, [{ rij: [x], op: x.op, dag: tz.datumIn(new Date(x.op), x.zoneVan), prijs: x.prijs, eigen: al[0] === x.id, risico: 0, last: 0, langs: [start, x.pNaar] }]]));
  for (let k = 1; k <= max && ronde.size; k++) {
    const volgende = new Map();
    let open = 0;
    for (const [laatst, wegen] of ronde) if (laatst.pNaar !== doel) open += wegen.length;
      else for (const r of wegen) { klaar.push(r); if (laatst.aan != null) snelst.set(r.dag, Math.min(snel(r), laatst.aan - r.op)); }
    for (const [laatst, wegen] of ronde) {
      if (laatst.pNaar === doel || k === max || laatst.aan == null) continue;
      const rij = per.get(laatst.pNaar) || [];
      for (let i = vanaf(rij, laatst.aan); i < rij.length && rij[i].op - laatst.aan <= V.MAX_WACHT * MIN; i++) {
        const x = rij[i];
        if (ver.get(x.pNaar) > max - k - 1) continue;
        const o = tussen(laatst, x); if (!o) continue;
        const teLang = r => k > 1 && x.aan != null && x.aan - r.op > MAX_KEER * snel(r);
        for (const r of wegen) if (!r.langs.includes(x.pNaar) && !(open > DRUK && !w.alles && teLang(r))) volgende.set(x, erbij(volgende.get(x) || [], { rij: r.rij.concat(x), op: r.op, dag: r.dag, prijs: r.prijs + x.prijs,
          eigen: r.eigen && al[k] === x.id, risico: r.risico + o.risico, last: r.last + o.last, langs: r.langs.concat(x.pNaar) }, teLang));
      }
    }
    ronde = volgende;
  }
  /* Wat in alles slechter is dan een ander is geen keuze. Een rechtstreekse
     vlucht blijft altijd staan, en een onbekende landing verslaat niemand. */
  const eind = r => r.rij[r.rij.length - 1].aan || Infinity;
  const beter = (a, b) => a !== b && eind(a) < Infinity && verslaat(a, b) && eind(a) <= eind(b) && a.rij.length <= b.rij.length &&
    (a.op > b.op || eind(a) < eind(b) || a.prijs < b.prijs || a.risico < b.risico || a.last < b.last || a.rij.length < b.rij.length);
  const mee = klaar.filter(r => !(r.eigen && r.rij.length === al.length));
  return mee.filter(b => !(b.rij.length > 1 && mee.some(a => beter(a, b)))).sort((a, b) => a.op - b.op || a.rij.length - b.rij.length)
    .map(r => ({ id: r.rij.map(x => x.id).join('+'), vluchten: r.rij.map(x => x.v), stukken: r.rij }));
}
module.exports = { zoek, risicoVan, lastVan, GEMAK, MAX_KEER };
