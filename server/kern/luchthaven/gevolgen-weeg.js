/* WAT DOET EEN ANDERE HEENREIS MET EEN ONDERDEEL VAN DE REIS? Puur rekenwerk,
   een onderdeel per keer. Een terugreis die verschuift staat in ./gevolgen-terug.

   EEN VERBLIJF HOORT BIJ EEN NACHT, en welke dat is bepaalt de zin:
     bij een overstap         verschuift of vervalt met die overstap
     voor het vertrek         eindigt op de dag dat u gaat
     de eerste na de landing  begint op de dag dat u landt
     elk later verblijf       blijft staan, tenzij u dan nog niet geland bent
   Wie voor zes uur 's morgens landt, slaapt in de nacht ervoor. Begon een kamer op
   de bestemming al voor de landing (hij schoof bij een eerdere wijziging niet
   mee), dan telt hij ook; een kamer ergens anders niet.

   WENS. Past het niet, dan staat erbij op welke dagen het wel past (`wens`). Dat
   is wat RTG daarna zoekt (./gevolgen); een zin en een zoekvraag die elk hun
   eigen rekensom hebben, lopen een keer uiteen. */
'use strict';

const tz = require('../tijdzone');
const V = require('./verbinding');
const B = require('./verbinding-beeld');
const DAG = 86400000, VOORAF_MS = 2 * 3600000, RIT_MS = 6 * 3600000, VROEG = '06:00';
const N = n => n + (n === 1 ? ' nacht' : ' nachten');
const nachten = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DAG);
const plus = (d, n) => tz.plusDagen(d, n);
const klopt = { uitkomst: 'klopt', uitleg: 'Geen gevolg.' };
const zelf = (uitleg, wens) => Object.assign({ uitkomst: 'zelf', uitleg }, wens ? { wens } : {});
/* De nacht van een landing, en de dag waarop u uw kamer uit gaat. */
const nachtVan = (datum, tijd) => (tijd && tijd < VROEG ? plus(datum, -1) : datum);
const slaapt = v => v.slaapt || v.landt || v.datum;
const uit = v => nachtVan(v.datum, v.tijd);

const landt = v => v.landt || v.datum;
const plaatsIs = (x, stad) => !x.bestemming || !stad || V.norm(x.bestemming) === V.norm(stad);
/* Zeker in deze stad; zonder plaats weten we het niet. */
const staatIn = (x, stad) => !!(x.bestemming && stad) && plaatsIs(x, stad);

/* De tijden van een verbinding (./verbinding-beeld) met wat een verblijf nodig
   heeft: waar hij begint en eindigt, de eerste nacht na de landing, en elke
   nacht bij een overstap. */
function reistijden(vb, stadVan = p => p) {
  const d = B.beeld(vb).delen, aan = d[d.length - 1].aankomst;
  return Object.assign(B.tijden(vb), { uitStad: stadVan(d[0].van), inStad: stadVan(d[d.length - 1].naar), slaapt: aan ? nachtVan(aan.datum, aan.tijd) : null,
    overnacht: d.slice(1).map((x, i) => (x.overstap && x.overstap.nacht ? { plaats: stadVan(x.overstap.plaats), van: nachtVan(d[i].aankomst.datum, d[i].aankomst.tijd), tot: x.vertrek.datum } : null)).filter(Boolean) });
}
/* Langs welke plaatsen gaat een verbinding, en van welke nacht tot welke dag bent u er?
   Laat het lid een route los, dan onthoudt de order dit (./order-wijzig): een kamer bij
   zo'n overstap staat er dan nog, en anders noemt niemand hem meer. */
const langs = vb => { const d = B.beeld(vb).delen; return d.slice(1).map((x, i) => (x.overstap ? { plaats: x.overstap.plaats, van: nachtVan(d[i].aankomst.datum, d[i].aankomst.tijd), tot: x.vertrek.datum } : null)).filter(Boolean); };
/* Hoort dit verblijf bij een overstap van de oude reis? Kennen we de plaats van
   het huis niet, dan telt alleen een verblijf dat voor de landing voorbij is. */
