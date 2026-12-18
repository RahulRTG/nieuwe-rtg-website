'use strict';
/* De leeskant van de deelrijencodec (./deelrijen.js): de vorm van een deel,
   zijn plek in de collectie, en het samenstellen van kopregel plus rijen tot
   de tekst. De lader, de poll, de collectiepoort en kv-lezer lezen hierlangs;
   het plan van een save staat in ./deelrijen-plan.js.

   EXACT, VOOR WAT GETOETST IS. Samenstellen ontleedt het skelet en elke rij
   en serialiseert het geheel opnieuw. Dat geeft de tekst van de commit als
   elke geschreven tekst canoniek is (JSON.stringify(JSON.parse(t)) === t) en
   JSON.stringify bij het lezen werkt zoals bij het schrijven. Voor het eerste
   toetst het plan het skelet bij elke save die splitst en elke nieuwe of
   gewijzigde ledentekst (./deelrijen-plan.js); wat het zo als niet-canoniek
   herkent (een JSON.rawJSON als '1.0', '1e400', '-0' of een escape) blijft
   letterlijk in het skelet. Voor het tweede kijken we hier naar een geval:
   draagt Object- of Array.prototype bij het lezen een toJSON, dan gooit het
   samenstellen. Een bewijs voor elke waarde is dit niet; de getoetste vormen
   staan in test/deelrijen-sqlite.test.js (deel 7, de differentiele toets).

   GRENS: de aad bindt een rij aan zijn plek (sleutel, deel, id), niet aan
   volg of versie. Wie bij de opslag kan, ook zonder RTG_ENC_KEY, zet dus stil
   een eerdere rij van een lid terug, haalt een lid weg of herschikt volg, en
   het samenstellen merkt het niet; bij een hele blob (AES-GCM over het
   geheel) gaf elk daarvan een fout. Voor bewijsmateriaal (trustEvidence,
   tranche 8) telt dat: wie het wil dichten, neemt een digest van (id, volg,
   val) per deel op in de kopregel of het skelet en toetst die hier. */

const KOP = 'RTGDEEL1:';
const aad = (sleutel, deel, id) => 'kv_deel\0' + sleutel + '\0' + deel + '\0' + id;
const isKop = v => typeof v === 'string' && v.startsWith(KOP);
// = KOP + JSON.stringify({ v, delen }), ook als iemand Object.prototype.toJSON zet
const maakKop = (v, delen) => KOP + '{"v":' + v + ',"delen":[' + delen.map(d => JSON.stringify(d)).join(',') + ']}';
function leesKop(t) {
  const k = isKop(t) ? JSON.parse(t.slice(KOP.length)) : null;
  if (!k || !Number.isSafeInteger(k.v) || !Array.isArray(k.delen) ||
      k.delen.some(d => typeof d !== 'string') || new Set(k.delen).size !== k.delen.length) throw new Error('deelrijen: ongeldige kopregel');
  return k;
}

// deel en id van het skelet; geen geregistreerd deel mag zo heten
const SKELET = '#';

// 'lijst', 'kaart' of null. Een toJSON of een JSON.rawJSON is geen container.
function vormVan(v) {
  if (v === null || typeof v !== 'object' || typeof v.toJSON === 'function' || JSON.isRawJSON(v)) return null;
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

const fout = (sleutel, wat) => new Error('deelrijen: ' + sleutel + ': ' + wat);

/* Kopregel + rijen -> { tekst, memo }. `open(deel, id, val)` ontsleutelt een
   rij gebonden aan zijn plek. Elke controle faalt gesloten: een ontbrekend
   skelet, een deel dat niet leeg op zijn plek staat, rijen die niet in
   volgorde of buiten de kopregel staan, een rij die niet precies een
   JSON-waarde is. Elke rij wordt los ontleed en de kaart komt uit
   Object.fromEntries: zo kan een rij geen tweede lid meedragen en blijft ook
   '__proto__' een eigen sleutel. `defs` null (zonder registratie: kv-lezer, de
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
    const leden = g.map((r, i) => {
      if (!Number.isSafeInteger(r.volg) || r.volg <= max || rij.has(r.id) || (lijst && (r.id !== String(i) || r.volg !== i)))
        throw fout(sleutel, 'rijen van ' + JSON.stringify(naam) + ' kloppen niet');
      const t = open(naam, r.id, r.val);
      rij.set(r.id, { t, v: r.volg });
      max = r.volg;
      try { return lijst ? JSON.parse(t) : [r.id, JSON.parse(t)]; } catch (e) { throw fout(sleutel, 'een rij van ' + JSON.stringify(naam) + ' is geen lid'); }
    });
    p.h[p.k] = lijst ? leden : Object.fromEntries(leden);
    memo.delen.set(naam, { rij, max });
  }
  if (groep.size) throw fout(sleutel, 'rijen buiten de kopregel');
  if (!kop.delen.length) return { tekst: skelet, memo };
  // een toJSON die na de commit op een prototype kwam, gaf hieronder een andere tekst
  if ('toJSON' in {} || 'toJSON' in []) throw fout(sleutel, 'toJSON op een prototype');
  return { tekst: JSON.stringify(w['']), memo };
}

module.exports = { KOP, SKELET, aad, isKop, maakKop, leesKop, vormVan, plek, samenstel };
