'use strict';
/* DESCRIPTORS EN DE VAL VAN EEN LIJST MET EEN VASTE VORM, voor het warme pad
   van de auditlaag. Een object uit een constructor met prototype GEEN
   (bevroren, zonder prototype) heeft een vaste vorm; { __proto__: null, ... }
   wordt in V8 een woordenboek. Dat verschil kostte op het groeiende journaal
   per noteer microseconden: een meting (profiel van 18 december 2026), geen
   toets. Een opzoeking op zo'n object
   en this.x = in de constructor komen nooit bij Object.prototype: een getter,
   setter of veld ERBIJ daar is geen descriptorveld en geen val.

   - Nieuw, Alleen: de descriptors van de publicatie na COMMIT
     (./audit-publicatie.js). test/sqlite-audit-publicatie.test.js ('een get,
     set, value, writable, enumerable of configurable op Object.prototype
     raakt de publicatie na COMMIT niet') bewijst dat defineProperty er
     niets van Object.prototype leest.
   - Lijstval: de val van de lijst van de projectie (./audit-projectie.js),
     met precies get, has, ownKeys en getOwnPropertyDescriptor.
     test/sqlite-audit-rijen.test.js ('als val op Object.prototype wordt
     nooit aangeroepen': ownKeys, has, getPrototypeOf, get, set en
     getOwnPropertyDescriptor) bewijst dat een val ERBIJ niet wordt geroepen.
   Het laden raakt geen haak (test/audit-haakpunten.test.js, het laden van
   iedere module van de laag). Geen require. */
const GEEN = Object.freeze(Object.create(null));
function Nieuw(value) { this.value = value; this.writable = true; this.enumerable = true; this.configurable = true; }
function Alleen(value) { this.value = value; }
function Lijstval(get, has, ownKeys, getOwnPropertyDescriptor) {
  this.get = get; this.has = has; this.ownKeys = ownKeys; this.getOwnPropertyDescriptor = getOwnPropertyDescriptor;
}
Nieuw.prototype = Alleen.prototype = Lijstval.prototype = GEEN;
module.exports = Object.freeze({ __proto__: null, Nieuw, Alleen, Lijstval });
