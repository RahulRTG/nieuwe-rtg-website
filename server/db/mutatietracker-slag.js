/* Unshift op een bewaakte array in een slag.

   Door de Proxy liep Array.prototype.unshift per verschoven element door de
   get-val (diep() zoekt of maakt een proxy) en de set-val (twee keer
   lengte(), dan meld()). Op payBoekingen bij N150 (1.930 rijen) kostte dat
   2,64 ms per unshift, en elke opwaardering doet er vier.

   Waar de get-val ORIGINEEL zou teruggeven, geeft hij deze vervanger; niet
   bij een eigen sleutel, want daar eist de Proxy-invariant de echte waarde.
   Die laat ORIGINEEL hetzelfde werk op de ruwe target doen en meldt EEN
   keer, met de lengte ervoor en erna: handeling bewaart alleen de eerste
   voorLengte en de laatste naLengte, effectmeter alleen de naam. Exact,
   want de oude weg deed dezelfde stappen op de target en schreef ruw()
   terug, maar alleen zolang:
   - de ontvanger deze proxy is en de target een array en zelf geen Proxy;
   - het prototype Array.prototype is en er nooit via de proxy een accessor
     op kwam: een index-getter kreeg op de oude weg de proxy als this;
   - de array uitbreidbaar is en 'length' schrijfbaar: anders faalt al de
     eerste stap, en die meldde op de oude weg niets;
   - geen element een trackerproxy is: de oude weg las elk element door de
     get-val en schreef ruw() terug, en ruimde zo op wat een slice of filter
     in de ruwe array achterliet.
   Anders draait ORIGINEEL op de ontvanger, zoals voorheen. meld() staat in
   finally: faalt een index halverwege, dan had de oude weg al gemeld. */
'use strict';
const { isProxy } = require('util').types;

const ORIGINEEL = Array.prototype.unshift;
const metAccessor = new WeakSet();

const past = (doel, sleutel) => !isProxy(doel) && Array.isArray(doel) && !Object.hasOwn(doel, sleutel);
/* De defineProperty-val markeert, en dat blijft zo. Alleen een getter telt:
   een setter kreeg op beide wegen de target als ontvanger. */
function markeer(doel, d) { if ('get' in d) metAccessor.add(doel); }

function snel(doel, ontdoe) {
  if (Object.getPrototypeOf(doel) !== Array.prototype || !Object.isExtensible(doel) ||
    metAccessor.has(doel)) return false;
  if (Reflect.getOwnPropertyDescriptor(doel, 'length').writable !== true) return false;
  for (let i = 0; i < doel.length; i++) if (ontdoe.has(doel[i])) return false;
  return true;
}

function maak(doel, proxy, ontdoe, lengteNu, meldNu) {
  return {
    unshift(...args) {
      if (this !== proxy || !snel(doel, ontdoe)) return Reflect.apply(ORIGINEEL, this, args);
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
   weg zodra een ruwe houder schrijft. na volgt uit voor, maar alleen als de
   write aantoonbaar geen eigen code draait, want alleen eigen code kan de
   collectie anders veranderen dan in deze ene sleutel:
   - de collectie is een gewoon object, geen array of Proxy (Object.keys op
     een Proxy draait vallen), en de sleutel is tekst (Object.keys telt geen
     symbool);
   - de target is geen Proxy, en zijn prototype is null, Object.prototype of
     Array.prototype met Object.prototype erboven;
   - de eerste eigenschap met deze sleutel in die keten heeft geen setter
     (__lookupSetter__ zoekt zoals [[Set]] en alloceert niets);
   - geen 'length' van een array met iets anders dan een getal (ToNumber
     roept valueOf aan).
   Een delete draait op een target die geen Proxy is nooit eigen code.
   Een geneste write geeft dan 0, op de collectie zelf (ook via een
   zelfverwijzing) een nieuwe sleutel +1 en een bestaande 0, een delete -1
   bij een opsombare sleutel. null: de val telt vers, zoals voorheen. */
const zetterVan = Object.prototype.__lookupSetter__;
const zuiver = (w, doel, sleutel) => typeof sleutel === 'string' && w !== null && typeof w === 'object' &&
  !Array.isArray(w) && !isProxy(w) && !isProxy(doel);

function zetVerschil(w, doel, sleutel, v) {
  if (!zuiver(w, doel, sleutel)) return null;
  const p = Object.getPrototypeOf(doel);
  if (p !== null && p !== Object.prototype &&
    (p !== Array.prototype || Object.getPrototypeOf(p) !== Object.prototype)) return null;
  if (zetterVan.call(doel, sleutel) !== undefined ||
    (sleutel === 'length' && typeof v !== 'number' && Array.isArray(doel))) return null;
  return doel === w && !Object.hasOwn(doel, sleutel) ? 1 : 0;
}
function wegVerschil(w, doel, sleutel) {
  if (!zuiver(w, doel, sleutel)) return null;
  return doel === w && Object.prototype.propertyIsEnumerable.call(doel, sleutel) ? -1 : 0;
}

module.exports = { ORIGINEEL, past, markeer, maak, zetVerschil, wegVerschil };
