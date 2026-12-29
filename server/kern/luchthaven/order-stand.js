/* HOE STAAT EEN RICHTING ERVOOR, en waar staat de airline voor in? Waar een reis
   daarna naartoe kan staat in ./order-keuzes, wat dat kost in ./order-geld. Puur:
   leest op de staat die de aanroeper in handen heeft.

   GEMIST IS NIET GEVLOGEN. Vertrekt een vlucht zonder de reiziger, dan strandt hij
   daar, en zoekt RTG verder vanaf die plaats. Dat duurt een etmaal: of iemand een
   te korte overstap toch haalde weten we niet, en een reis van vorige week is
   gewoon gevlogen.

   HEEN EN TERUG HOREN BIJ ELKAAR. Landt de heenreis te laat, dan mist de reiziger
   ook zijn terugreis. Is er een stuk van geschrapt, dan zegt die landing niets. Miste
   hij een overstap, dan ook niet zolang de terugreis nog moet gaan: hij zit niet in die
   laatste vlucht, en kiest een andere. Lukt de heenreis niet door de airline, en staat
   zij ook voor de terugreis in, dan gaat die zo nodig kosteloos mee (`mee`). De
   terugreis zelf blijft dan `actief`: zij vliegt nog. */
'use strict';

const klok = require('../../lib/klok');
const V = require('./verbinding');
const DAG = 86400000, NA_AANKOMST = 60 * 60000;

const probleem = st => !!(st.vervallen || st.teKort);
const laatste = vb => vb.stukken[vb.stukken.length - 1];
/* Dezelfde airline of afspraak. Dat hangt niet van de klok af, dus ook zonder
   bekende landing is het te zeggen. */
const beschermd = (a, b) => V.overstap(Object.assign({}, a, { aan: b.op }), b).beschermd;
/* Een etmaal na het gemiste vertrek. Landt de reiziger zelf pas daarna, dan krijgt
   hij zijn etmaal vanaf de landing. */
const nogGemist = (aan, op) => klok.nu() < (aan < op + DAG ? op : aan) + DAG;

/* Welke stukken vanaf `rest` boekt de airline kosteloos om? Per stuk het blok waar
   het in zit (alles wat er beschermd aan vastzit) en of zij in dat blok iets
   schrapte; null is niet gedekt. */
function gedekt(st) {
  const s = st.vb.stukken, over = s.map((x, i) => (i ? V.overstap(s[i - 1], x) : st.vooraf ? { teKort: true, beschermd: beschermd(st.vooraf, x) } : null)), blok = [], mist = new Set(), weg = new Set();
  let n = 0;
  over.forEach((o, i) => { if (i && !(o && o.beschermd)) n++; blok.push(n); });
  s.forEach((x, i) => {
    if (i < st.rest) return;
    if (x.v.status === 'geannuleerd') weg.add(blok[i]);
    else if (over[i] && over[i].teKort && over[i].beschermd) mist.add(blok[i]);
  });
  return s.map((x, i) => (i >= st.rest && (mist.has(blok[i]) || weg.has(blok[i])) ? { blok: blok[i], geschrapt: weg.has(blok[i]) } : null));
}

/* `rest` is het eerste stuk dat nog niet gevlogen is, `gemist` het eerste dat de
   reiziger niet haalt. `teLaat`: de heenreis landt te laat voor de terugreis.
   `vooraf` is dan het laatste stuk van de heenreis. `verlopen`: hij miste iets en het
   etmaal is om. Dat is voorbij, en niet opgelost. */
function stand(l, o, r) {
  const vb = V.verbinding(l, o[r]);
  if (!vb) return { weg: true };
  const s = vb.stukken, heen = r === 'terug' ? stand(l, o, 'heen') : null, komt = heen && heen.vb ? laatste(heen.vb) : null;
  const mist = i => { const w = i ? V.overstap(s[i - 1], s[i]) : null; return !!(w && w.teKort); };
  const laat = !!(komt && !heen.vervallen && !(heen.teKort && !V.weg(s[0])) && komt.v.status !== 'geannuleerd' && komt.aan != null && s[0].op - komt.aan < NA_AANKOMST / 2), teLaat = laat && (!V.weg(s[0]) || nogGemist(komt.aan, s[0].op));
  const rest = teLaat ? 0 : s.findIndex((x, i) => !V.weg(x) || (mist(i) && nogGemist(s[i - 1].aan, x.op)));
  const verlopen = !teLaat && (laat || s.slice(0, rest < 0 ? s.length : rest).some((x, i) => mist(i)));
  if (rest < 0) return { vb, gevlogen: true, rest: s.length, verlopen };
  const kapot = s.slice(rest).some(x => x.v.status === 'geannuleerd'), eerste = teLaat ? 0 : s.findIndex((x, i) => i >= rest && mist(i)), gemist = eerste < 0 ? null : eerste;
  const mee = !!(komt && !teLaat && !rest && probleem(heen) && gedekt(heen).pop() && beschermd(komt, s[0]));
  return { vb, rest, verlopen, vervallen: kapot, teKort: !kapot && gemist != null, gemist, teLaat, mee, vooraf: teLaat || mee ? komt : null };
}

/* Is de reis voorbij? Een etmaal na de laatste landing (of, als we die niet
   kennen, twee na het vertrek); zolang kan wie strandde nog omboeken. */
function voorbij(l, o) {
  const s = ['heen', 'terug'].map(r => V.verbinding(l, o[r])).filter(Boolean).flatMap(vb => vb.stukken);
  return o.status === 'geannuleerd' || Math.max(0, ...s.map(x => (x.aan == null ? x.op + DAG : x.aan))) + DAG < klok.nu();
}

module.exports = { DAG, NA_AANKOMST, stand, probleem, laatste, beschermd, gedekt, voorbij };
