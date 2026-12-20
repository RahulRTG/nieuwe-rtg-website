'use strict';
/* De bestaande auditvormen. Domeinmodules blijven eigenaar van
   hashes, actoren en betekenis; de opslag kent alleen volgorde en teller. */
const vormen = Object.freeze({
  handelingLog: { omgekeerd: true, max: 50000 },
  securityLog: { omgekeerd: true, max: 5000 },
  apiSpoor: { omgekeerd: false, max: 5000 }
});
function eis(naam) { if (!hasOwn(vormen, naam)) throw new Error('Onbekend auditjournaal.'); return vormen[naam]; }
const isLijst = naam => naam === 'handelingLog' || naam === 'securityLog';
function rijen(naam, waarde) {
  // Ook de opgeslagen migratiebron moet kloppen; een gezonde RAM-projectie
  // mag een beschadigde KV-bron niet ongemerkt als lege historie importeren.
  if (naam === 'securityLog' && waarde !== undefined && !Array.isArray(waarde))
    throw new TypeError('securityLog heeft niet de verklaarde vorm lijst.');
  return isLijst(naam) ? (Array.isArray(waarde) ? waarde : [])
    : (Array.isArray(waarde?.commandJournaal) ? waarde.commandJournaal : []);
}
const extra = (naam, waarde) => {
  if (isLijst(naam)) return {};
  const uit = { ...(waarde || {}) }; delete uit.commandJournaal; delete uit.commandJournaalTotaal; return uit;
};
const totaal = (naam, waarde) => isLijst(naam) ? rijen(naam, waarde).length
  : Math.max(rijen(naam, waarde).length, Number(waarde?.commandJournaalTotaal) || 0);
const pak = (naam, lijst, aantal, rest) => isLijst(naam) ? lijst
  : { ...rest, commandJournaal: lijst, commandJournaalTotaal: aantal };
const kopie = waarde => JSON.parse(JSON.stringify(waarde));
const gezien = new WeakMap(), bewaakt = new WeakSet();
// NIET_VOLGEN van ./mutatietracker, zonder require bij het laden.
const NIET_VOLGEN = Symbol.for('rtg.db.nietVolgen');
// Descriptors erven hiervan (bevroren, zonder prototype): geen get of set van
// Object.prototype.
const GEEN = Object.freeze(Object.create(null)), { hasOwn } = Object;
function Waarde(value, writable, enumerable, configurable) {
  this.value = value; this.writable = writable; this.enumerable = enumerable; this.configurable = configurable;
}
Waarde.prototype = GEEN;
/* DE INGEBOUWDE PROTOTYPEN, NAAST EEN VERSE REALM. afgeleid()
   (./audit-projectie.js) en lib/stukgeheugen.js rekenen alleen als
   ongemoeid() waar is voor het eerste uitpakken, en onthouden alleen als het
   ook daarna waar is. ongemoeid() legt van elk ingebouwd prototype
   Reflect.ownKeys en [[Prototype]] naast die uit een verse vm-realm (iedere
   globale constructor die zij kent, %TypedArray%, iterators, generators;
   INGEBOUWD, diep bevroren): een sleutel erbij of weg, of een schakel erbij,
   is niet ongemoeid, ook als het al zo was bij het laden. Niet gezien: een
   vervangen waarde onder een bestaande sleutel, en de prototypen van Node
   (Buffer, zlib, crypto, EventEmitter, TextDecoder). Wat decoder en zlib
   geven (./audit-projectie.js), telt alleen als goed gevormde string met de
   som: een getoetste haak daarop laat een lezing hooguit weigeren.

   DE GRENS VAN DE LAAG. Binnen: een haak ERBIJ na het laden, en een van voor
   het laden die de eigen code van de laag raakt (db/audit-vorm, -vallen,
   -projectie, -publicatie, -sqlite, -stukken, -ingang; lib/keten, keten-verifieer,
   keten-stukken, stukgeheugen, handelingselectie; kern/command/journaal,
   journaal-lezing; de doos van db/bijeen.js en naCommit). Bij het laden raakt die code geen
   haak op Object.prototype (globale naam, vm-optie, bekend symbool,
   descriptorveld) of onder een ingebouwd prototype, op de setters na die
   vm.Script (sourceURL, sourceMapURL) en TextDecoder zelf op hun object
   zetten. Daarvoor: runInContext van Script.prototype, apply(toString),
   opties zonder prototype, geen lijstpatroon.
   Buiten: een bestaande ingebouwde vervangen; voor het laden de modulelader
   sturen (Module-velden, require.cache, _load, _resolveFilename,
   relResolveCache); en een haak van voor het laden die een object vangt via
   een [[Set]] in een servermodule buiten de laag (module.exports.X =,
   save.audit/sleutels/bestaande in db/index.js, de exports van
   db/sqlite-poll.js; bij het laden van db/index.js o.a. audit, sleutels,
   bestaande, snapshot, externeCollecties, stopVangrail, planVangrail,
   alleenVerversen, VORMEN, vormenVan, capsVan, heeft, haakAan, profielVan).
   Die krijgt de objecten van die module en kan elke lezer andere rijen
   geven (probes poll-export, save-audit), ook op de basis. */
