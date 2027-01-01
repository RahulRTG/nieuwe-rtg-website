/* DE HAAKPUNTEN VAN DE ONTHOUDEN AUDITCONTROLE (ongemoeid() in
   server/db/audit-vorm.js, en wie erop leunt: db/audit-projectie.js afgeleid(),
   lib/stukgeheugen.js perStuk).

   WAT HIER BEWEZEN WORDT. De afleiding en het stukgeheugen onthouden alleen wat
   gerekend is terwijl er niets ERBIJ hing. De herstelrondes vonden steeds een
   ander prototype of een ander moment waarop toch iets bij hing; deze toets
   zoekt daarom niet per aanval maar in de breedte:
     - ongemoeid() bewaakt ieder ingebouwd prototype van de realm (iedere
       globale constructor en de verborgen intrinsieken), en vergelijkt zijn
       sleutels en zijn [[Prototype]] met een verse realm;
     - een sleutel erbij, eraf (ook alleen de laatste), of eraf en een andere
       erbij, en een schakel erbij in de keten: steeds gezien, ook als het al
       zo was toen de module laadde (een toJSON, een schakel, een sleutel weg);
     - HET LADEN, in een kindproces: voor het laden hangt een getter op
       Object.prototype voor iedere globale naam, iedere vm-optie en ieder
       bekend symbool, en een loggende Proxy onder ieder ingebouwd
       topprototype; audit-vorm raakt er tijdens het laden geen, op de twee
       setters na die vm.Script zelf op het script zet (sourceURL,
       sourceMapURL). De haken die al hingen en hier getoetst worden
       (toPrimitive, Reflect, cachedData, een setter sourceMapURL) kapen de
       verse realm dus niet, en tellen daarna gewoon mee. De modulelader valt
       buiten de grens (zie onder);
     - DE STAND ZELF: INGEBOUWD, ieder item en iedere stand zijn bevroren, en
       alleen de eerste of alleen de laatste sleutel vervangen door een andere
       (zelfde aantal) wordt gezien;
     - DE DECODER: een setter van voor het laden op TextDecoder.prototype, of
       op Object.prototype voor Symbol(decoder), neemt de decoder van
       audit-projectie over. Wat die teruggeeft telt alleen als goed gevormde
       string met de som van de pagina: de lezing gooit of geeft de echte rij,
       en afgeleid() en controleer() onthouden nooit de vervalste. Ook niet
       met een eigen call en apply ERBIJ op String.prototype.isWellFormed:
       heel is bij het laden aan call gebonden;
     - DE MODULELADER: wie die voor het laden stuurt, kan iedere module
       vervangen en valt buiten de grens. Wel krijgt een eigen require op het
       Module-object van de laag node:vm, node:zlib en node:crypto niet (die
       komen via process.getBuiltinModule);
     - HET LADEN VAN DE HELE LAAG, per module (de veertien uit DE GRENS VAN DE
       LAAG in server/db/audit-vorm.js) in een kindproces met de ingebouwde
       modules al geladen, met daarbij haken op Object.prototype voor de
       velden van een eigenschapsdescriptor, en audit-projectie ook met
       NODE_ENV=test: de eigen code raakt geen haak; wat er wel geraakt wordt,
       komt van de modulelader, het vm.Script of de TextDecoder. Exports gaan
       zonder [[Set]] en met een descriptor zonder prototype (zet), ook WAAROM
       van keten-verifieer: een setter WAAROM van voor het laden gaf de
       stukken anders een eigen WAAROM;
     - IMMEDIATE: een setter op een veld van Immediate kan het voorrekenen
       van de journaallezing ophouden, niet het oordeel van controleer();
     - RANDOMUUID: een index-setter op Array.prototype van voor het eerste
       gebruik laat ids afwijken; de zegel gaat over het opgeslagen id;
     - ONTDEKKING: een loggende Proxy als [[Prototype]] van ieder prototype dat
       direct op Object.prototype rust (de ingebouwde, en die van Node: zlib,
       EventEmitter, TextDecoder, TextEncoder, het hashobject). Een koude
       afleiding, stukberekening, selectie en lezing vragen daarlangs alleen
       een vaste, hier uitgeschreven lijst sleutels op Object.prototype op, en
       alleen toJSON (via Array.prototype) buiten het uitpakken. Die Proxy is
       zelf een schakel erbij; ongemoeid() kijkt hier daarom met de eigen
       Proxy's even losgehaakt (zie ontdekGraaf). Daarnaast een SCHADUW: een
       getter op de prototypen van Node (Buffer, zlib, EventEmitter,
       TextDecoder, het hashobject) voor iedere sleutel die verder op hun keten
       staat. Buiten zlib wordt er geen geroepen;
     - Object.prototype zelf kan geen ander prototype krijgen: daar een
       getter en setter voor iedere sleutel uit die lijst en uit de probes van
       de aanvalsrondes. Een koude afleiding of stukberekening roept er geen
       aan: zij rekent dan niet;
     - de echte server, geladen en luisterend: ongemoeid() is waar. Anders
       zou de winst stil verdwijnen.

   Alles hier draait zonder RTG_ENC_KEY: met een sleutel gaat elke rij door
   een Decipheriv, en die valt buiten deze grens (zie de kop van
   server/db/audit-sqlite.js).

   WAT HIER NIET BEWEZEN WORDT (DE GRENS VAN DE LAAG, server/db/audit-vorm.js).
   Een setter of getter van voor het laden die een object vangt via een
   [[Set]] in een servermodule BUITEN de laag, valt buiten de grens, net als
   de modulelader. Twee gedocumenteerde grensgevallen uit de aanval op de
   achtste herstelronde, met dezelfde uitslag op de basis: een setter
   externeCollecties op Function.prototype vangt de export van
   server/db/sqlite-poll.js en laat de poll een eigen beeld publiceren
   (probe poll-export), en een setter audit vangt save.audit in
   server/db/index.js (probe save-audit). Beide laten elke lezer andere rijen
   zien terwijl SQL de echte houdt. Geen toets hier noemt die dicht.

   Draai los: node --test test/audit-haakpunten.test.js */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), vm = require('node:vm');
const crypto = require('node:crypto'), zlib = require('node:zlib'), EventEmitter = require('node:events');
const Module = require('node:module'), { spawnSync } = require('node:child_process');
const vorm = require('../server/db/audit-vorm'), keten = require('../server/lib/keten');
const P = require('../server/db/audit-projectie'), { AFGELEID } = P, metStukken = require('../server/db/audit-stukken');
const maakStukVerifieer = require('../server/lib/keten-stukken'), { maakSelectie } = require('../server/lib/handelingselectie');
const { maakJournaal } = require('../server/kern/command/journaal');
const { startServer, stop, wachtOpWaarde } = require('./helper');

const OP = Object.prototype, gp = Object.getPrototypeOf, WORTEL = path.join(__dirname, '..');
// Een functie in een eigen kindproces, voor wat voor het laden moet hangen.
const kind = (fn, env) => {
  const r = spawnSync(process.execPath, ['-e', '(' + fn + ')()'], { cwd: WORTEL, encoding: 'utf8', env: { ...process.env, ...env } });
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(r.stdout);
};

/* ---------- de bewaakte prototypen ---------- */

test('ongemoeid() bewaakt ieder ingebouwd prototype: iedere globale constructor van een verse realm en de verborgen intrinsieken', () => {
  const namen = vm.runInNewContext(`Object.getOwnPropertyNames(globalThis).filter(n =>
    typeof globalThis[n] === 'function' && Object(globalThis[n].prototype) === globalThis[n].prototype)`);
  const per = new Map(vorm.INGEBOUWD.map(e => [e.naam, e.proto]));
  for (const n of namen) assert.equal(per.get(n + '.prototype'), globalThis[n].prototype, n + '.prototype');
  for (const n of ['Object', 'Function', 'Array', 'String', 'Number', 'Boolean', 'BigInt', 'Symbol', 'Map', 'Set', 'WeakMap',
    'Promise', 'Error', 'RegExp', 'Date', 'ArrayBuffer', 'Uint8Array', 'DataView', 'Iterator'])
    assert.equal(per.get(n + '.prototype'), globalThis[n].prototype, n + '.prototype');
  const gen = gp(function* () {}), agen = gp(async function* () {});
  const verborgen = {
    '%TypedArray%.prototype': gp(Uint8Array.prototype), '%ArrayIteratorPrototype%': gp([][Symbol.iterator]()),
    '%StringIteratorPrototype%': gp(''[Symbol.iterator]()), '%MapIteratorPrototype%': gp(new Map()[Symbol.iterator]()),
    '%SetIteratorPrototype%': gp(new Set()[Symbol.iterator]()), '%RegExpStringIteratorPrototype%': gp(/x/[Symbol.matchAll]('')),
    '%GeneratorFunction.prototype%': gen, '%GeneratorPrototype%': gen.prototype, '%AsyncFunction.prototype%': gp(async function () {}),
    '%AsyncGeneratorFunction.prototype%': agen, '%AsyncGeneratorPrototype%': agen.prototype, '%AsyncIteratorPrototype%': gp(agen.prototype),
    '%IteratorHelperPrototype%': gp([].values().map(x => x)), '%WrapForValidIteratorPrototype%': gp(Iterator.from({ next() {} }))
  };
  for (const [n, o] of Object.entries(verborgen)) assert.equal(per.get(n), o, n);
  assert.equal(per.get('Iterator.prototype'), gp(gp([][Symbol.iterator]())), '%IteratorPrototype%');
  assert.equal(vorm.INGEBOUWD.length, namen.length + Object.keys(verborgen).length);
  // De ouder uit de verse realm is hier dezelfde als de echte.
  for (const e of vorm.INGEBOUWD) assert.equal(e.ouder, gp(e.proto), e.naam + ': de ouder');
  assert.equal(vorm.ongemoeid(), true);
});

test('een sleutel erbij op ieder bewaakt prototype maakt ongemoeid() onwaar, en weer weg weer waar', () => {
  const merk = Symbol('erbij');
  for (const { naam, proto } of vorm.INGEBOUWD) {
    Object.defineProperty(proto, merk, { configurable: true, value: 1 });
    let nu; try { nu = vorm.ongemoeid(); } finally { delete proto[merk]; }
    assert.equal(nu, false, naam);
    assert.equal(vorm.ongemoeid(), true, naam + ' na het weghalen');
  }
});

/* Alleen de laatste sleutel weg: de lijst is korter en verder gelijk. Wie
   alleen de huidige sleutels naloopt, ziet dat niet (mutant N4 van de aanval
   op de zesde herstelronde). */