function weegOverstap(x, oud, nieuw) {
  const bij = v => (v.overnacht || []).filter(n => x.tot && (x.bestemming ? plaatsIs(x, n.plaats) : x.tot <= landt(v)));
  const was = bij(oud), dekt = n => (x.van <= n.van && x.tot >= n.tot) || was.some(m => m.van === n.van && m.tot === n.tot);
  if (!was.some(n => x.van < n.tot && x.tot > n.van)) return null;
  if (bij(nieuw).some(dekt)) return klopt;
  const n = bij(nieuw)[0];
  return n ? zelf('Uw nacht bij de overstap valt nu op een andere dag.', { van: n.van, tot: n.tot })
    : zelf('Uw nieuwe reis heeft deze nacht bij de overstap niet meer. Annuleer de kamer.');
}
/* Het einde van een verblijf: tot de dag dat u verder reist. Liep het al langer
   door dan `grens`, dan hoort het bij iets anders. */
function weegEinde(x, oud, nieuw, grens) {
  if (x.van >= nieuw.datum) return zelf('U bent dan al vertrokken.');
  if (nieuw.datum < oud.datum && x.tot > nieuw.datum && x.tot <= grens) return zelf('U vertrekt ' + N(nachten(nieuw.datum, x.tot)) + ' eerder. Meld het hotel dat u eerder weggaat.', { van: x.van, tot: nieuw.datum });
  if (x.tot >= uit(oud) && x.tot < uit(nieuw)) return zelf('U blijft ' + N(nachten(x.tot, uit(nieuw))) + ' langer. Daarvoor heeft u nog geen kamer.', { van: x.van, tot: uit(nieuw) });
  return klopt;
}
/* Een moment op de klok van de zaak zelf. */
const moment = x => { const [u, m] = x.tijd.split(':').map(Number); return tz.moment(x.van, u * 60 + m, x.zone || undefined).getTime(); };

/* Een losse rit vlak voor uw oude vertrek of na uw oude landing hoort meestal bij die
   vlucht. Zeker weten we het niet, maar "geen gevolg" is dan te veel gezegd. */
const KIJK_RIT = { uitkomst: 'nakijken', uitleg: 'Deze rit staat rond uw oude vlucht. Kijk of hij nog past.' };
function ritBij(x, at, oud, nieuw) {
  const eind = v => v.aankomstAt || v.vertrekAt, [a, b] = at < Date.parse(oud.vertrekAt) ? [oud.vertrekAt, nieuw.vertrekAt] : [eind(oud), eind(nieuw)];
  return x.soort === 'rit' && Date.parse(a) !== Date.parse(b) && Math.abs(at - Date.parse(a)) <= RIT_MS;
}

/* `vast`: het eind van het verblijf ligt vast, door de terugreis of door een
   volgend verblijf. Dan schuift alleen het begin. `voor`: voor de nachten hiervoor
   heeft u daar al een kamer. */
function weegVerblijf(x, oud, nieuw, vast, voor) {
  const overstap = weegOverstap(x, oud, nieuw);
  if (overstap) return overstap;
  /* Een kamer op de bestemming zelf hoort nooit bij de nachten voor het vertrek. */
  if (x.tot && x.van < oud.datum && x.tot <= landt(oud) && !(x.bestemming && oud.inStad && plaatsIs(x, oud.inStad))) return weegEinde(x, oud, nieuw, landt(oud));
  /* Landt u 's nachts en boekte u pas vanaf die dag, dan blijft dat de maat. */
  const maat = landt(oud) !== slaapt(oud) && x.van === landt(oud) ? landt : slaapt, van = maat(oud), naar = maat(nieuw);
  if (x.van < van && !plaatsIs(x, oud.inStad)) return klopt;
  const tot = x.tot ? (vast ? x.tot : plus(naar, nachten(x.van, x.tot))) : null, wens = tot && tot > naar ? { van: naar, tot } : null;
  if (x.tot && x.tot <= naar) return zelf('Dit verblijf is voorbij voordat u aankomt.', wens);
  if (naar > van && x.van < naar) return zelf('U komt ' + N(nachten(x.van, naar)) + ' later aan. Vraag het hotel de kamer vast te houden.', wens);
  if (naar < van && x.van > naar && x.van <= van && !voor) return zelf('U bent er ' + N(nachten(naar, x.van)) + ' eerder. Voor die tijd heeft u hier nog geen kamer.', wens);
  return klopt;
}
/* De oude en de nieuwe heenreis (null = de reis vervalt). Wat na uw nieuwe landing
   op uw bestemming is, of voor uw nieuwe vertrek thuis, past al. */
