/* Unshift op een bewaakte array in een slag.

   Door de Proxy liep Array.prototype.unshift per verschoven element door de
   get-val (diep() zoekt of maakt een proxy) en de set-val (twee keer
   lengte(), dan meld()). Op payBoekingen bij N150 (1.930 rijen) kostte dat
   2,64 ms per unshift, en elke opwaardering doet er vier.

   Waar de get-val ORIGINEEL zou teruggeven, geeft hij deze vervanger; niet
   bij een eigen sleutel, want daar eist de Proxy-invariant de echte waarde.
   Die laat ORIGINEEL hetzelfde werk op de ruwe target doen en meldt EEN
   keer, met de lengte ervoor en erna: handeling bewaart alleen de eerste
   voorLengte en de laatste naLengte, effectmeter alleen de naam. In wat de
   toets vergelijkt (opslagtekst, ruwe staat, uitkomst of foutklasse, vuile
   collecties, eerste voorLengte, laatste naLengte) is dat gelijk aan de oude
   weg, die dezelfde stappen op de target deed en ruw() terugschreef, maar
   alleen zolang:
   - de ontvanger deze proxy is en de target een array en zelf geen Proxy;
   - het prototype Array.prototype is en er nooit via de proxy een accessor
     op kwam: een getter kreeg op de oude weg de proxy als this, en een
     setter die zelf via de proxy in de collectie schrijft, zou voor de slag
     melden, zodat de eerste voorLengte de zijne was;
   - de array uitbreidbaar is en 'length' schrijfbaar: anders faalt al de
     eerste stap, en die meldde op de oude weg niets;
   - geen element een Proxy is: de oude weg las elk element door de get-val.
     Die schreef van een trackerproxy ruw() terug (en ruimde zo op wat een
     slice of filter in de ruwe array achterliet), liep bij een vreemde
     Proxy door diens vallen en gooide op een ingetrokken Proxy.
   Anders draait ORIGINEEL op de ontvanger, zoals voorheen. meld() staat in
   finally: faalt een index halverwege, dan had de oude weg al gemeld.

   Open grenzen: hier wijkt de slag af van de oude weg, en dat blijft zo.
   (a) De argumenten staan twee keer op de stapel (rest-parameter, daarna
       Reflect.apply), op de snelle weg en op de terugval, dus ook op het
       PostgreSQL-verzoekpad. Gemeten op Node 22.23.5 en 26.15.0 met de
       standaardstapel: boven ongeveer 62.000 gespreide argumenten een
       RangeError, waar de oude weg ongeveer 125.000 haalde. De fout komt
       voor de eerste mutatie. Tot ongeveer 125.000 meldt de snelle weg dan
       toch een keer (voor gelijk aan na) en is de collectie vuil; daarboven
       en op de terugval meldt niets. De toets pint dat 50.000 slaagt.
   (b) Een index-accessor die de tracker niet zag: buiten de proxy op de
       ruwe array gezet, of op Array.prototype of Object.prototype onder
       een gat. De getter krijgt de ruwe array als this (oude weg: de
       proxy) en de scan in snel() leest hem een keer extra. Een setter
       die zelf via de proxy in de collectie schrijft, meldt voor de slag:
       de eerste voorLengte is dan een andere.
   (c) Een prototype-index die niet te schrijven is (onschrijfbaar, of een
       accessor zonder setter) en al de eerste stap laat falen: de slag
       meldt toch een keer (voor gelijk aan na) en de collectie is vuil.
       De oude weg meldde niets.
   (d) De opgehaalde functie is niet Array.prototype.unshift: een andere
       identiteit, length 0 in plaats van 1 en de eigen brontekst in
       toString(). Dat is niet hersteld; de toets pint length 0.
   (e) Wat de oude weg per stap deed, doet de slag een keer of niet: het
       aantal feiten (en wat een waarnemer tussendoor ziet), de lezing van
       de wortel (twee keer, niet twee keer per stap; een getter of een
       vreemde Proxy als wortel merkt dat) en een getter voor het merk
       NIET_VOLGEN op een element (niet meer gelezen).
   (f) Faalt een stap op de snelle weg, dan is de foutklasse gelijk maar
       de tekst die van de array zelf, niet die van de Proxy.
   (g) De scan in snel() loopt elke index af, ook gaten: unshift() zonder
       argumenten op een ijle array kost O(length), waar de oude weg alleen
       length zette. Gemeten op Node 26.15.0 op een drukke machine, niet
       getoetst: 7 tot 13 ms bij length 1e6, 47 tot 98 ms bij 1e7 en 1,6
       tot 3,0 s bij 1e8; de oude weg bleef onder 1 ms. */
'use strict';
const { isProxy } = require('util').types;

const ORIGINEEL = Array.prototype.unshift;
const metAccessor = new WeakSet();

const past = (doel, sleutel) => !isProxy(doel) && Array.isArray(doel) && !Object.hasOwn(doel, sleutel);
/* De defineProperty-val markeert bij een getter of een setter, voor hij
   definieert, en dat blijft zo. */
function markeer(doel, d) { if ('get' in d || 'set' in d) metAccessor.add(doel); }

