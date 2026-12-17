/* De twee bewijzen onder het snelpad van ./collectie-snelpad.js: wanneer de
   samenvoeging van een ongewijzigd record zijn tekst behoudt (mergeVast), en
   wanneer een basistekst letterlijk een deelrij van de levende records is
   (deelrij). Zuivere functies zonder staat; apart omdat bewijzen en beslissen
   twee zaken zijn, en omdat het snelpad anders tegen de omvangsgrens van de
   keuring aan groeit. test/collectie-snelpad.test.js toetst beide met een
   fuzzer tegen de echte merge3 en de echte JSON.parse. */
'use strict';
const { itemSleutel } = require('./merge');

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

module.exports = { mergeVast, deelrij, DIEP };