function weeg(x, oud, nieuw, vast, voor) {
  if (!nieuw) return zelf('Dit blijft staan. Annuleer het apart als u niet gaat.');
  if (x.soort === 'verblijf') return weegVerblijf(x, oud, nieuw, vast, voor);
  if (!x.tijd) {
    const [a, b] = [oud.datum, nieuw.datum].sort();
    return x.van >= a && x.van <= b ? { uitkomst: 'nakijken', uitleg: 'Hier staat geen tijd bij. Kijk of het nog past.' } : klopt;
  }
  const o = Date.parse(oud.vertrekAt), n = Date.parse(nieuw.vertrekAt), land = nieuw.aankomstAt ? Date.parse(nieuw.aankomstAt) : null, at = moment(x), wens = schuif(x, oud, nieuw);
  if (at >= n - VOORAF_MS && at < (land || n)) return zelf('Dit valt tijdens uw nieuwe vlucht of vlak ervoor.', wens);
  if (n > o && at >= o && at < n) return staatIn(x, nieuw.uitStad) && !staatIn(x, nieuw.inStad) ? klopt : zelf('Op dit moment bent u nog niet vertrokken.', wens);
  if (n < o && at >= n && at < o) return land && staatIn(x, nieuw.inStad) ? klopt : zelf('Op dit moment bent u al op reis.', wens);
  if (ritBij(x, at, oud, nieuw)) return KIJK_RIT;
  if (!land && at >= n && x.van === nieuw.datum) return { uitkomst: 'nakijken', uitleg: 'We weten niet hoe laat u landt. Kijk of u dit haalt.' };
  return klopt;
}
/* Kunt u op dit moment bij deze zaak zijn? Op uw bestemming na de landing, thuis tot
   vlak voor uw vertrek, en overal tot vlak voor uw terugreis. */
function haalbaar(x, at, heen, terug) {
  if (terug && at >= Date.parse(terug.vertrekAt) - VOORAF_MS) return false;
  if (staatIn(x, heen.inStad)) return !heen.aankomstAt || at >= Date.parse(heen.aankomstAt);
  return !staatIn(x, heen.uitStad) || at < Date.parse(heen.vertrekAt) - VOORAF_MS;
}
/* Dezelfde dag van de reis, gerekend vanaf de landing. */
function schuif(x, oud, nieuw) {
  const n = nachten(slaapt(oud), slaapt(nieuw));
  return n ? { van: plus(x.van, n), tot: null } : null;
}
/* Welke kamers hebben voor de nieuwe nachten al bedden genoeg? Elke bijgeboekte kamer
   die in dezelfde stad aansluit telt voor zoveel mensen als erin passen, liefst voor
   dezelfde kamer, en ze mogen het samen doen. Weten we van een van de twee niet voor
   hoeveel hij is, dan dekt hij er een. */
function sluitAan(kamers, past) {
  const bij = new Set(), vol = new Map();
  for (const zelfde of [true, false]) for (const x of kamers.filter(k => !bij.has(k))) {
    const erin = new Map(); let nog = x.personen || 1;
    for (const k of kamers.filter(k => k !== x && staatIn(k, x.bestemming) && past(x, k) && (!zelfde || k.titel === x.titel))) {
      const vrij = x.personen && k.personen ? k.personen - (vol.get(k) || 0) : vol.has(k) ? 0 : Infinity;
      if (nog > 0 && vrij > 0) { erin.set(k, vrij === Infinity ? vrij : (vol.get(k) || 0) + Math.min(nog, vrij)); nog -= vrij; }
    }
    if (nog <= 0) { bij.add(x); erin.forEach((n, k) => vol.set(k, n)); }
  }
  return bij;
}
module.exports = { weeg, weegOverstap, weegEinde, schuif, haalbaar, sluitAan, reistijden, langs, moment, landt, slaapt, plaatsIs, staatIn, plus, nachten, zelf, klopt, ritBij, KIJK_RIT, N, VOORAF_MS };