function snel(doel) {
  if (Object.getPrototypeOf(doel) !== Array.prototype || !Object.isExtensible(doel) ||
    metAccessor.has(doel)) return false;
  if (Reflect.getOwnPropertyDescriptor(doel, 'length').writable !== true) return false;
  for (let i = 0; i < doel.length; i++) if (isProxy(doel[i])) return false;
  return true;
}

function maak(doel, proxy, ontdoe, lengteNu, meldNu) {
  return {
    unshift(...args) {
      if (this !== proxy || !snel(doel)) return Reflect.apply(ORIGINEEL, this, args);
      const voor = lengteNu();
      try { return Reflect.apply(ORIGINEEL, doel, args.map(v => ontdoe.get(v) || v)); }
      finally { meldNu(voor, lengteNu()); }
    }
  }.unshift;
}

/* Collectiegrootte een keer per schrijfactie, alleen bij een kaart.

   Bij een kaartcollectie is lengte() Object.keys over de hele collectie, en
   de geneste set- en delete-val telden die twee keer: voor en na. payIdem
   heeft bij N150 zo'n 1.900 sleutels en idem.js schrijft er per betaling
   meer dan eens in. voor blijft vers geteld: een bijgehouden teller drijft
   weg zodra een ruwe houder schrijft. na volgt uit voor, maar alleen onder
   de voorwaarden hieronder. Die weren wat het aantal sleutels anders kan
   veranderen dan via deze ene sleutel: eigen code tijdens de write, eigen
   code in de lezing van de wortel erna (de val leest data[naam] opnieuw)
   en een write die slaagt zonder een sleutel te maken. Wat ze niet weren,
   staat onderaan als open grens.
   - de collectie is geen array en geen Proxy (Object.keys op een Proxy
     draait vallen), en de sleutel is tekst (Object.keys telt geen symbool);
   - de target is geen Proxy en geen TypedArray of DataView (een TypedArray
     roept valueOf van de waarde aan, en een index buiten bereik slaagt
     zonder sleutel), en zijn prototype is null, Object.prototype of
     Array.prototype met Object.prototype erboven;
   - de eerste eigenschap met deze sleutel in die keten heeft geen setter
     (__lookupSetter__ zoekt zoals [[Set]] en alloceert niets);
   - geen 'length' van een array met iets anders dan een getal (ToNumber
     roept valueOf aan);
   - de target is niet de wortel zelf, de wortel is geen Proxy, en de
     collectie is er een eigen eigenschap van zonder getter. Dat weert
     eigen code in de lezing erna: een getter, een val, en een prototype
     waar de lezing op uitkomt nadat een delete of een length op de wortel
     zelf de eigenschap weghaalde. Het gastheerobject van de open grens
     weert het niet.
   Een delete kijkt alleen naar de target zelf; de prototype- en de
   setter-eis gelden er daarom niet. Een geneste write geeft dan 0, op de
   collectie zelf (ook via een zelfverwijzing) een nieuwe sleutel +1 en een
   bestaande 0, een delete -1 bij een opsombare sleutel. null: de val telt
   vers, zoals voorheen.

   Open grens: een object met onderscheppers van de gastheer dat geen Proxy
   is. Gemeten: de globale van een vm-context die null of Object.prototype
   als prototype kreeg. Als kind in een collectie draaien zijn [[Set]] en
   [[Delete]] de setter of de vallen van de zandbak. Als wortel, met een
   Proxy als zandbak, draait de lezing van de collectie diens get-val
   (verschil gemeten op Node 26.15.0; op 22.23.5 gaf dezelfde probe geen
   verschil). De voorwaarden zien dat niet, en naLengte mist dan wat die
   code aan de collectie deed. */
const zetterVan = Object.prototype.__lookupSetter__, lezerVan = Object.prototype.__lookupGetter__;
const zuiver = (w, doel, sleutel, data, naam) => typeof sleutel === 'string' && w !== null && typeof w === 'object' &&
  !Array.isArray(w) && !isProxy(w) && !isProxy(doel) && !ArrayBuffer.isView(doel) &&
  doel !== data && !isProxy(data) && Object.hasOwn(data, naam) && lezerVan.call(data, naam) === undefined;

function zetVerschil(w, doel, sleutel, v, data, naam) {
  if (!zuiver(w, doel, sleutel, data, naam)) return null;
  const p = Object.getPrototypeOf(doel);
  if (p !== null && p !== Object.prototype &&
    (p !== Array.prototype || Object.getPrototypeOf(p) !== Object.prototype)) return null;
  if (zetterVan.call(doel, sleutel) !== undefined ||
    (sleutel === 'length' && typeof v !== 'number' && Array.isArray(doel))) return null;
  return doel === w && !Object.hasOwn(doel, sleutel) ? 1 : 0;
}
function wegVerschil(w, doel, sleutel, data, naam) {
  if (!zuiver(w, doel, sleutel, data, naam)) return null;
  return doel === w && Object.prototype.propertyIsEnumerable.call(doel, sleutel) ? -1 : 0;
}

module.exports = { ORIGINEEL, past, markeer, maak, zetVerschil, wegVerschil };
