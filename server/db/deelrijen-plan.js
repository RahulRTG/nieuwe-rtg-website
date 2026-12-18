'use strict';
/* De codec van ./deelrijen.js, zonder database: het plan (welke rijen een save
   van een omgezette collectie schrijft, tegen het memo) en het samenstellen
   (rijen terug naar de tekst). ./deelrijen.js doet het formaat, het register
   en de rijen op schijf.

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

   Het memo verandert alleen in bevestig(), dus na de COMMIT. Een ROLLBACK laat
   het staan, net als laatsteJson in ./sqlite-save.js. */

// deel en id van het skelet; geen geregistreerd deel mag zo heten
const SKELET = '#';

// Een eigen sleutel die JSON vooraan zet: een array-index onder 2^32 - 1.
const isIndex = k => k === String(k >>> 0) && k !== '4294967295';

// 'lijst', 'kaart' of null. Een eigen toJSON maakt de tekst onvoorspelbaar.
function vormVan(v) {
  if (v === null || typeof v !== 'object' || typeof v.toJSON === 'function') return null;
  const p = Object.getPrototypeOf(v);
  if (Array.isArray(v)) return p === Array.prototype ? 'lijst' : null;
  return p === Object.prototype || p === null ? 'kaart' : null;
}

// Loop een vast pad af vanaf de wikkel { '': waarde }: { h: houder, k, c }.
function plek(w, pad) {
  let h = w, k = '';
  for (const s of pad) {
    if (!Object.hasOwn(h, k) || vormVan(h[k]) !== 'kaart') return null;
    h = h[k]; k = s;
  }
  return Object.hasOwn(h, k) ? { h, k, c: h[k] } : null;
}

/* De id-kolom is TEXT en node:sqlite schrijft UTF-8: een losse surrogaat in
   een sleutel wordt daar U+FFFD, en twee zulke ids vallen samen (ook in de
   aad). Zo'n kaart splitsen we in die commit dus niet; in het skelet staat
   hij als JSON-escape en blijft hij exact. */
const gaafKaart = c => Object.keys(c).every(k => k.isWellFormed());
/* Een toJSON (eigen of geerfd, ook Date) krijgt van JSON.stringify de sleutel
   van het lid, los alleen ''. Zo'n deel splitsen we in die save niet. */
const metToJSON = v => (Object(v) === v || typeof v === 'bigint') && typeof v.toJSON === 'function';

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
  const sk = skelet(waarde, defs, ser);
  const oud = memo ? memo.delen : new Map();
  const delen = sk.actief.map(a => a.d.naam);
  const uit = { sleutel, skelet: sk.tekst, skeletNieuw: !memo || memo.skelet !== sk.tekst,
    delen, zet: [], weg: [], wegDelen: [...oud.keys()].filter(n => !delen.includes(n)),
    alles: !memo, lengte: sk.tekst.length };
  for (const { d, p: { c } } of sk.actief) {
    const m = oud.get(d.naam), rij = m ? m.rij : new Map();
    let n = 0, len = 0;
    if (d.soort === 'lijst') {
      for (let i = 0; i < c.length; i++, n++) {
        const lid = c[i];
        if (metToJSON(lid)) return plan(sleutel, defs.filter(x => x !== d), waarde, memo, ser);
        const id = String(i), t = ser(lid) ?? 'null';
        if (rij.get(id)?.t !== t) uit.zet.push([d.naam, id, i, t]);
        len += t.length;
      }
      for (let i = c.length; i < rij.size; i++) uit.weg.push([d.naam, String(i)]);
    } else {
      const gezien = new Set();
      let max = m ? m.max : -1, vorige = -1, bekend = 0;
      for (const id of Object.keys(c)) {
        const lid = c[id];
        if (metToJSON(lid)) return plan(sleutel, defs.filter(x => x !== d), waarde, memo, ser);
        const t = ser(lid);
        if (t === undefined) continue;
        const e = rij.get(id), idx = isIndex(id);
        const v = e && (idx || e.v > vorige) ? e.v : ++max;
        if (!idx) vorige = v;
        if (e) bekend++;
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

const fout = (sleutel, wat) => new Error('deelrijen: ' + sleutel + ': ' + wat);

/* Kopregel + rijen -> { tekst, memo }. `open(deel, id, val)` ontsleutelt een
   rij gebonden aan zijn plek. Elke controle faalt gesloten: een ontbrekend
   skelet, een deel dat niet leeg op zijn plek staat, rijen die niet in
   volgorde of buiten de kopregel staan. De container wordt als tekst gebouwd
   en een keer geparsed; nooit id voor id toegewezen, zodat ook '__proto__'
   een eigen sleutel blijft. `defs` null (zonder registratie: kv-lezer, de
   terugrol): de soort is de lege container die het skelet op het pad draagt. */
function uitSkelet(w, naam) {
  const pad = naam === '' ? [] : naam.split('.');
  return { naam, pad, soort: vormVan(plek(w, pad)?.c) };
}
function samenstel(sleutel, kop, defs, rijen, open) {
  const groep = new Map();
  for (const r of rijen) {
    if (!groep.has(r.deel)) groep.set(r.deel, []);
    groep.get(r.deel).push(r);
  }
  const sk = groep.get(SKELET) || [];
  groep.delete(SKELET);
  if (sk.length !== 1 || sk[0].id !== SKELET) throw fout(sleutel, 'geen skelet');
  const skelet = open(SKELET, SKELET, sk[0].val);
  const memo = { skelet, delen: new Map() }, w = Object.create(null);
  if (kop.delen.length) w[''] = JSON.parse(skelet);
  for (const naam of kop.delen) {
    const def = defs ? defs.find(d => d.naam === naam) : uitSkelet(w, naam), p = def && plek(w, def.pad);
    const lijst = def?.soort === 'lijst';
    if (!p || !def.soort || vormVan(p.c) !== def.soort || (lijst ? p.c : Object.keys(p.c)).length) throw fout(sleutel, 'deel ' + JSON.stringify(naam) + ' past niet');
    const g = (groep.get(naam) || []).sort((a, b) => a.volg - b.volg), rij = new Map();
    groep.delete(naam);
    let max = -1;
    const stukken = g.map((r, i) => {
      if (!Number.isSafeInteger(r.volg) || r.volg <= max || rij.has(r.id) || (lijst && (r.id !== String(i) || r.volg !== i)))
        throw fout(sleutel, 'rijen van ' + JSON.stringify(naam) + ' kloppen niet');
      const t = open(naam, r.id, r.val);
      rij.set(r.id, { t, v: r.volg });
      max = r.volg;
      return lijst ? t : JSON.stringify(r.id) + ':' + t;
    });
    const c = JSON.parse(lijst ? '[' + stukken.join(',') + ']' : '{' + stukken.join(',') + '}');
    if ((lijst ? c : Object.keys(c)).length !== g.length) throw fout(sleutel, 'een rij van ' + JSON.stringify(naam) + ' is geen lid');
    p.h[p.k] = c;
    memo.delen.set(naam, { rij, max });
  }
  if (groep.size) throw fout(sleutel, 'rijen buiten de kopregel');
  return { tekst: kop.delen.length ? JSON.stringify(w['']) : skelet, memo };
}

module.exports = { SKELET, isIndex, vormVan, plek, plan, bevestig, samenstel };
