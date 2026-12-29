/* WAAR KAN EEN VLUCHTORDER NOG NAARTOE? Per richting de andere vluchten, en een
   terugreis voor wie er nog geen heeft. Hoe een richting ervoor staat staat in
   ./order-stand, wat een wijziging kost in ./order-rekenen. Puur: lezen op de staat
   die de aanroeper in handen heeft.

   HEEN EN TERUG BLIJVEN ACHTER ELKAAR PASSEN (`grens`). De terugreis begint pas als
   de heenreis geland is. Moet een van de twee toch opnieuw worden gekozen, dan telt
   wat daar nog te kiezen is, en niet wat er staat. Zonder die grens koos een lid iets
   waarna zijn andere reis niet meer kon of alsnog geld kostte, en stond dat er niet
   bij. */
'use strict';

const klok = require('../../lib/klok');
const V = require('./verbinding');
const B = require('./verbinding-beeld');
const { zoek } = require('./verbinding-zoek');
const { DAG, stand, probleem, laatste, gedekt } = require('./order-stand');
const { RICHTINGEN, levend, pastOp, ingecheckt, eersteKeer, klaar } = require('./order-regels');
const OPTIES = 5, DAGEN = 12, UUR = 3600000;

/* Mag een andere heenreis voorbij deze terugreis schuiven? Pas als de airline haar in
   zijn geheel vervangt: vliegt er nog een los stuk van, dan is dat kaartje anders weg. */
const opnieuw = st => gedekt(st).every(d => d && d.geschrapt);
/* Alles wat er in een richting te kiezen is, los van de andere; een keer uitgerekend. */
const vrijUit = (l, o) => { const al = {}; return r => (al[r] = al[r] || alternatieven(l, o, r, null, true)); };
/* Heen: hoe laat hij uiterlijk klaar moet zijn. Terug: vanaf wanneer hij kan gaan. Wie
   al aan zijn terugreis begon, heeft zijn heenreis achter zich. Ging er in de terugreis
   zelf iets mis, dan laat een andere heenreis ook iets over om uit te kiezen. */
function grens(l, o, r, vrij = vrijUit(l, o)) {
  const heen = r === 'heen', a = heen ? 'terug' : 'heen', ander = V.verbinding(l, o[a]);
  if (!ander || (!heen && stand(l, o, r).rest)) return heen ? Infinity : 0;
  const st = stand(l, { [a]: o[a] }, a), kan = probleem(st) ? vrij(a) : [];
  if (heen) return Math.min(opnieuw(st) ? Infinity : eersteKeer(ander), kan.length ? Math.max(...kan.map(eersteKeer)) : Infinity);
  return Math.min(...(kan.length ? kan : [ander]).map(klaar));
}
const pastBijAnder = (l, o, r, vb) => (r === 'heen' ? klaar(vb) <= grens(l, o, r) : eersteKeer(vb) >= grens(l, o, r));

const samen = (st, nieuw) => (st.rest ? { id: st.vb.stukken.slice(0, st.rest).map(x => x.id).concat(nieuw.id).join('+'),
  vluchten: st.vb.vluchten.slice(0, st.rest).concat(nieuw.vluchten), stukken: st.vb.stukken.slice(0, st.rest).concat(nieuw.stukken) } : nieuw);

/* Waar deze order in zijn geheel naartoe kan: de keuzes die het dichtst bij het
   oude vertrek liggen, en van elke andere dag de dichtstbijzijnde, eerst binnen twee
   weken en anders verder. Geen aantallen vrije plaatsen: een lid krijgt geen
   schaarste voorgehouden. Alleen wat ./order-rekenen toelaat staat erbij. `na` is
   de grens hierboven; null is zonder. `alle` geeft de hele lijst en niet de keuze
   eruit. */