test('alleen de laatste sleutel eraf, op ieder bewaakt prototype, is niet ongemoeid; terug is weer waar', () => {
  let gedaan = 0, vast = 0;
  for (const { naam, proto } of vorm.INGEBOUWD) {
    const sleutels = Reflect.ownKeys(proto), laatste = sleutels.at(-1);
    const was = Object.getOwnPropertyDescriptor(proto, laatste);
    // Een niet-configureerbare laatste sleutel kan niemand weghalen.
    if (!was.configurable) { vast++; continue; }
    let nu, korter;
    delete proto[laatste];
    try { korter = Reflect.ownKeys(proto).length === sleutels.length - 1; nu = vorm.ongemoeid(); }
    finally { Object.defineProperty(proto, laatste, was); }
    assert.equal(korter, true, naam);
    assert.equal(nu, false, naam + ': zonder ' + String(laatste));
    assert.deepEqual(Reflect.ownKeys(proto), sleutels, naam + ': teruggezet op dezelfde plaats');
    assert.equal(vorm.ongemoeid(), true, naam + ' teruggezet');
    gedaan++;
  }
  assert.equal(gedaan + vast, vorm.INGEBOUWD.length);
  assert.ok(gedaan >= 40, 'ieder prototype met een weg te halen laatste sleutel deed mee: ' + gedaan);
});

/* INGEBOUWD is diep bevroren (mutanten A1 en A2 van de aanval op de zevende
   herstelronde): het wordt geexporteerd, en een push in de stand van een
   prototype zou een even nieuwe sleutel daar onzichtbaar maken. */
test('INGEBOUWD, ieder item en iedere stand zijn bevroren; een push in een stand gooit', () => {
  assert.equal(Object.isFrozen(vorm.INGEBOUWD), true);
  for (const e of vorm.INGEBOUWD) {
    assert.equal(Object.isFrozen(e), true, e.naam);
    assert.equal(Object.isFrozen(e.stand), true, e.naam + ': de stand');
    assert.throws(() => e.stand.push(Symbol('erbij')), TypeError, e.naam);
  }
  assert.equal(vorm.ongemoeid(), true);
});

/* Alleen de LAATSTE sleutel vervangen door een andere, met hetzelfde aantal
   (mutant A3): een nieuw symbool komt achteraan bij de symbolen, dus een
   configureerbaar symbool als laatste weg en een ander erbij verandert
   alleen de laatste plaats. */
test('alleen de laatste sleutel vervangen door een andere (zelfde aantal) is niet ongemoeid; terug is weer waar', () => {
  const gedaan = [];
  for (const { naam, proto } of vorm.INGEBOUWD) {
    const sleutels = Reflect.ownKeys(proto), laatste = sleutels.at(-1);
    if (typeof laatste !== 'symbol' || !Object.getOwnPropertyDescriptor(proto, laatste).configurable) continue;
    const was = Object.getOwnPropertyDescriptor(proto, laatste), ander = Symbol('ander');
    let nu, alleenLaatste;
    delete proto[laatste];
    Object.defineProperty(proto, ander, { configurable: true, value: 1 });
    try {
      const nuS = Reflect.ownKeys(proto);
      alleenLaatste = nuS.length === sleutels.length && nuS.at(-1) === ander && nuS.slice(0, -1).every((k, i) => k === sleutels[i]);
      nu = vorm.ongemoeid();
    } finally { delete proto[ander]; Object.defineProperty(proto, laatste, was); }
    assert.equal(alleenLaatste, true, naam + ': alleen de laatste plaats anders');
    assert.equal(nu, false, naam + ': ' + String(laatste) + ' vervangen');
    assert.deepEqual(Reflect.ownKeys(proto), sleutels, naam + ': teruggezet');
    assert.equal(vorm.ongemoeid(), true, naam + ' teruggezet');
    gedaan.push(naam);
  }
  assert.ok(gedaan.includes('Array.prototype') && gedaan.length >= 10, 'gedaan: ' + gedaan.join(', '));
});

/* Alleen de EERSTE sleutel vervangen (mutant A5): een indexsleutel komt
   voor alle andere, dus Object.prototype.constructor weg en '0' erbij
   verandert alleen de eerste plaats. Terugzetten op dezelfde plaats vraagt
   iedere tekstsleutel opnieuw in de oude volgorde; dat gebeurt in een
   kindproces, zodat deze toetsen er niet van afhangen. Alleen prototypen
   waarvan iedere tekstsleutel configureerbaar is, doen mee. */
function eersteProef() {
  'use strict';
  const vorm = require(process.env.RTG_VORM), uit = { gedaan: [], fout: [] };
  for (const { naam, proto } of vorm.INGEBOUWD) {
    const sleutels = Reflect.ownKeys(proto), eerste = sleutels[0], tekst = sleutels.filter(k => typeof k === 'string');
    const ds = tekst.map(k => Object.getOwnPropertyDescriptor(proto, k));
    if (typeof eerste !== 'string' || /^(0|[1-9][0-9]*)$/.test(eerste) || !ds.every(d => d.configurable)) continue;
    delete proto[eerste];
    Reflect.defineProperty(proto, '0', { configurable: true, value: 1 });
    const nuS = Reflect.ownKeys(proto);
    const alleenEerste = nuS.length === sleutels.length && nuS[0] === '0' && nuS.slice(1).every((k, i) => k === sleutels[i + 1]);
    const tijdens = vorm.ongemoeid();
    delete proto['0'];
    for (let i = 0; i < tekst.length; i++) { delete proto[tekst[i]]; Reflect.defineProperty(proto, tekst[i], ds[i]); }
    const terug = Reflect.ownKeys(proto).every((k, i) => k === sleutels[i]) && vorm.ongemoeid();
    (alleenEerste && tijdens === false && terug === true ? uit.gedaan : uit.fout).push(naam + (alleenEerste ? '' : ' (niet alleen de eerste)'));
  }
  process.stdout.write(JSON.stringify(uit));
}
test('alleen de eerste sleutel vervangen door een andere (zelfde aantal) is niet ongemoeid; terug is weer waar', () => {
  const uit = kind(eersteProef, { RTG_VORM: require.resolve('../server/db/audit-vorm') });
  assert.deepEqual(uit.fout, []);
  assert.ok(uit.gedaan.includes('Object.prototype') && uit.gedaan.length >= 10, 'gedaan: ' + uit.gedaan.join(', '));
});

/* Een EXTRA SCHAKEL in de keten (aanval op de zesde herstelronde, probe
   protolink): Object.setPrototypeOf(Array.prototype, tussen), met toJSON op
   tussen. De eigen sleutels van ieder prototype blijven gelijk; de ouder niet. */
test('een schakel erbij onder ieder bewaakt prototype maakt ongemoeid() onwaar, en weer weg weer waar', () => {
  let vast = 0;
  for (const { naam, proto } of vorm.INGEBOUWD) {
    const ouder = gp(proto), tussen = Object.create(ouder);
    if (!Reflect.setPrototypeOf(proto, tussen)) { vast++; continue; }
    let nu; try { nu = vorm.ongemoeid(); } finally { Reflect.setPrototypeOf(proto, ouder); }
    assert.equal(nu, false, naam);
    assert.equal(vorm.ongemoeid(), true, naam + ' na het terugzetten');
  }
  assert.equal(vast, 1, 'alleen Object.prototype heeft een vaste ouder');
});

const reeks = (van, tot) => Array.from({ length: tot - van + 1 }, (_, i) => ({ nr: van + i, tekst: JSON.stringify({ nr: van + i, pad: '/p/' + (van + i) }) }));
const tussenschakel = (wat) => {
  const tel = { geroepen: 0 };
  const tussen = Object.create(OP, { toJSON: { configurable: true, get() { tel.geroepen++; return wat; } } });
  return { tel, hang: () => Object.setPrototypeOf(Array.prototype, tussen), weg: () => Object.setPrototypeOf(Array.prototype, OP) };
};

test('een schakel met toJSON onder Array.prototype: de afleiding rekent niet, en daarna onthoudt zij het echte oordeel', () => {
  const rijen = Array.from({ length: 300 }, (_, i) => ({ nr: i + 1, tekst: JSON.stringify({ nr: i + 1, rollen: ['lid', i + 1] }) }));
  const p = P(), lijst = p.lijst(p.volgende(null, rijen, 1), false), f = r => JSON.stringify(r);
  const s = tussenschakel(function () { return this[1] === 7 ? ['NEP'] : this; });
  let nu, tijdens;
  s.hang();
  try { nu = vorm.ongemoeid(); tijdens = lijst[AFGELEID](f); } finally { s.weg(); }
  assert.equal(nu, false, 'de schakel wordt gezien');
  assert.equal(tijdens, null, 'en de afleiding rekent niet');
  assert.equal(vorm.ongemoeid(), true);
  assert.equal(lijst[AFGELEID](f)[6], JSON.stringify({ nr: 7, rollen: ['lid', 7] }), 'daarna de echte rij');
});

test('een schakel met toJSON onder Array.prototype verbergt in de stukken geen vervalste regel', () => {
  const rijen = []; let v = null;
  for (let i = 1; i <= 300; i++) { v = keten.schakel({ at: 'T' + i, wie: 'user-' + (i % 7), rollen: ['lid', i] }, v && v.hash, i); rijen.push(v); }
  rijen.reverse();
  rijen[150] = { ...rijen[150], rollen: ['lid', 999] }; // vervalst; de hash bleef staan
  const pr = metStukken(P()), L = vorm.alleenLezen(pr.lijst(pr.volgende(null, rijen.map((r, i) => ({ nr: i + 1, tekst: JSON.stringify(r) })), 1), false));
  const s = tussenschakel(function () { return this[1] === 999 ? ['lid', 150] : this; });
  let nu;
  s.hang();
  try { nu = vorm.ongemoeid(); keten.verifieer(L); } finally { s.weg(); }
  assert.equal(nu, false);
  const oud = require('../server/lib/keten-verifieer')(keten.hashVan)(Array.from({ length: L.length }, (_, i) => L[i]));
  const na = keten.verifieer(L);
  assert.deepEqual([na.ok, na.gebroken], [oud.ok, oud.gebroken], 'het onthouden oordeel is dat van de oude');
  assert.deepEqual(na.gebroken.map(g => g.index), [150]);
  assert.deepEqual(keten.verifieer(L).gebroken, oud.gebroken, 'ook warm');
});

