'use strict';
/* De codec van ./deelrijen.js, zonder database: het plan (welke rijen een save
   van een omgezette collectie schrijft, tegen het memo). ./deelrijen.js doet
   het formaat, het register en de rijen op schijf; het samenstellen (rijen
   terug naar de tekst) staat in ./deelrijen-samenstel.js.

   HET SKELET is JSON.stringify van de collectie waarin elke gesplitste
   container is vervangen door een lege van zijn soort. De replacer herkent de
   plek aan de identiteit van de houder plus de sleutel. Wordt een houder niet
   of meer dan een keer geserialiseerd (een gedeelde verwijzing), dan splitsen
   we dat deel niet: anders stond ook de tweede plek leeg in het skelet. Een pad
   dat bij deze save niet zijn soort heeft, splitsen we evenmin; het blijft in
   het skelet en zijn rijen gaan weg.

   PER LID vergelijken we de tekst met het memo: alleen nieuwe en gewijzigde
   leden worden geschreven, verdwenen leden gewist. 'volg' is bij een lijst de
   index; bij een kaart houdt een bestaand id hem en krijgt een nieuw max+1. JSON zet sleutels die een
   array-index zijn altijd vooraan, oplopend; de rest houdt de invoegvolgorde.
   Staat zo'n sleutel niet meer na zijn voorganger (gewist en opnieuw gezet),
   dan krijgt hij een nieuwe volg, en alles wat daarna komt ook: dat is dan
   eveneens na die wissel gezet.

   CANONIEK heet een tekst die na ontleden en opnieuw serialiseren letterlijk
   terugkomt (zie de kop van ./deelrijen-samenstel.js). Het skelet toetsen we
   bij ELK plan dat splitst, ook als het de tekst uit het memo is: een commit
   zonder gesplitst deel schrijft de hele tekst ongetoetst als skelet. Een
   ledentekst toetsen we als hij nieuw is of afwijkt van het memo; een
   ongewijzigde is in een eerder plan getoetst of stond zo in de rijen. Is het
   skelet niet canoniek, dan splitst die save niets en staat de hele tekst
   letterlijk in het skelet; is een ledentekst het niet, dan gaat zijn deel
   terug in het skelet. `ser` krijgt het lid zoals het in de container staat
   (./mutatietracker.js, serialiseerLid). Dit is geen bewijs voor elke waarde.
   Getoetst zijn JSON.rawJSON als '1.0', '1e400', '-0', een escape en een
   groot geheel getal, als veld van het skelet, als lid en dieper, ook achter
   een trackerproxy (test/deelrijen-sqlite.test.js deel 7 en 8,
   test/deelrijen-opslag.test.js).

   Het memo verandert alleen in bevestig(), dus na de COMMIT. Een ROLLBACK laat
   het staan, net als laatsteJson in ./sqlite-save.js. */
const { SKELET, vormVan, plek, samenstel } = require('./deelrijen-samenstel');

// Een eigen sleutel die JSON vooraan zet: een array-index onder 2^32 - 1.
const isIndex = k => k === String(k >>> 0) && k !== '4294967295';

/* De id-kolom is TEXT en node:sqlite schrijft UTF-8: een losse surrogaat in
   een sleutel wordt daar U+FFFD, en twee zulke ids vallen samen (ook in de
   aad). Zo'n kaart splitsen we in die commit dus niet; in het skelet staat
   hij als JSON-escape en blijft hij exact. */
const gaafKaart = c => Object.keys(c).every(k => k.isWellFormed());
/* Een toJSON (eigen of geerfd, ook Date) krijgt van JSON.stringify de sleutel
   van het lid, los alleen ''. Zo'n deel splitsen we in die save niet. */
const metToJSON = v => (Object(v) === v || typeof v === 'bigint') && typeof v.toJSON === 'function';
// Komt deze tekst na ontleden en opnieuw serialiseren letterlijk terug?
const kanon = t => JSON.stringify(JSON.parse(t)) === t;

