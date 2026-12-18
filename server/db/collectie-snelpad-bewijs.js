/* De bewijzen onder ./collectie-snelpad.js, met zijn lege bewerker en
   tellers (apart vanwege de omvangsgrens): mergeVast, deelrij en voorvoegsel.
   Getoetst tegen de echte merge3 en JSON.parse in test/collectie-snelpad.test.js
   en test/collectie-voorvoegsel.test.js. */
'use strict';
const { isProxy } = require('node:util').types;
const { itemSleutel } = require('./merge');
const { gewonePrototypes } = require('../lib/immutable-json');

/* De ene lege bewerker; de SQLite-poort herkent hem op identiteit, elders is
   hij gewoon leeg. Een eigen `() => {}` neemt het gewone pad. */
const ALLEEN_VERVERSEN = Object.freeze(function alleenVerversen() {});
const nul = () => ({ genomen: 0, geweigerd: Object.create(null) }), teller = nul(), vv = nul();
const tel = (t, r) => { t.geweigerd[r] = (t.geweigerd[r] || 0) + 1; };
const weiger = r => (tel(teller, r), null), nee = r => (tel(vv, r), false);
const lees = t => () => ({ genomen: t.genomen, geweigerd: { ...t.geweigerd } });

/* merge3(r, r, r) is niet altijd r. Een keybare lijst (elk item heeft een id,
   of a en b) met twee items onder dezelfde itemsleutel klapt in tot een item,
   en `id:1` is dezelfde sleutel voor het getal 1 en de tekst "1". Een eigen
   sleutel __proto__ valt weg bij de toekenning in merge3. Deze wandelaar zegt
   wanneer de rondreis de tekst van een JSON-waarde behoudt. Hij volgt merge3
   zelf: een niet-keybare lijst komt ongemoeid terug en wordt niet betreden, en
   de itemsleutel is die van ./merge.js. Dieper dan DIEP zegt hij altijd nee:
   merge3 kost per laag meer stapel dan hij, en zonder grens slaagde het
   snelpad waar het gewone pad met een RangeError stopt. */
const DIEP = 64;
function mergeVast(x, diepte = 0) {
  if (x === null || typeof x !== 'object') return true;
  if (diepte > DIEP) return false;
  if (Array.isArray(x)) {
    const sleutels = new Set();
    for (const it of x) {
      const s = itemSleutel(it);
      if (s == null) return true;
      sleutels.add(s);
    }
    if (sleutels.size !== x.length) return false;
    return x.every(it => mergeVast(it, diepte + 1));
  }
  for (const k of Object.keys(x)) if (k === '__proto__' || !mergeVast(x[k], diepte + 1)) return false;
  return true;
}

/* Is de basistekst letterlijk `{`, een deelrij van de levende records in
   dezelfde volgorde, en `}`? Dan IS de basis precies die records en hoeft zij
   niet ontleed of opnieuw gekeurd te worden. `"sleutel":` is een prefixvrije
   code, dus op elke plek past hooguit een record. De levende sleutels staan
   al in de volgorde die JSON.parse geeft; een deelrij daarvan dus ook. */
function deelrij(basisTekst, sleutels, tekst) {
  if (basisTekst[0] !== '{') return null;
  const zelfde = new Set();
  let pos = 1;
  for (const s of sleutels) {
    // kop en lijf apart vergeleken: geen kopie van het hele record per poging
    const kop = (zelfde.size ? ',' : '') + JSON.stringify(s) + ':', lijf = tekst.get(s);
    if (basisTekst.startsWith(kop, pos) && basisTekst.startsWith(lijf, pos + kop.length)) {
      pos += kop.length + lijf.length; zelfde.add(s);
    }
  }
  return basisTekst.length === pos + 1 && basisTekst[pos] === '}' ? zelfde : null;
}

/* Is liveJson letterlijk de basis zonder slot-'}' plus de tekst van de
   laatste m levende leden en '}' (m tot MAX_NIEUW; 0 bij gelijke tekst)? Dan
   is de basis '{', de eerste leden en '}', canoniek, en geeft merge3(B, L, B)
   bij leden die mergeVast halen L terug. Zonder staartbewijs ging
   '{"a":{"x":1}]' erdoor. Vooraf: liveJson is de tekst van `live` (ruw,
   gekeurd met `vlag`). Gooit iets: nee. */
const MAX_NIEUW = 8;
function voorvoegsel(jsonVoor, liveJson, live, vlag) {
  try {
    if (vlag.vreemd) return nee('vreemd');
    if (jsonVoor[0] !== '{' || jsonVoor.at(-1) !== '}') return nee('vorm');
    if (!gewonePrototypes() || isProxy(live)) return nee('prototype');
    const P = jsonVoor.slice(0, -1), rest = liveJson.length - P.length;
    if (!liveJson.startsWith(P)) return nee('begin');
    const ks = Object.keys(live), n = ks.length, lid = s => Object.getOwnPropertyDescriptor(live, s).value;
    let S = '}', m = 0;
    while (S.length < rest && m < MAX_NIEUW && m < n) {
      const s = ks[n - ++m];
      S = (m === n ? '' : ',') + JSON.stringify(s) + ':' + JSON.stringify(lid(s)) + S;
    }
    if (S.length !== rest || !liveJson.endsWith(S)) return nee('staart');
    if ((m === n) !== (P === '{')) return nee('leden');
    for (const s of ks) if (!mergeVast(lid(s))) return nee('niet-vast');
  } catch (e) { return nee('fout'); }
  vv.genomen++;
  return true;
}
module.exports = { ALLEEN_VERVERSEN, teller, weiger, meting: lees(teller), voorvoegselTelling: lees(vv),
  mergeVast, deelrij, DIEP, MAX_NIEUW, voorvoegsel };