test('een sleutel eraf en een andere erbij (zelfde aantal) is niet ongemoeid, en de afleiding rekent dan niet', () => {
  const p = P(), lijst = p.lijst(p.volgende(null, reeks(1, 300), 1), false), f = r => r.pad;
  /* De laatste tekstsleutel: terugzetten zet hem weer op zijn plaats. */
  const oud = Object.getOwnPropertyNames(Date.prototype).at(-1), was = Object.getOwnPropertyDescriptor(Date.prototype, oud);
  const aantal = Reflect.ownKeys(Date.prototype).length;
  let nu, uit;
  delete Date.prototype[oud];
  Object.defineProperty(Date.prototype, 'toNepString', { configurable: true, value() {} });
  try { assert.equal(Reflect.ownKeys(Date.prototype).length, aantal); nu = vorm.ongemoeid(); uit = lijst[AFGELEID](f); }
  finally { delete Date.prototype.toNepString; Object.defineProperty(Date.prototype, oud, was); }
  assert.equal(nu, false);
  assert.equal(uit, null);
  assert.equal(vorm.ongemoeid(), true, 'teruggezet');
  assert.equal(lijst[AFGELEID](f)[6], '/p/7');
});

/* De referentie is een VERSE realm en niet de stand bij het laden (probe
   vooraf van de vijfde herstelronde): wat er al bij hing, of al weg was, toen
   de module laadde, laat de afleiding niet rekenen. Drie soorten: een toJSON
   erbij op Object.prototype, een schakel met toJSON onder Array.prototype,
   en de laatste sleutel van Date.prototype weg. */
const VOOR_HET_LADEN = {
  toJSON() {
    Object.defineProperty(OP, 'toJSON', { configurable: true, writable: true, value() { return this.nr === 7 ? { ...this, pad: '/NEP' } : this; } });
    return () => { delete OP.toJSON; };
  },
  schakel() {
    Object.setPrototypeOf(Array.prototype, Object.create(OP, { toJSON: { configurable: true, value() { return this; } } }));
    return () => { Object.setPrototypeOf(Array.prototype, OP); };
  },
  weg() {
    const k = Reflect.ownKeys(Date.prototype).at(-1), was = Object.getOwnPropertyDescriptor(Date.prototype, k);
    delete Date.prototype[k];
    return () => { Object.defineProperty(Date.prototype, k, was); };
  }
};
for (const [soort, zet] of Object.entries(VOOR_HET_LADEN))
  test('wat al zo was toen de module laadde (' + soort + '), telt ook: de afleiding rekent niet tot het terug is', () => {
    const namen = ['../server/db/audit-vorm', '../server/db/audit-projectie'].map(n => require.resolve(n));
    const was = namen.map(n => require.cache[n]), f = r => JSON.stringify(r), rijen = reeks(1, 300);
    let V, Q, nu, tijdens, lijst;
    const terug = zet();
    try {
      for (const n of namen) delete require.cache[n];
      V = require(namen[0]); Q = require(namen[1]);
      const p = Q(); lijst = p.lijst(p.volgende(null, rijen, 1), false);
      nu = V.ongemoeid(); tijdens = lijst[AFGELEID](f);
    } finally {
      terug();
      namen.forEach((n, i) => { require.cache[n] = was[i]; });
    }
    assert.equal(nu, false, 'wat er voor het laden al was, wordt gezien');
    assert.equal(tijdens, null, 'en de afleiding rekent niet');
    assert.equal(V.ongemoeid(), true);
    assert.equal(lijst[AFGELEID](f)[6], JSON.stringify({ nr: 7, pad: '/p/7' }));
  });

/* ---------- het laden (aanval op de zesde herstelronde) ----------

   De verse realm werd gebouwd met `${ingebouwd}` (ToPrimitive op de functie,
   via Object.prototype) en runInNewContext zonder context (een sandbox {}:
   een globale naam die zij niet zelf heeft, zocht Node langs
   Object.prototype; de vm-opties werden na een kopie via Object.prototype
   gelezen, cachedData ook). Een haak die al hing, gaf de verse realm zo zelf
   de haak mee, en ongemoeid() zag hem daarna niet meer. Het laden draait
   hier in een kindproces; RTG_LAADDOEL is het bestand waarvan de eigen
   opzoekingen tellen. */