function skelet(waarde, defs, ser) {
  const w = Object.create(null);
  w[''] = waarde;
  let actief = [];
  for (const d of defs) {
    const p = plek(w, d.pad);
    if (p && vormVan(p.c) === d.soort && (d.soort === 'lijst' || gaafKaart(p.c))) actief.push({ d, p });
  }
  for (;;) {
    if (!actief.length) return { tekst: ser(waarde), actief };
    const per = new Map();
    for (const a of actief) {
      a.n = 0;
      if (!per.has(a.p.h)) per.set(a.p.h, new Map());
      per.get(a.p.h).set(a.p.k, a);
    }
    const t = JSON.stringify(w, function (k, v) {
      const a = per.get(this)?.get(k);
      if (!a) return v;
      a.n++;
      return a.d.soort === 'lijst' ? [] : {};
    });
    const goed = actief.filter(a => a.n === 1);
    // '{"":' + tekst + '}': de wikkel eraf
    if (goed.length === actief.length) return { tekst: t.slice(4, -1), actief };
    actief = goed;
  }
}

/* Het plan voor een save. `ser`: de serializer per lid (JSON.stringify of
   gelijkwaardig). `lengte`: die van de hele tekst, voor voorcheck.onthoud,
   zonder die te bouwen. Zonder memo wist `alles` eerst elke rij. */
function plan(sleutel, defs, waarde, memo, ser = JSON.stringify) {
  const sk = skelet(waarde, defs, ser), nieuw = !memo || memo.skelet !== sk.tekst;
  if (sk.actief.length && !kanon(sk.tekst)) return plan(sleutel, [], waarde, memo, ser);
  const oud = memo ? memo.delen : new Map();
  const delen = sk.actief.map(a => a.d.naam);
  const uit = { sleutel, skelet: sk.tekst, skeletNieuw: nieuw,
    delen, zet: [], weg: [], wegDelen: [...oud.keys()].filter(n => !delen.includes(n)),
    alles: !memo, lengte: sk.tekst.length };
  for (const { d, p: { c } } of sk.actief) {
    const m = oud.get(d.naam), rij = m ? m.rij : new Map(), zonder = () => plan(sleutel, defs.filter(x => x !== d), waarde, memo, ser);
    let n = 0, len = 0;
    if (d.soort === 'lijst') {
      for (let i = 0; i < c.length; i++, n++) {
        const lid = c[i];
        if (metToJSON(lid)) return zonder();
        const id = String(i), t = ser(lid) ?? 'null';
        if (rij.get(id)?.t !== t) { if (!kanon(t)) return zonder(); uit.zet.push([d.naam, id, i, t]); }
        len += t.length;
      }
      for (let i = c.length; i < rij.size; i++) uit.weg.push([d.naam, String(i)]);
    } else {
      const gezien = new Set();
      let max = m ? m.max : -1, vorige = -1, bekend = 0;
      for (const id of Object.keys(c)) {
        const lid = c[id];
        if (metToJSON(lid)) return zonder();
        const t = ser(lid);
        if (t === undefined) continue;
        const e = rij.get(id), idx = isIndex(id);
        const v = e && (idx || e.v > vorige) ? e.v : ++max;
        if (!idx) vorige = v;
        if (e) bekend++;
        if (e?.t !== t && !kanon(t)) return zonder();
        if (!e || e.t !== t || e.v !== v) uit.zet.push([d.naam, id, v, t]);
        gezien.add(id);
        len += JSON.stringify(id).length + 1 + t.length;
        n++;
      }
      if (bekend < rij.size) for (const id of rij.keys()) if (!gezien.has(id)) uit.weg.push([d.naam, id]);
    }
    // de lege container van het skelet telt al twee tekens
    uit.lengte += len + Math.max(n - 1, 0);
  }
  return uit;
}

// Na de COMMIT: het memo volgt wat er werkelijk op schijf staat.
function bevestig(memo, p) {
  const m = memo && !p.alles ? memo : { skelet: null, delen: new Map() };
  m.skelet = p.skelet;
  for (const n of p.wegDelen) m.delen.delete(n);
  for (const n of p.delen) if (!m.delen.has(n)) m.delen.set(n, { rij: new Map(), max: -1 });
  for (const [n, id] of p.weg) m.delen.get(n).rij.delete(id);
  for (const [n, id, v, t] of p.zet) {
    const d = m.delen.get(n);
    d.rij.set(id, { t, v });
    if (v > d.max) d.max = v;
  }
  return m;
}

module.exports = { SKELET, isIndex, vormVan, plek, plan, bevestig, samenstel };