function ingebouwd(namen) {
  const p = Object.getPrototypeOf, g = globalThis, gen = p(function* () {}), agen = p(async function* () {});
  return [...namen.map(n => [n + '.prototype', Object(Object(g[n]).prototype)]),
    ['%TypedArray%.prototype', p(Uint8Array.prototype)], ['%ArrayIteratorPrototype%', p([][Symbol.iterator]())],
    ['%StringIteratorPrototype%', p(''[Symbol.iterator]())], ['%MapIteratorPrototype%', p(new Map()[Symbol.iterator]())],
    ['%SetIteratorPrototype%', p(new Set()[Symbol.iterator]())], ['%RegExpStringIteratorPrototype%', p(/x/[Symbol.matchAll](''))],
    ['%GeneratorFunction.prototype%', gen], ['%GeneratorPrototype%', gen.prototype],
    ['%AsyncFunction.prototype%', p(async function () {})], ['%AsyncGeneratorFunction.prototype%', agen],
    ['%AsyncGeneratorPrototype%', agen.prototype], ['%AsyncIteratorPrototype%', p(agen.prototype)],
    ['%IteratorHelperPrototype%', p([].values().map(x => x))],
    ['%WrapForValidIteratorPrototype%', p(Iterator.from({ __proto__: null, next() {} }))]];
}
const { ownKeys, getPrototypeOf, apply } = Reflect, { freeze } = Object;
const vm = process.getBuiltinModule('node:vm'), Z = () => ({ __proto__: null }), BRON = apply(Function.prototype.toString, ingebouwd, []);
let VERS = apply(vm.Script.prototype.runInContext, new vm.Script(`const namen = Object.getOwnPropertyNames(globalThis).filter(n =>
  typeof globalThis[n] === 'function' && Object(globalThis[n].prototype) === globalThis[n].prototype);
  const l = (${BRON})(namen), p = Object.getPrototypeOf;
  ({ namen, stand: l.map(([n, o]) => [n, Reflect.ownKeys(o), l.findIndex(e => e[1] === p(o))]) })`, Z()),
[vm.createContext(Z(), Z()), Z()]);
const HIER = ingebouwd(Array.from(VERS.namen)), STAND = freeze(Array.from(VERS.stand, e => freeze(Array.from(e[1]))));
const INGEBOUWD = freeze(HIER.map((e, j) => freeze({ naam: e[0], proto: e[1], stand: STAND[j],
  ouder: VERS.stand[j][2] < 0 ? null : HIER[VERS.stand[j][2]][1] })));
const ZELFDE = HIER.length === STAND.length && HIER.every((e, j) => e[0] === VERS.stand[j][0]);
VERS = null; // de verse realm hoeft niet te blijven
function ongemoeid() {
  if (!ZELFDE) return false;
  for (let j = 0; j < INGEBOUWD.length; j++) {
    const nu = ownKeys(INGEBOUWD[j].proto), was = INGEBOUWD[j].stand;
    if (nu.length !== was.length || getPrototypeOf(INGEBOUWD[j].proto) !== INGEBOUWD[j].ouder) return false;
    for (let i = 0; i < nu.length; i++) if (nu[i] !== was[i]) return false;
  }
  return true;
}
/* EEN LIJST ZONDER push: een index-setter ERBIJ op Array.prototype krijgt wat
   op een nieuwe index komt. Eerst een opgave zonder prototype; Array.from
   zet elke plek als eigen data neer. */
function stapel() {
  const o = { __proto__: null, length: 0 };
  return freeze({ __proto__: null, leg: v => { o[o.length++] = v; }, aantal: () => o.length, af: () => Array.from(o) });
}
// De getter `buffer` van %TypedArray%.prototype, bij het laden aan call
// gebonden: een getter ERBIJ op Uint8Array.prototype of een eigen `call`
// krijgt de opgeslagen bytes niet.
const abVan = Function.prototype.call.bind(Object.getOwnPropertyDescriptor(Object.getPrototypeOf(Uint8Array.prototype), 'buffer').get);
// Bij het laden gebonden. typeof eerst: een object geeft zijn eigen toString.
const heel = Function.prototype.call.bind(String.prototype.isWellFormed);
// Zonder [[Set]]: een setter ERBIJ op Object.prototype krijgt het veld niet.
const { defineProperty } = Object, zet = (o, k, value) => defineProperty(o, k, { __proto__: null, value, enumerable: true });
/* EEN bevroren val voor alle wikkels.
   NIET_VOLGEN: de mutatietracker wikkelt deze projectie niet opnieuw in. De
   ontvanger gaat mee: een getter op een prototype krijgt de wikkel als this,
   nooit het rauwe doel. De val erft van GEEN: een val op Object.prototype
   wordt niet gelezen (zie WAAR DE GRENS LIGT in ./audit-projectie.js). */
function Vallen() {}
Vallen.prototype = GEEN;
const VALLEN = new Vallen(), dicht = () => { throw new Error('Auditprojectie is alleen leesbaar; gebruik de journaalpoort.'); };
VALLEN.get = (o, k, ontvanger) => k === NIET_VOLGEN ? true : wikkel(Reflect.get(o, k, ontvanger));
VALLEN.getOwnPropertyDescriptor = (o, k) => {
  const d = Reflect.getOwnPropertyDescriptor(o, k);
  return !d ? d : hasOwn(d, 'value') ? new Waarde(wikkel(d.value), d.writable, d.enumerable, d.configurable)
    : { __proto__: null, get: d.get, set: d.set, enumerable: d.enumerable, configurable: d.configurable };
};
VALLEN.set = VALLEN.deleteProperty = VALLEN.defineProperty = VALLEN.setPrototypeOf = VALLEN.preventExtensions = dicht;
freeze(VALLEN);
function wikkel(v, los) {
  if (!v || typeof v !== 'object' || bewaakt.has(v)) return v;
  let p = !los && gezien.get(v);
  if (!p) { bewaakt.add(p = new Proxy(v, VALLEN)); los || gezien.set(v, p); }
  return p;
}
module.exports = { vormen, eis, rijen, extra, totaal, pak, kopie, alleenLezen: wikkel, ongemoeid, INGEBOUWD, stapel, abVan, heel, zet, Waarde };