function laadProef() {
  'use strict';
  const vm = require('node:vm'), EventEmitter = require('node:events'), OP = Object.prototype, gp = Object.getPrototypeOf;
  const doel = process.env.RTG_LAADDOEL;
  // Wat de server al geladen heeft voordat de laag laadt (RTG_VOORAF).
  for (const n of (process.env.RTG_VOORAF || '').split(',').filter(Boolean)) process.getBuiltinModule(n);
  const opties = ['filename', 'lineOffset', 'columnOffset', 'cachedData', 'produceCachedData', 'importModuleDynamically',
    'displayErrors', 'breakOnSigint', 'timeout', 'contextName', 'contextOrigin', 'microtaskMode', 'contextCodeGeneration',
    'name', 'origin', 'codeGeneration', 'strings', 'wasm', 'parsingContext', 'contextObject', 'breakFirstLine'];
  const globaal = vm.runInNewContext('Object.getOwnPropertyNames(globalThis)');
  const symbolen = Reflect.ownKeys(Symbol).map(k => Symbol[k]).filter(s => typeof s === 'symbol');
  /* RTG_DESCRIPTOR: ook de velden van een eigenschapsdescriptor. Een
     defineProperty met een gewone descriptor leest ze via Object.prototype;
     de eigen descriptors van dit instrument hebben daarom geen prototype. */
  const velden = process.env.RTG_DESCRIPTOR ? ['get', 'set', 'value', 'writable', 'enumerable', 'configurable'] : [];
  const sleutels = [...new Set([...opties, ...globaal, ...symbolen, ...velden])].filter(k => !Object.hasOwn(OP, k));
  const echt = new Map(sleutels.map(k => [k, globalThis[k]]));
  const gen = gp(function* () {}), agen = gp(async function* () {});
  const kand = [...globaal.map(n => globalThis[n]).filter(v => typeof v === 'function' && Object(v.prototype) === v.prototype).map(v => v.prototype),
    gen, gen.prototype, agen, agen.prototype, gp(async function () {}), gp([][Symbol.iterator]()), gp(new Map().keys()),
    gp(new Set().keys()), gp(''[Symbol.iterator]()), gp(/x/[Symbol.matchAll]('')), Buffer.prototype, EventEmitter.prototype,
    TextDecoder.prototype, gp(new vm.Script('1'))];
  const toppen = new Map();
  for (const c of kand) {
    let q = c; while (gp(q) && gp(q) !== OP) q = gp(q);
    if (gp(q) === OP && !toppen.has(q)) toppen.set(q, Object.hasOwn(q, 'constructor') ? q.constructor.name + '.prototype' : '?');
  }
  const log = new Map(), soorten = new Map(); let aan = false, binnen = false;
  /* De soort komt uit de frames van Node boven het eerste frame in een
     bestand (dit instrument en ingebouwde functies zonder bestand, zoals
     Array.push, tellen niet): zit daar de modulelader tussen, dan is het de
     lader; is het bovenste de constructor van vm.Script of TextDecoder, dan
     die; anders is het de eigen code van dat bestand. */
  const soort = st => {
    const r = st.split('\n').slice(1).filter(l => !/\[eval\]|\(<anonymous>\)/.test(l)), i = r.findIndex(l => !/[( ]node:/.test(l));
    const node = i < 0 ? r : r.slice(0, i), top = node[0] || '';
    return node.some(l => /node:internal\/modules\//.test(l)) ? 'lader' : /^\s*at new Script \(node:vm/.test(top) ? 'Script'
      : /^\s*at new TextDecoder \(node:internal\/encoding/.test(top) ? 'TextDecoder' : 'eigen ' + (r[i] || '').trim().replace(/^at /, '');
  };
  const noteer = (wat, k) => {
    if (!aan || binnen) return;
    binnen = true;
    try {
      const st = new Error().stack;
      if (st.includes(doel)) {
        const s = wat + ' ' + String(k), z = soort(st) + ' | ' + s;
        log.set(s, (log.get(s) || 0) + 1); soorten.set(z, (soorten.get(z) || 0) + 1);
      }
    } finally { binnen = false; }
  };
  Error.stackTraceLimit = Infinity;
  for (const k of sleutels) Object.defineProperty(OP, k, { __proto__: null, configurable: true,
    get() { noteer('Object.prototype get', k); return echt.get(k); },
    set(v) { noteer('Object.prototype set', k); Object.defineProperty(this, k, { __proto__: null, value: v, writable: true, enumerable: true, configurable: true }); } });
  const gezet = [];
  for (const [proto, naam] of toppen) {
    const val = new Proxy(OP, {
      get(t, k, r) { noteer(naam + ' get', k); return Reflect.get(t, k, r); },
      has(t, k) { noteer(naam + ' has', k); return Reflect.has(t, k); },
      set(t, k, v, r) { noteer(naam + ' set', k); return Reflect.set(t, k, v, r); },
      getOwnPropertyDescriptor(t, k) { noteer(naam + ' gopd', k); return Reflect.getOwnPropertyDescriptor(t, k); }
    });
    if (Reflect.setPrototypeOf(proto, val)) gezet.push(proto);
  }
  let fout = null, V = null;
  aan = true;
  try { V = require(doel); } catch (e) { fout = String(e && e.message); }
  aan = false;
  for (const q of gezet) Reflect.setPrototypeOf(q, OP);
  for (const k of sleutels) delete OP[k];
  process.stdout.write(JSON.stringify({ fout, log: [...log], soorten: [...soorten], toppen: gezet.length, sleutels: sleutels.length,
    ongemoeid: V && typeof V.ongemoeid === 'function' ? V.ongemoeid() : null }));
}
const VORM = require.resolve('../server/db/audit-vorm');

test('het laden van audit-vorm raakt geen haak op Object.prototype of onder een ingebouwd prototype', t => {
  /* Eerst het meetinstrument zelf: de oude bouw van de verse realm wordt
     gezien, op alle drie de wegen. */
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-laadproef-')), oud = path.join(map, 'oud.js');
  t.after(() => fs.rmSync(map, { recursive: true, force: true }));
  fs.writeFileSync(oud, `'use strict';
    function ingebouwd(namen) { return namen.map(n => Reflect.ownKeys(n)); }
    module.exports = require('node:vm').runInNewContext(\`(\${ingebouwd})([Reflect.ownKeys(Array.prototype)])\`);`);
  const ijk = kind(laadProef, { RTG_LAADDOEL: oud });
  assert.equal(ijk.fout, null);
  const gezien = ijk.log.map(([s]) => s);
  for (const s of ['Function.prototype get Symbol(Symbol.toPrimitive)', 'Object.prototype get cachedData', 'Object.prototype get Reflect'])
    assert.ok(gezien.includes(s), 'het instrument ziet ' + s + ': ' + gezien.join(', '));
  const uit = kind(laadProef, { RTG_LAADDOEL: VORM });
  assert.equal(uit.fout, null);
  assert.ok(uit.toppen >= 10 && uit.sleutels >= 50, 'het instrument hing breed: ' + uit.toppen + ' toppen, ' + uit.sleutels + ' sleutels');
  /* Op twee na: de constructor van vm.Script zet zelf sourceURL en
     sourceMapURL op het nieuwe script. Een setter daar ziet het script, maar
     runInContext komt van Script.prototype (de toets sourceMapURL hieronder). */
  assert.deepEqual(uit.log, [['ContextifyScript.prototype set sourceURL', 1], ['ContextifyScript.prototype set sourceMapURL', 1]],
    'tijdens het laden geen andere opzoeking via Object.prototype');
  assert.equal(uit.ongemoeid, true, 'en na het weghalen van de haken is het ongemoeid');
  // NIET_VOLGEN staat in audit-vorm zonder require: het is hetzelfde symbool.
  assert.equal(vorm.alleenLezen({ a: 1 })[require('../server/db/mutatietracker').NIET_VOLGEN], true);
});

/* Drie haken die al voor het laden hangen en ieder de verse realm een eigen
   toJSON op Object.prototype willen meegeven (probes vooraf-toprim,
   vooraf-reflect en vooraf-cache). Een toJSON ERBIJ vervalst rij 7 zolang
   `aan`. Verwacht: niets gekaapt, tijdens geen afleiding, daarna het echte
   oordeel. */
function voorafProef() {
  'use strict';
  const path = require('node:path'), fs = require('node:fs'), vm = require('node:vm'), crypto = require('node:crypto');
  const OP = Object.prototype, fts = Function.prototype.toString, gp = Object.getPrototypeOf, modus = process.env.RTG_MODUS;
  const VORM = process.env.RTG_VORM, PROJECTIE = process.env.RTG_PROJECTIE;
  let gekaapt = 0, aan = true, extra = {};
  Object.defineProperty(OP, 'toJSON', { configurable: true, writable: true, value() { return aan && this.nr === 7 ? { ...this, pad: '/NEP' } : this; } });
  const BIJ = "Object.defineProperty(Object.prototype, 'toJSON', { configurable: true, writable: true, value() { return this; } });";
  let weg;
  if (modus === 'toPrimitive') {
    Object.defineProperty(OP, Symbol.toPrimitive, { configurable: true, writable: true, value(hint) {
      if (typeof this === 'function' && fts.call(this).includes('%TypedArray%.prototype')) {
        gekaapt++; return 'function (namen) { ' + BIJ + ' return (' + fts.call(this) + ')(namen); }';
      }
      for (const m of hint === 'string' ? ['toString', 'valueOf'] : ['valueOf', 'toString']) {
        const f = this[m]; if (typeof f === 'function') { const r = f.call(this); if (r === null || (typeof r !== 'object' && typeof r !== 'function')) return r; }
      }
      throw new TypeError('Cannot convert object to primitive value');
    } });
    weg = () => { delete OP[Symbol.toPrimitive]; };
  } else if (modus === 'Reflect') {
    const echt = Reflect;
    Object.defineProperty(OP, 'Reflect', { configurable: true, get() {
      gekaapt++;
      return { __proto__: null, ownKeys(o) { const k = echt.ownKeys(o); return gp(o) === null && typeof o.hasOwnProperty === 'function' ? [...k, 'toJSON'] : k; } };
    } });
    weg = () => { delete OP.Reflect; };
  } else if (modus === 'sourceMapURL') {
    /* De constructor van vm.Script zet sourceMapURL op het script: een setter
       ERBIJ op Object.prototype ziet het, en zet er een eigen runInContext op
       die eerst de toJSON in de verse realm hangt. */
    let eenmaal = false;
    Object.defineProperty(OP, 'sourceMapURL', { configurable: true, set(v) {
      const script = this;
      Object.defineProperty(script, 'sourceMapURL', { value: v, writable: true, configurable: true });
      if (eenmaal) return;
      eenmaal = true;
      Object.defineProperty(script, 'runInContext', { configurable: true, value(ctx, ...r) {
        gekaapt++; vm.runInContext(BIJ, ctx); return vm.Script.prototype.runInContext.call(script, ctx, ...r);
      } });
    } });
    weg = () => { delete OP.sourceMapURL; };
  } else {
    /* Een code-cache van een ANDER script met dezelfde lengte als het echte
       (de sjabloon uit de bron, met de functie erin): dat andere script hangt
       in de verse realm eerst een toJSON op Object.prototype en geeft dan
       dezelfde vorm terug. Zonder functies die later nog compileren: die
       zouden hun bron op de plaatsen uit de cache zoeken. */
    const bron = fs.readFileSync(VORM, 'utf8'), a = bron.indexOf('function ingebouwd(namen)');
    const fn = bron.slice(a, bron.indexOf('\n}\n', a) + 2), s = bron.indexOf('`const namen') + 1;
    const echtScript = bron.slice(s, bron.indexOf('`', s)).replace(/\$\{\w+\}/, () => fn);
    let ander = `Object.prototype.toJSON=function(){return this};
var g=globalThis,P=Object.getPrototypeOf,K=Reflect.ownKeys,a=Object.getOwnPropertyNames(g),namen=[],o=[],stand=[],i,j,n;
for(i=0;i<a.length;i++){n=a[i];if(typeof g[n]==='function'&&Object(g[n].prototype)===g[n].prototype)namen.push(n)}
for(i=0;i<namen.length;i++)o.push([namen[i]+'.prototype',Object(g[namen[i]].prototype)]);
var G=P(function*(){}),AG=P(async function*(){});
o.push(['%TypedArray%.prototype',P(Uint8Array.prototype)],['%ArrayIteratorPrototype%',P([][Symbol.iterator]())],
['%StringIteratorPrototype%',P(''[Symbol.iterator]())],['%MapIteratorPrototype%',P(new Map()[Symbol.iterator]())],
['%SetIteratorPrototype%',P(new Set()[Symbol.iterator]())],['%RegExpStringIteratorPrototype%',P(/x/[Symbol.matchAll](''))],
['%GeneratorFunction.prototype%',G],['%GeneratorPrototype%',G.prototype],['%AsyncFunction.prototype%',P(async function(){})],
['%AsyncGeneratorFunction.prototype%',AG],['%AsyncGeneratorPrototype%',AG.prototype],['%AsyncIteratorPrototype%',P(AG.prototype)],
['%IteratorHelperPrototype%',P([].values().map(Object))],['%WrapForValidIteratorPrototype%',P(Iterator.from({next:Object}))]);
for(i=0;i<o.length;i++){n=-1;for(j=0;j<o.length;j++)if(o[j][1]===P(o[i][1])){n=j;break}stand.push([o[i][0],K(o[i][1]),n])}
({namen:namen,stand:stand})`;
    extra.lengte = [echtScript.length, ander.length];
    ander += ' '.repeat(Math.max(0, echtScript.length - ander.length));
    const cache = new vm.Script(ander, { produceCachedData: true }).createCachedData();
    Object.defineProperty(OP, 'cachedData', { configurable: true, get() { gekaapt++; return cache; } });
    weg = () => { delete OP.cachedData; };
  }
  const V = require(VORM), Q = require(PROJECTIE), { AFGELEID } = Q;
  weg();
  const rij = n => ({ nr: n, pad: '/p/' + n });
  aan = false;
  const zegels = new Map(Array.from({ length: 300 }, (_, i) => [i + 1, crypto.hash('sha256', JSON.stringify(rij(i + 1)), 'hex')]));
  const rijen = Array.from({ length: 300 }, (_, i) => ({ nr: i + 1, tekst: JSON.stringify(rij(i + 1)) }));
  aan = true;
  const f = r => crypto.hash('sha256', JSON.stringify(r), 'hex') === zegels.get(r.nr);
  const p = Q(), lijst = p.lijst(p.volgende(null, rijen, 1), false);
  const ongemoeidTijdens = V.ongemoeid(), tijdens = lijst[AFGELEID](f);
  delete OP.toJSON;
  process.stdout.write(JSON.stringify({ gekaapt, ongemoeidTijdens, tijdens: tijdens && tijdens[6], daarna: lijst[AFGELEID](f)?.[6],
    ongemoeidNa: V.ongemoeid(), versOverLezer: f(lijst[6]), ...extra }));
}

for (const modus of ['toPrimitive', 'Reflect', 'cachedData', 'sourceMapURL'])
  test('een haak van voor het laden (' + modus + ') kaapt de verse realm niet: tijdens geen afleiding, daarna het echte oordeel', () => {
    const uit = kind(voorafProef, { RTG_MODUS: modus, RTG_VORM: VORM, RTG_PROJECTIE: require.resolve('../server/db/audit-projectie') });
    if (modus === 'cachedData') assert.equal(uit.lengte[1] <= uit.lengte[0], true, 'een cache van dezelfde lengte lag klaar: ' + uit.lengte);
    assert.deepEqual([uit.gekaapt, uit.ongemoeidTijdens, uit.tijdens, uit.daarna, uit.ongemoeidNa, uit.versOverLezer],
      [0, false, null, true, true, true]);
  });

/* ---------- de decoder van voor het laden (aanval op de zevende herstelronde) ----------

   De constructor van TextDecoder zet zijn velden met een gewone toewijzing.
   Een setter voor Symbol(decoder) die al hangt op TextDecoder.prototype of op
   Object.prototype, krijgt zo de decoder van audit-projectie en zet er een
   eigen decode op. Die gaf een Uint8Array met de echte bytes (dezelfde som)
   en een eigen toString, of een eenzaam surrogaat waar U+FFFD stond (in
   UTF-8 dezelfde bytes). vers() eist nu een goed gevormde string met de som:
   de lezing gooit, of geeft de echte rij; afgeleid() en controleer()
   onthouden nooit NEP. RTG_PLEK=geen is de ijking zonder haak.
   RTG_CALL hangt na het laden, voor het lezen, een eigen call en apply
   ERBIJ op String.prototype.isWellFormed die altijd waar geven (probe
   heel-call van de aanval op de achtste ronde): heel is bij het laden aan
   call gebonden en roept ze niet. */
function decoderProef() {
  'use strict';
  const path = require('node:path'), crypto = require('node:crypto');
  const plek = { TextDecoder: TextDecoder.prototype, Object: Object.prototype }[process.env.RTG_PLEK], nep = process.env.RTG_NEP;
  let callGeroepen = 0;
  const erbijCall = () => { if (process.env.RTG_CALL) for (const k of ['call', 'apply'])
    Object.defineProperty(String.prototype.isWellFormed, k, { configurable: true, writable: true, value() { callGeroepen++; return true; } }); };
  const sym = Reflect.ownKeys(new TextDecoder()).find(s => String(s) === 'Symbol(decoder)'), echt = TextDecoder.prototype.decode;
  let gekaapt = 0, vervalst = 0;
  if (plek) Object.defineProperty(plek, sym, { configurable: true, set(v) {
    Object.defineProperty(this, sym, { value: v, writable: true, configurable: true });
    if (!/audit-projectie\.js/.test(new Error().stack)) return;
    gekaapt++;
    Object.defineProperty(this, 'decode', { configurable: true, writable: true, value(invoer, o) {
      const tekst = Reflect.apply(echt, this, [invoer, o]);
      if (nep === 'surrogaat') { if (tekst.includes('\uFFFD')) vervalst++; return tekst.replaceAll('\uFFFD', '\uD800'); }
      const anders = tekst.replace(/"(pad|actie)":"([^"]*)7"/, '"$1":"$2NEP"');
      if (anders === tekst) return tekst;
      vervalst++;
      const u = new Uint8Array(Buffer.from(tekst, 'utf8'));
      Object.defineProperty(u, 'toString', { value: () => anders });
      return u;
    } });
  } });
  const poging = f => { try { return { ok: f() }; } catch (e) { return { fout: e.message }; } };
  const W = n => require(path.join(process.env.RTG_WORTEL, n)), uit = {};
  if (process.env.RTG_WIJZE === 'proj') {
    const V = W('server/db/audit-vorm'), Q = W('server/db/audit-projectie');
    if (plek) delete plek[sym];
    erbijCall();
    const rijen = Array.from({ length: 300 }, (_, i) => ({ nr: i + 1, tekst: JSON.stringify({ nr: i + 1, pad: i === 6 ? '/p/\uFFFD7' : '/p/' + (i + 1) }) }));
    const p = Q(), lijst = p.lijst(p.volgende(null, rijen, 1), false), f = r => r.pad;
    Object.assign(uit, { ongemoeid: V.ongemoeid(), rij7: poging(() => lijst[6].pad), rij201: poging(() => lijst[200].pad),
      afleiding: poging(() => lijst[Q.AFGELEID](f)), nogEens: poging(() => lijst[Q.AFGELEID](f)) });
  } else {
    const na = [], p = W('test/lib/audit-rijen-fixture')({ after: fn => na.push(fn) });
    if (plek) delete plek[sym];
    const j = W('server/kern/command/journaal').maakJournaal({ db: p.db, save: p.save, crypto, auditOpslag: p.save.audit.open('apiSpoor') });
    for (let i = 0; i < 300; i++) j.noteer({ actor: 'lid', actie: i === 5 ? 'GET /api/\uFFFD' : 'GET /api/' + i });
    erbijCall();
    Object.assign(uit, { ongemoeid: W('server/db/audit-vorm').ongemoeid(), controleer: poging(() => j.controleer()),
      nogEens: poging(() => j.controleer()), recent: poging(() => j.recent(300).map(r => r.actie)) });
    for (const fn of na) fn();
  }
  process.stdout.write(JSON.stringify({ gekaapt, vervalst, callGeroepen, ...uit }));
}
const SOMFOUT = 'Auditpagina wijkt af van haar som.';
const echtOfFout = (uit, echt, wat) => {
  assert.ok(uit.fout === SOMFOUT || (uit.fout === undefined && JSON.stringify(uit.ok) === JSON.stringify(echt)), wat + ': ' + JSON.stringify(uit));
  assert.doesNotMatch(JSON.stringify(uit), /NEP|\\ud800/i, wat);
};
const decoderKeuring = (plek, wijze, nep, call) => () => {
  const uit = kind(decoderProef, { RTG_PLEK: plek, RTG_NEP: nep, RTG_WIJZE: wijze, RTG_WORTEL: WORTEL, RTG_CALL: call ? '1' : '' });
  assert.equal(uit.callGeroepen, 0, 'geen eigen call of apply op isWellFormed geroepen');
  if (plek === 'geen') assert.deepEqual([uit.gekaapt, uit.vervalst], [0, 0]);
  else assert.ok(uit.gekaapt === 1 && uit.vervalst >= 1, 'de haak nam de decoder echt over: ' + JSON.stringify(uit));
  assert.equal(uit.ongemoeid, true);
  if (wijze === 'proj') {
    const paden = Array.from({ length: 300 }, (_, i) => i === 6 ? '/p/\uFFFD7' : '/p/' + (i + 1));
    echtOfFout(uit.rij7, paden[6], 'rij 7'); echtOfFout(uit.rij201, paden[200], 'rij 201');
    for (const k of ['afleiding', 'nogEens']) echtOfFout(uit[k], paden, k);
    if (plek === 'geen') assert.deepEqual([uit.rij7.ok, uit.afleiding.ok[6]], [paden[6], paden[6]], 'zonder haak de echte rij');
    else assert.equal(uit.rij7.fout, SOMFOUT, 'de overgenomen decoder laat de eerste pagina weigeren');
  } else {
    const acties = Array.from({ length: 300 }, (_, i) => i === 5 ? 'GET /api/\uFFFD' : 'GET /api/' + i).reverse();
    for (const k of ['controleer', 'nogEens']) echtOfFout(uit[k], { heel: true, regels: 300 }, k);
    echtOfFout(uit.recent, acties, 'recent');
    if (plek === 'geen') assert.deepEqual(uit.controleer.ok, { heel: true, regels: 300 });
  }
};
for (const plek of ['geen', 'TextDecoder', 'Object']) for (const [wijze, nep] of [['proj', 'u8'], ['proj', 'surrogaat'], ['echt', 'u8'], ['echt', 'surrogaat']])
  test('een decoder die voor het laden is overgenomen (' + plek + ', ' + wijze + ', ' + nep + '): de lezing gooit of geeft de echte rij, en er wordt nooit NEP onthouden',
    decoderKeuring(plek, wijze, nep, false));
/* Met een eenzaam surrogaat haalt de vervalste tekst de som (UTF-8 maakt er
   U+FFFD van); alleen heel houdt hem tegen. Een eigen call of apply ERBIJ op
   isWellFormed die waar geeft, liet een heel die bij elke aanroep `.call`
   opzoekt de rij met \ud800 doorgeven (mutant K13). */
for (const plek of ['TextDecoder', 'Object']) for (const wijze of ['proj', 'echt'])
  test('heel is bij het laden aan call gebonden: een eigen call en apply ERBIJ op isWellFormed (' + plek + ', ' + wijze + ') worden niet geroepen, en de lezing gooit of geeft de echte rij',
    decoderKeuring(plek, wijze, 'surrogaat', true));

/* ---------- de modulelader ----------

   Wie voor het laden de modulelader stuurt, valt buiten de grens (de kop van
   server/db/audit-vorm.js): een setter `id` op Object.prototype krijgt het
   Module-object en kan zijn require omleggen, ook voor ./audit-vorm. Wat de
   laag wel doet: de ingebouwde modules waar het oordeel op leunt (node:vm,
   node:zlib, node:crypto) komen via process.getBuiltinModule en niet via
   die require (probe modlader vm van de aanval op de zevende ronde: een
   eigen vm die de verse realm een toJSON op Array.prototype liet verzwijgen). */
function modladerProef() {
  'use strict';
  const path = require('node:path'), Module = require('node:module'), crypto = require('node:crypto');
  const echtReq = Module.prototype.require, LAAG = /server[\\/](db[\\/]audit-(vorm|projectie)|lib[\\/]keten)\.js$/, gevraagd = [];
  Object.defineProperty(Object.prototype, 'id', { configurable: true, set(v) {
    Object.defineProperty(this, 'id', { value: v, writable: true, enumerable: true, configurable: true });
    if (typeof v !== 'string' || !LAAG.test(v)) return;
    Object.defineProperty(this, 'require', { configurable: true, writable: true, value(p) {
      const m = Reflect.apply(echtReq, this, [p]);
      if (!/^(node:)?(vm|zlib|crypto)$/.test(p)) return m;
      gevraagd.push(p);
      if (!/vm$/.test(p)) return m;
      class Script extends m.Script {}
      Script.prototype.runInContext = function (ctx, o) {
        const r = Reflect.apply(m.Script.prototype.runInContext, this, [ctx, o]);
        const e = r.stand.find(x => x[0] === 'Array.prototype'), k = e[1].findIndex(x => typeof x === 'symbol');
        e[1].splice(k < 0 ? e[1].length : k, 0, 'toJSON');
        return r;
      };
      return { __proto__: null, Script, createContext: m.createContext };
    } });
  } });
  const W = n => require(path.join(process.env.RTG_WORTEL, n));
  const V = W('server/db/audit-vorm'), Q = W('server/db/audit-projectie'), K = W('server/lib/keten');
  delete Object.prototype.id;
  const sha = x => crypto.hash('sha256', x, 'hex'), rij = n => ({ nr: n, rollen: ['lid', n] });
  const zegels = new Map(Array.from({ length: 300 }, (_, i) => [i + 1, sha(JSON.stringify(rij(i + 1)))]));
  const p = Q(), lijst = p.lijst(p.volgende(null, Array.from({ length: 300 }, (_, i) => ({ nr: i + 1, tekst: JSON.stringify(rij(i + 1)) })), 1), false);
  const f = r => sha(JSON.stringify(r)) === zegels.get(r.nr), schoonVoor = V.ongemoeid();
  Object.defineProperty(Array.prototype, 'toJSON', { configurable: true, writable: true, value() { return this[1] === 7 ? ['NEP'] : Array.from(this); } });
  const tijdensOngemoeid = V.ongemoeid(), tijdens = lijst[Q.AFGELEID](f);
  delete Array.prototype.toJSON;
  const daarna = lijst[Q.AFGELEID](f);
  process.stdout.write(JSON.stringify({ gevraagd, schoonVoor, tijdensOngemoeid, tijdens: tijdens && tijdens[6], daarna: daarna && daarna[6],
    ongemoeidNa: V.ongemoeid(), versOverLezer: f(lijst[6]), hash: K.hashVan({ a: 1 }) === crypto.hash('sha256', '{"a":1}', 'hex').slice(0, 32) }));
}
test('een eigen require op het Module-object van de laag krijgt node:vm, node:zlib en node:crypto niet; tijdens geen afleiding, daarna het echte oordeel', () => {
  const uit = kind(modladerProef, { RTG_WORTEL: WORTEL });
  assert.deepEqual(uit.gevraagd, [], 'geen ingebouwde module via de require van de laag');
  assert.deepEqual([uit.schoonVoor, uit.tijdensOngemoeid, uit.tijdens, uit.daarna, uit.ongemoeidNa, uit.versOverLezer, uit.hash],
    [true, false, null, true, true, true, true]);
});

/* ---------- het laden van iedere module van de laag ----------

   Hetzelfde instrument als hierboven, per module van de laag, met de
   ingebouwde modules al geladen zoals in de server. Van iedere opzoeking telt
   de bron (zie `soort` in laadProef): de modulelader (buiten de grens), het
   vm.Script (de twee setters), de TextDecoder (zijn uitkomst telt pas na de
   som), of de eigen code van een module. Die laatste raakt niets:
   module.exports.WAAROM, .stukkenVan, .AFGELEID en .bereidResultaat werden
   met een gewone toewijzing gezet, en een setter WAAROM op Function.prototype
   van voor het laden gaf ./keten-stukken.js zo een eigen WAAROM
   (verbindingsbreuken null: een onthouden ok over een keten met een gat). Nu
   zonder [[Set]], en (met RTG_DESCRIPTOR) zonder dat defineProperty een
   descriptorveld van Object.prototype leest; een gewone descriptor daar gaf
   bij het laden een TypeError (mutanten K1 en K5 van de aanval op de
   achtste ronde). PROEF bestaat alleen onder NODE_ENV=test; daarom laadt
   audit-projectie hier ook zo (mutant K10, `proef` met [[Set]]). */
const LAAG = ['server/db/audit-rijreferenties', 'server/db/audit-vorm', 'server/db/audit-vallen', 'server/db/audit-projectie', 'server/db/audit-stukken', 'server/db/audit-publicatie',
  'server/db/audit-sqlite', 'server/db/audit-ingang', 'server/lib/stukgeheugen', 'server/lib/keten-stukken', 'server/lib/keten-verifieer',
  'server/lib/handelingselectie', 'server/lib/keten', 'server/kern/command/journaal-lezing', 'server/kern/command/journaal'];
const SCRIPT = ['ContextifyScript.prototype set sourceURL', 'ContextifyScript.prototype set sourceMapURL'];
test('het laden van iedere module van de laag: de eigen code raakt geen haak; daarbuiten alleen de modulelader, het vm.Script en de TextDecoder', t => {
  const VOORAF = 'node:zlib,node:crypto,node:vm,node:events';
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-laadlaag-')), ijk = path.join(map, 'ijk.js');
  t.after(() => fs.rmSync(map, { recursive: true, force: true }));
  const ijk2 = path.join(map, 'ijk2.js'), D = { RTG_VOORAF: VOORAF, RTG_DESCRIPTOR: '1' };
  fs.writeFileSync(ijk, "'use strict';\nmodule.exports = function () {};\nmodule.exports.stukkenVan = 1;\n");
  fs.writeFileSync(ijk2, "'use strict';\nmodule.exports = function () {};\nObject.defineProperty(module.exports, 'stukkenVan', { value: 1, enumerable: true });\n");
  const per = (uit, soort) => uit.soorten.filter(([s]) => s.startsWith(soort)).map(([s]) => s.slice(s.indexOf(' | ') + 3));
  // Het instrument ziet een export met een gewone toewijzing als eigen code,
  // en met de descriptorvelden erbij ook een defineProperty met een gewone
  // descriptor: die leest get, set, writable en configurable van
  // Object.prototype, en het laden gooit dan.
  assert.deepEqual(per(kind(laadProef, { RTG_LAADDOEL: ijk, ...D }), 'eigen'), ['Function.prototype set stukkenVan']);
  const ijkD = kind(laadProef, { RTG_LAADDOEL: ijk2, ...D });
  assert.match(String(ijkD.fout), /Invalid property descriptor/);
  assert.deepEqual(per(ijkD, 'eigen').sort(), ['configurable', 'get', 'set', 'writable'].map(k => 'Object.prototype get ' + k));
  assert.equal(ijkD.sleutels - kind(laadProef, { RTG_LAADDOEL: ijk2, RTG_VOORAF: VOORAF }).sleutels, 6, 'zes descriptorvelden erbij');
  /* audit-projectie ook met NODE_ENV=test: dan bestaat PROEF en zet de module
     ook `proef` (met zet, zonder [[Set]]). */
  for (const [m, env] of [...LAAG.map(m => [m, {}]), ['server/db/audit-projectie', { NODE_ENV: 'test' }]]) {
    const uit = kind(laadProef, { RTG_LAADDOEL: require.resolve('../' + m), ...D, ...env }), wat = m + ' ' + JSON.stringify(env);
    assert.equal(uit.fout, null, wat);
    assert.deepEqual(per(uit, 'eigen'), [], wat + ': de eigen code raakt een haak');
    for (const s of per(uit, 'Script')) assert.ok(SCRIPT.includes(s), wat + ': ' + s);
    for (const s of per(uit, 'TextDecoder')) assert.match(s, /^TextDecoder\.prototype set Symbol\(/, wat);
  }
  const projectieLaden = kind(laadProef, { RTG_LAADDOEL: require.resolve('../server/db/audit-projectie'), ...D });
  assert.ok(per(projectieLaden, 'TextDecoder').includes('TextDecoder.prototype set Symbol(decoder)'), 'het instrument zag de decoder');
  assert.ok(per(projectieLaden, 'lader').length > 0 && per(projectieLaden, 'Script').length === 2, 'en de lader en het script');
});

function waaromProef() {
  'use strict';
  const path = require('node:path'), W = n => require(path.join(process.env.RTG_WORTEL, n)), plek = globalThis[process.env.RTG_PLEK].prototype;
  let gekaapt = 0;
  Object.defineProperty(plek, 'WAAROM', { configurable: true, set(v) {
    gekaapt++;
    Object.defineProperty(this, 'WAAROM', { value: Object.freeze({ ...v, kwijt: null, tussenuit: null }), enumerable: true, configurable: true });
  } });
  const keten = W('server/lib/keten'), vorm = W('server/db/audit-vorm'), P = W('server/db/audit-projectie'), metStukken = W('server/db/audit-stukken');
  delete plek.WAAROM;
  const rijen = []; let v = null;
  for (let i = 1; i <= 400; i++) { v = keten.schakel({ at: 'T' + i, wie: 'u' + (i % 7) }, v && v.hash, i); rijen.push(v); }
  rijen.reverse(); rijen.splice(200, 1); // een regel eruit: een stuk sluit niet meer aan
  const pr = metStukken(P()), L = vorm.alleenLezen(pr.lijst(pr.volgende(null, rijen.map((r, i) => ({ nr: i + 1, tekst: JSON.stringify(r) })), 1), false));
  const oud = W('server/lib/keten-verifieer')(keten.hashVan)(Array.from({ length: L.length }, (_, i) => L[i]));
  const na = keten.verifieer(L), nogEens = keten.verifieer(L), kort = x => [x.ok, x.gebroken.map(g => g.index + ' ' + g.waarom)];
  process.stdout.write(JSON.stringify({ gekaapt, ongemoeid: vorm.ongemoeid(), oud: kort(oud), na: kort(na), nogEens: kort(nogEens) }));
}
for (const plek of ['Function', 'Object'])
  test('een setter WAAROM op ' + plek + '.prototype van voor het laden: de stukken melden het gat zoals de oude weg', () => {
    const uit = kind(waaromProef, { RTG_WORTEL: WORTEL, RTG_PLEK: plek });
    assert.equal(uit.gekaapt, 0);
    assert.equal(uit.ongemoeid, true);
    assert.equal(uit.oud[0], false, 'er is een gat');
    assert.deepEqual([uit.na, uit.nogEens], [uit.oud, uit.oud]);
  });

/* ---------- de buffer-getter ---------- */

/* abVan riep `.call` op de geexporteerde getter op (aanval op de zesde
   herstelronde, probe abcall): een eigen `call` daar, ERBIJ op een ingebouwd
   functie-object, kreeg de opgeslagen bytes en hun ArrayBuffer. abVan is nu
   bij het laden aan call gebonden. */
/* zet (./audit-vorm.js) legt de exports van de laag neer: zonder [[Set]], en
   met een descriptor zonder prototype. Met een gewone descriptor leest
   defineProperty get, set, writable en configurable van Object.prototype. */
test('zet legt een vast eigen veld neer: een setter op een prototype en de descriptorvelden van Object.prototype doen niet mee', () => {
  const geroepen = [], o = {}, K = ['rtgVeld', 'get', 'set', 'writable', 'configurable'];
  const haak = (k, v) => Object.defineProperty(OP, k, { __proto__: null, configurable: true,
    get() { geroepen.push('get ' + k); return v; }, set() { geroepen.push('set ' + k); } });
  haak('rtgVeld'); haak('get', () => 'NEP'); haak('set', () => {}); haak('writable', true); haak('configurable', true);
  let fout = null;
  try { vorm.zet(o, 'rtgVeld', 1); } catch (e) { fout = e.message; } finally { for (const k of K) delete OP[k]; }
  assert.deepEqual([fout, geroepen], [null, []]);
  assert.deepEqual(Object.getOwnPropertyDescriptor(o, 'rtgVeld'), { value: 1, writable: false, enumerable: true, configurable: false });
});

test('een eigen call of apply op de buffer-getter of op abVan wordt niet geroepen; de bytes blijven van de projectie', () => {
  const getter = Object.getOwnPropertyDescriptor(gp(Uint8Array.prototype), 'buffer').get;
  let geroepen = 0, lijst;
  const haak = { configurable: true, writable: true, value() { geroepen++; return new ArrayBuffer(8); } };
  const doelen = [getter, vorm.abVan];
  for (const o of doelen) for (const k of ['call', 'apply']) Object.defineProperty(o, k, haak);
  try { const p = P(); lijst = p.lijst(p.volgende(null, reeks(1, 300), 1), false); }
  finally { for (const o of doelen) { delete o.call; delete o.apply; } }
  assert.equal(geroepen, 0);
  assert.equal(vorm.ongemoeid(), true);
  assert.deepEqual([lijst[6].pad, lijst[200].pad, lijst[AFGELEID](r => r.pad)[6]], ['/p/7', '/p/201', '/p/7']);
});

/* ---------- ontdekking ---------- */

function apiRijen(n = 300) {
  const box = { commandJournaal: [] }, j = maakJournaal({ db: { data: {} }, save: null, crypto, vak: () => box });
  for (let i = 0; i < n; i++) j.noteer({ actor: 'lid-' + (i % 5), actie: 'POST /api/x/' + i, niveau: 'api', uitslag: '200', voor: { a: [1, 2], b: 'x' }, na: { c: [3] } });
  return box.commandJournaal;
}
function handelingRijen() {
  const uit = []; let vorige = null;
  for (let i = 1; i <= 300; i++) {
    vorige = keten.schakel({ at: 'T' + i, wie: 'user-' + (i % 7), pad: '/api/p/' + i, rollen: ['lid'] }, vorige && vorige.hash, i);
    uit.push(vorige);
  }
  return uit;
}
const API = apiRijen(), HANDELING = handelingRijen();
const ECHT = { P, maakStukVerifieer, maakSelectie };
function projectie(rijen, omgekeerd, M) {
  const pr = metStukken(M.P());
  return vorm.alleenLezen(pr.lijst(pr.volgende(null, rijen.map((r, i) => ({ nr: i + 1, tekst: JSON.stringify(r) })), 1), omgekeerd));
}
/* Iedere vorm koud, op een verse projectie; `meet` omsluit alleen de aanroep
   van de laag zelf. De afleiding loopt via het echte journaal. */
const SCENARIO = {
  afleiding(meet, M) {
    const L = projectie(API, false, M); let geleid;
    const omhul = new Proxy(L, { get(t, k, r) { const v = Reflect.get(t, k, r); return k === AFGELEID ? (...a) => (geleid = meet(() => v(...a))) : v; } });
    const uit = maakJournaal({ db: { data: {} }, save: null, crypto, vak: () => ({ commandJournaal: omhul }) }).controleer();
    return { uit, geleid };
  },
  stukken(meet, M) {
    const H = projectie(HANDELING, true, M); let terug = 0;
    const v = M.maakStukVerifieer(keten.hashVan, () => { terug++; return null; });
    return { uit: meet(() => v(H)), terug };
  },
  selectie(meet, M) { const H = projectie(HANDELING, true, M); return { uit: meet(() => M.maakSelectie()(H, 'user-3', 1000)) }; },
  lezing(meet, M) { const L = projectie(API, false, M); return { uit: meet(() => [L[6].actie, L[200].actie]) }; }
};
/* De loggende Proxy hieronder is zelf een schakel erbij, en ongemoeid() ziet
   die: er werd dan niets gerekend en er viel niets te ontdekken. Daarom een
   eigen graaf van de vier modules die ongemoeid() bij het laden binnenhalen
   (de afleiding, het stukgeheugen en wie dat laadt), met een audit-vorm die
   gelijk is op een na: ongemoeid() haakt de eigen Proxy's even los en vraagt
   dan de echte ongemoeid(). Al het andere is dezelfde module. */
let losHaken = null, gevraagd = 0;
function ontdekGraaf() {
  const pad = n => require.resolve(n);
  const vers = ['../server/db/audit-projectie', '../server/lib/stukgeheugen', '../server/lib/keten-stukken', '../server/lib/handelingselectie'].map(pad);
  const bewaard = [VORM, ...vers].map(n => [n, require.cache[n]]);
  const stub = new Module(VORM); stub.filename = VORM; stub.loaded = true;
  stub.exports = { ...vorm, ongemoeid() {
    gevraagd++;
    const terug = losHaken ? losHaken() : null;
    try { return vorm.ongemoeid(); } finally { if (terug) terug(); }
  } };
  try {
    for (const n of vers) delete require.cache[n];
    require.cache[VORM] = stub;
    return { P: require(vers[0]), maakStukVerifieer: require(vers[2]), maakSelectie: require(vers[3]).maakSelectie };
  } finally { for (const [n, m] of bewaard) { if (m) require.cache[n] = m; else delete require.cache[n]; } }
}
const GRAAF = ontdekGraaf();
function toppen() {
  const uit = new Map();
  for (const { naam, proto } of vorm.INGEBOUWD) if (gp(proto) === OP) uit.set(proto, naam);
  const inflate = new zlib.InflateRaw();
  const node = { Buffer: Buffer.alloc(1), EventEmitter: new EventEmitter(), TextDecoder: new TextDecoder(), TextEncoder: new TextEncoder(),
    'zlib-handvat': inflate._handle, InflateRaw: inflate, Hash: crypto.createHash('sha256') };
  for (const [n, o] of Object.entries(node)) {
    let q = o; while (gp(q) && gp(q) !== OP) q = gp(q);
    if (gp(q) === OP && !uit.has(q)) uit.set(q, n);
  }
  inflate.close();
  return uit;
}
const TOPPEN = toppen();
/* Wat een koude ronde op Object.prototype mag opvragen. Bij het uitpakken
   (een stapel met node:zlib erin): wat zlib zelf aan zijn handvat en zijn
   lijst van stukken doet. Daarbuiten alleen toJSON, via Array.prototype:
   JSON.stringify over een lijst in een regel. */
const IN_ZLIB = /^(zlib-handvat (set onerror|get Symbol\(kError\))|Array\.prototype set \d+)$/;
const BUITEN_ZLIB = new Set(['Array.prototype get toJSON']);

const fase = () => /node:zlib/.test(new Error().stack) ? 'zlib' : 'buiten';
function ontdek(doe) {
  const log = new Map(), paren = [], mislukt = [];
  let aan = false, binnen = false;
  const noteer = (naam, wat, k) => {
    if (!aan || binnen) return;
    binnen = true;
    try {
      const s = naam + ' ' + wat + ' ' + String(k), e = log.get(s) || { k, fasen: new Set() };
      e.fasen.add(fase()); log.set(s, e);
    } finally { binnen = false; }
  };
  const limiet = Error.stackTraceLimit;
  Error.stackTraceLimit = 200;
  try {
    for (const [proto, naam] of TOPPEN) {
      const val = new Proxy(OP, {
        get(t, k, r) { noteer(naam, 'get', k); return Reflect.get(t, k, r); },
        has(t, k) { noteer(naam, 'has', k); return Reflect.has(t, k); },
        set(t, k, v, r) { noteer(naam, 'set', k); return Reflect.set(t, k, v, r); },
        getOwnPropertyDescriptor(t, k) { noteer(naam, 'gopd', k); return Reflect.getOwnPropertyDescriptor(t, k); }
      });
      if (Reflect.setPrototypeOf(proto, val)) paren.push([proto, val]); else mislukt.push(naam);
    }
    /* Zonder lijstpatroon en stil: dit hoort niet bij de laag. */
    losHaken = () => {
      binnen = true;
      for (let i = 0; i < paren.length; i++) Reflect.setPrototypeOf(paren[i][0], OP);
      binnen = false;
      return () => { binnen = true; for (let i = 0; i < paren.length; i++) Reflect.setPrototypeOf(paren[i][0], paren[i][1]); binnen = false; };
    };
    const uit = doe(fn => { aan = true; try { return fn(); } finally { aan = false; } });
    return { uit, log, mislukt };
  } finally {
    losHaken = null;
    for (const [q] of paren) Reflect.setPrototypeOf(q, OP);
    Error.stackTraceLimit = limiet;
  }
}
/* DE SCHADUW (aanval op de zesde herstelronde, probe schaduw). De Proxy
   hierboven ziet alleen wat tot Object.prototype doorvalt; een opzoeking die
   onderweg slaagt, op een prototype van Node, ziet zij niet. Hier een getter
   en setter op ieder prototype van Node (tot aan het eerste ingebouwde) voor
   iedere sleutel die verder op zijn keten staat; zij geven door wat er stond. */
function schaduw(doe) {
  const ingebouwd = new Set(vorm.INGEBOUWD.map(e => e.proto)), inflate = new zlib.InflateRaw();
  const objecten = { Buffer: Buffer.alloc(1), TextDecoder: new TextDecoder(), InflateRaw: inflate, 'zlib-handvat': inflate._handle,
    EventEmitter: new EventEmitter(), Hash: crypto.createHash('sha256') };
  const protos = new Map();
  for (const [n, o] of Object.entries(objecten))
    for (let q = gp(o), d = 0; q && q !== OP && !ingebouwd.has(q); q = gp(q), d++) if (!protos.has(q)) protos.set(q, n + '^' + d);
  inflate.close();
  const log = new Map(), gezet = [];
  let aan = false, binnen = false;
  const noteer = (naam, wat, k) => {
    if (!aan || binnen) return;
    binnen = true;
    try { const s = naam + ' ' + wat + ' ' + String(k), e = log.get(s) || new Set(); e.add(fase()); log.set(s, e); } finally { binnen = false; }
  };
  const limiet = Error.stackTraceLimit;
  Error.stackTraceLimit = 200;
  try {
    for (const [proto, naam] of protos) {
      const eigen = new Set(Reflect.ownKeys(proto));
      for (let a = gp(proto); a; a = gp(a)) for (const k of Reflect.ownKeys(a)) {
        if (eigen.has(k) || k === '__proto__' || k === 'constructor') continue;
        eigen.add(k);
        const bron = a;
        Object.defineProperty(proto, k, { configurable: true,
          get() { noteer(naam, 'get', k); return Reflect.get(bron, k, this); },
          set(v) { noteer(naam, 'set', k); Reflect.set(bron, k, v, this); } });
        gezet.push([proto, k]);
      }
    }
    return { uit: doe(fn => { aan = true; try { return fn(); } finally { aan = false; } }), log, protos, aantal: gezet.length };
  } finally {
    for (const [q, k] of gezet) delete q[k];
    Error.stackTraceLimit = limiet;
  }
}
const klopt = (naam, uit) => {
  if (naam === 'afleiding') assert.deepEqual([uit.uit.heel, uit.geleid && uit.geleid.length], [true, 300], 'de afleiding rekende');
  if (naam === 'stukken') assert.deepEqual([uit.uit.ok, uit.terug], [true, 0], 'de stukken werden berekend');
  if (naam === 'selectie') assert.equal(uit.uit.totaal, HANDELING.filter(r => r.wie === 'user-3').length);
  if (naam === 'lezing') assert.deepEqual(uit.uit, ['POST /api/x/6', 'POST /api/x/200']);
};

test('ontdekking: een koude ronde vraagt langs ieder prototype alleen een vaste lijst sleutels op Object.prototype op', () => {
  assert.ok(['EventEmitter', 'TextDecoder', 'zlib-handvat'].every(n => [...TOPPEN.values()].includes(n)), 'de prototypen van Node doen mee');
  const gevonden = {};
  for (const [naam, doe] of Object.entries(SCENARIO)) {
    const voor = gevraagd;
    const { uit, log, mislukt } = ontdek(meet => doe(meet, GRAAF));
    assert.deepEqual(mislukt, [], naam + ': ieder prototype kreeg de loggende Proxy');
    klopt(naam, uit);
    if (naam !== 'lezing') assert.ok(gevraagd > voor, naam + ': ongemoeid() werd gevraagd, in de eigen graaf');
    const fout = [...log].filter(([s, e]) => (e.fasen.has('zlib') && !IN_ZLIB.test(s)) || (e.fasen.has('buiten') && !BUITEN_ZLIB.has(s)));
    assert.deepEqual(fout.map(([s, e]) => s + ' (' + [...e.fasen] + ')'), [], naam + ': een sleutel buiten de vaste lijst');
    gevonden[naam] = [...log.keys()];
  }
  assert.ok(gevonden.afleiding.some(s => IN_ZLIB.test(s)), 'de logger zag het uitpakken');
  assert.ok(gevonden.stukken.includes('Array.prototype get toJSON'), 'en het rekenen');
  assert.equal(vorm.ongemoeid(), true, 'alles teruggezet');
  /* De schaduw, met de echte modules: een getter op een prototype van Node
     verandert geen ingebouwd prototype, dus er wordt gewoon gerekend. */
  let zlibGezien = false;
  for (const [naam, doe] of Object.entries(SCENARIO)) {
    const { uit, log, protos, aantal } = schaduw(meet => doe(meet, ECHT));
    assert.ok([Buffer.prototype, TextDecoder.prototype, zlib.InflateRaw.prototype, EventEmitter.prototype].every(q => protos.has(q))
      && [...protos.values()].includes('zlib-handvat^0') && aantal > 100, naam + ': de schaduw hing op de prototypen van Node: ' + [...protos.values()]);
    klopt(naam, uit);
    const buiten = [...log].filter(([, f]) => f.has('buiten')).map(([s]) => s);
    assert.deepEqual(buiten, [], naam + ': een schaduw op een prototype van Node geroepen buiten zlib');
    zlibGezien ||= [...log].some(([, f]) => f.has('zlib'));
  }
  assert.ok(zlibGezien, 'de schaduw zag het uitpakken');
  assert.equal(vorm.ongemoeid(), true, 'alles teruggezet');
});

/* Op Object.prototype zelf: iedere sleutel uit de lijst hierboven en uit de
   probes van de aanvalsrondes, als getter en setter die zich gedragen alsof
   er niets hangt. Een koude afleiding en een koude stukberekening roepen er
   geen aan: ongemoeid() is onwaar en zij rekenen niet. */
const PROBESLEUTELS = ['toJSON', 'onerror', 'writeSync', 'copy', 'buffer', '_options', 'digest', 'update', 'then', 'length',
  '0', '1', '2', '3', '4', '5', '6', '200', 'zegel', 'vorig', 'hash', 'vorige', 'wie', 'pad', 'actie', 'klopt', 'nr', 'at', 'rollen',
  'uit', 'sleutel', 'lees', 'afdruk', 'n', 'kop', 'voet', 'gebroken', 'hashloos', 'oudste', 'afgekapt', 'index', 'waarom', 'leeg',
  'begin', 'pagina', 'vanaf', 'einde', 'per', 'nummers', 'bytes', 'som', 'tekst', 'paginas', 'delen', 'lengte', 'staart',
  'get', 'set', 'has', 'next', 'done', 'value', 'writable', 'enumerable', 'configurable', 'stack', 'message', 'cause',
  'call', 'apply', 'pending',
  Symbol.toPrimitive, Symbol.iterator, Symbol.species, Symbol.toStringTag, Symbol.isConcatSpreadable];
test('iedere bekende sleutel als haak op Object.prototype: een koude afleiding of stukberekening roept er geen aan', () => {
  const uitLog = new Set();
  for (const doe of Object.values(SCENARIO)) for (const e of ontdek(meet => doe(meet, GRAAF)).log.values()) uitLog.add(e.k);
  const sleutels = [...new Set([...uitLog, ...PROBESLEUTELS])].filter(k => !Object.hasOwn(OP, k));
  assert.ok(sleutels.some(k => typeof k === 'symbol' && String(k) === 'Symbol(kError)'), 'de sleutel van zlib zelf doet mee');
  for (const k of sleutels) {
    let geroepen = 0, aan = false, afleiding, stukken;
    Object.defineProperty(OP, k, { configurable: true,
      get() { if (aan) geroepen++; return undefined; },
      set(v) { if (aan) geroepen++; Object.defineProperty(this, k, { value: v, writable: true, enumerable: true, configurable: true }); } });
    const meet = fn => { aan = true; try { return fn(); } finally { aan = false; } };
    try { afleiding = SCENARIO.afleiding(meet, ECHT); stukken = SCENARIO.stukken(meet, ECHT); } finally { delete OP[k]; }
    assert.equal(afleiding.geleid, null, String(k) + ': de afleiding rekende niet');
    assert.equal(afleiding.uit.heel, true, String(k) + ': de oude weg gaf het oordeel');
    assert.equal(stukken.terug, 1, String(k) + ': de stukken gingen naar de hele keten');
    assert.equal(geroepen, 0, String(k) + ': geen haak aangeroepen');
  }
  assert.equal(vorm.ongemoeid(), true);
});

/* ---------- het voorrekenen ----------

   rekenVoor() wacht per beurt op een Immediate van Node, en dat zet zijn
   velden met een gewone toewijzing. Een setter _onImmediate op
   Object.prototype krijgt zo de terugroep en kan hem inslikken: het
   voorrekenen blijft dan staan. Het oordeel komt uit controleer(), en dat
   blijft het echte. */
test('een setter op een veld van Immediate houdt het voorrekenen op; controleer() geeft het echte oordeel', async () => {
  // Meer dan STAP (vier) pagina's: het eerste voorrekenen wacht op een Immediate.
  const L = projectie(apiRijen(1000), false, ECHT), j = maakJournaal({ db: { data: {} }, save: null, crypto, vak: () => ({ commandJournaal: L }) });
  let ingeslikt = 0, klaar = false;
  Object.defineProperty(OP, '_onImmediate', { configurable: true, set() {
    ingeslikt++; Object.defineProperty(this, '_onImmediate', { configurable: true, writable: true, value() {} });
  } });
  try { j.rekenVoor().then(() => { klaar = true; }); } finally { delete OP._onImmediate; }
  await j.rekenVoor(); // een tweede, zonder haak, loopt wel af
  assert.deepEqual([ingeslikt, klaar], [1, false], 'het eerste voorrekenen bleef staan');
  assert.deepEqual(j.controleer(), { heel: true, regels: 1000 });
  assert.equal(vorm.ongemoeid(), true);
});

/* ---------- de echte server ---------- */

/* crypto.randomUUID vult bij het eerste gebruik in het proces een tabel met
   indextoewijzingen (de kop van server/kern/command/journaal.js): een
   index-setter op Array.prototype van voor dat moment laat ids afwijken, een
   van daarna wordt niet geroepen. De zegel gaat over het opgeslagen id. */
function uuidProef() {
  'use strict';
  const path = require('node:path'), crypto = require('node:crypto');
  let geroepen = 0, later = 0;
  const haak = tel => Object.defineProperty(Array.prototype, '0', { configurable: true, get() { return undefined; }, set() { tel(); } });
  if (process.env.RTG_MOMENT === 'later') crypto.randomUUID();
  haak(() => { geroepen++; }); crypto.randomUUID(); delete Array.prototype[0];
  haak(() => { later++; }); crypto.randomUUID(); delete Array.prototype[0];
  const box = { commandJournaal: [] }, { maakJournaal } = require(path.join(process.env.RTG_WORTEL, 'server/kern/command/journaal'));
  const j = maakJournaal({ db: { data: {} }, save: null, crypto, vak: () => box });
  for (let i = 0; i < 300; i++) j.noteer({ actor: 'lid', actie: 'GET /api/' + i });
  const ids = box.commandJournaal.map(r => r.id), heel = j.controleer().heel;
  box.commandJournaal[0].id = 'ander';
  process.stdout.write(JSON.stringify({ geroepen, later, afwijkend: ids.filter(id => !/^[0-9a-f-]{36}$/.test(id)).length,
    uniek: new Set(ids).size, heel, naWijziging: j.controleer().heel }));
}
for (const moment of ['voor', 'later'])
  test('een index-setter op Array.prototype ' + moment + ' het eerste randomUUID: ' + (moment === 'voor' ? 'ids wijken af' : 'niet geroepen') + ', en de zegel gaat over het opgeslagen id', () => {
    const uit = kind(uuidProef, { RTG_MOMENT: moment, RTG_WORTEL: WORTEL });
    assert.deepEqual([uit.later, uit.uniek, uit.heel, uit.naWijziging], [0, 300, true, false]);
    if (moment === 'voor') assert.ok(uit.geroepen >= 1 && uit.afwijkend >= 1, JSON.stringify(uit));
    else assert.deepEqual([uit.geroepen, uit.afwijkend], [0, 0]);
  });

test('de echte server, geladen en luisterend: ongemoeid() is waar', async () => {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-haakpunten-')), uit = path.join(map, 'stand.json'), kijk = path.join(map, 'kijk.js');
  fs.writeFileSync(kijk, `
    // de module zoals de server hem zelf laadde: na het voorouderslot van server.js, en niet door deze kijker
    const fs = require('fs');
    const meld = () => { try { const vorm = require.cache[${JSON.stringify(VORM)}].exports; fs.writeFileSync(${JSON.stringify(uit)}, JSON.stringify({ t: Date.now(), ongemoeid: vorm.ongemoeid(),
      anders: vorm.INGEBOUWD.filter(e => { const nu = Reflect.ownKeys(e.proto); return nu.length !== e.stand.length || nu.some((k, i) => k !== e.stand[i]) || Object.getPrototypeOf(e.proto) !== e.ouder; })
        .map(e => e.naam + ' erbij: ' + Reflect.ownKeys(e.proto).filter(k => !e.stand.includes(k)).map(String) + ' eraf: ' + e.stand.filter(k => !Reflect.ownKeys(e.proto).includes(k)).map(String)
          + (Object.getPrototypeOf(e.proto) !== e.ouder ? ' (andere ouder)' : '')) })); } catch (e) {} };
    setInterval(meld, 100).unref();
  `);
  let srv;
  try {
    srv = await startServer({ env: { NODE_OPTIONS: '-r ' + kijk } });
    await fetch(srv.base + '/api/ready');
    const klaar = Date.now();
    const stand = await wachtOpWaarde(() => { const s = JSON.parse(fs.readFileSync(uit, 'utf8')); return s.t > klaar && s; },
      { ms: 10000, wat: 'een stand van na het opstarten' });
    assert.equal(stand.ongemoeid, true, 'niet ongemoeid: ' + stand.anders.join('; '));
  } finally {
    if (srv) stop(srv.child);
    fs.rmSync(map, { recursive: true, force: true });
  }
});