function alternatieven(l, o, r, na = grens(l, o, r), alle = false) {
  const st = stand(l, o, r), regels = levend(o);
  if (st.weg || st.gevlogen || (!probleem(st) && (st.rest || ingecheckt(l, regels, [r])))) return [];
  const s = st.vb.stukken, voor = st.rest ? s[st.rest - 1] : null, was = s[st.rest].op, over = s.slice(st.rest), uiterlijk = r === 'heen' && na != null ? na : Infinity;
  if (voor && voor.aan == null) return [];
  /* Wie onderweg is, heeft alleen iets aan wat op zijn landing aansluit, en een terugreis
     begint na de heenreis. De zoeker weet dat vooraf: anders verdringt een vlucht die niet
     kan de route die wel kan. */
  const plaats = pastOp(l, o.key, regels.length, o), haalt = x => { const w = V.overstap(voor, x); return !!w && !w.krap && w.minuten <= V.MAX_WACHT; };
  const basis = { van: voor ? voor.naar : s[0].van, naar: laatste(st.vb).naar, max: V.MAX_VLUCHTEN - st.rest, zonder: over.map(x => x.id).join('+'), vanaf: Math.max(klok.nu(), voor ? voor.aan + UUR : 0, r === 'terug' ? na || 0 : 0),
    past: v => plaats(v) && !(voor && V.norm(V.stuk(v).naar) === V.norm(voor.van)), eerst: voor ? haalt : null };
  const goed = w => zoek(l, Object.assign({}, basis, w)).map(vb => samen(st, vb)).filter(vb => (!st.rest || V.klopt({ stukken: vb.stukken.slice(st.rest - 1) })) && klaar(vb) <= uiterlijk);
  /* Rond het oude vertrek telt elke weg, ook een lange: het kan de enige zijn. */
  const rond = (a, b, alles) => goed({ alles, vanaf: Math.max(basis.vanaf, was - a * DAG), tot: was + b * DAG }), dichtbij = rond(1, 2, true);
  let uit = dichtbij.concat(rond(7, 14).filter(x => !dichtbij.some(y => y.id === x.id)));
  if (!uit.length) uit = goed({ alles: true });
  if (alle) return uit;
  const stuk = vb => vb.stukken[st.rest], afstand = vb => Math.abs(stuk(vb).op - was);
  const rij = uit.sort((a, b) => afstand(a) - afstand(b)), kies = rij.slice(0, OPTIES), dagen = new Set(kies.map(vb => B.dagVan(stuk(vb))));
  for (const vb of rij) if (kies.length < DAGEN && !dagen.has(B.dagVan(stuk(vb)))) { dagen.add(B.dagVan(stuk(vb))); kies.push(vb); }
  return kies.sort((a, b) => stuk(a).op - stuk(b).op);
}
/* EERST DE TERUGREIS. Lukt de heenreis niet meer en past geen andere bij deze
   terugreis, dan is een latere terugreis de weg vooruit. Dit zijn de heenreizen
   die daarna wel kunnen; leeg als het daar niet op vastloopt. */
const naTerug = (l, o, vrij = vrijUit(l, o), heen = alternatieven(l, o, 'heen', grens(l, o, 'heen', vrij))) =>
  (o.terug && !heen.length && probleem(stand(l, o, 'heen')) ? vrij('heen') : []);
/* Wat er per richting te kiezen is. In `balie` de richtingen waar iemand al is
   ingecheckt: daar staat geen keuze, en het scherm zegt waarom. */
function keuzes(l, o) {
  const vrij = vrijUit(l, o), heen = alternatieven(l, o, 'heen', grens(l, o, 'heen', vrij)), terug = o.terug ? alternatieven(l, o, 'terug', grens(l, o, 'terug', vrij)) : [];
  const rustig = st => !st.weg && !st.gevlogen && !st.rest && !probleem(st);
  return { heen, terug, eerstTerug: terug.length > 0 && naTerug(l, o, vrij, heen).length > 0, balie: RICHTINGEN.filter(r => o[r] && rustig(stand(l, o, r)) && ingecheckt(l, levend(o), [r])) };
}
/* Een terugreis voor een order die er nog geen heeft: zes weken lang per dag de
   voordeligste en de snelste. Wat later vertrekt en toch niet later aankomt, gaat voor. */
function terugOpties(l, o) {
  const heen = V.verbinding(l, o.heen);
  if (o.terug || !heen) return [];
  const per = new Map(), van = Math.max(klok.nu(), klaar(heen)), beter = (a, b, f) => !b || f(a) < f(b);
  for (const vb of zoek(l, { van: laatste(heen).naar, naar: heen.stukken[0].van, vanaf: van, tot: van + 42 * DAG, past: pastOp(l, o.key, levend(o).length, o) })) {
    const dag = B.dagVan(vb.stukken[0]), al = per.get(dag) || {};
    per.set(dag, { prijs: beter(vb, al.prijs, V.prijs) ? vb : al.prijs, snel: beter(vb, al.snel, B.duur) ? vb : al.snel });
  }
  return [...new Set([...per.values()].flatMap(x => [x.prijs, x.snel]))].sort((a, b) => eersteKeer(a) - eersteKeer(b));
}

module.exports = { pastBijAnder, naTerug, keuzes, terugOpties };
