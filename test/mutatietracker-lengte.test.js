/* Collectiegrootte een keer per schrijfactie (zetVerschil en wegVerschil in
   server/db/mutatietracker-slag.js), differentieel.

   Twee exemplaren van de tracker in een proces, elk met een eigen wereld uit
   hetzelfde zaad. Kant A is de tracker zoals hij is. Kant B is een tweede
   exemplaar van dezelfde modules waarin zetVerschil en wegVerschil altijd
   null geven: dan telt de val voor en na vers, precies de oude weg. Na elke
   stap moeten gelijk zijn: de feiten van die stap (collectie, voorLengte,
   naLengte en hun aantal), de uitkomst of foutklasse, snapshot() en het
   logboek van de vreemde Proxy's, setters en valueOf: de nieuwe weg mag
   geen val vaker of minder vaak aanroepen. Elke honderd stappen en aan het
   eind ook de ruwe wereld (eigenschappen met vlaggen, prototypes, accessors,
   symbolen en gedeelde objecten) en hoe vaak de getter op de wortel liep.

   Daarnaast de ROUTE: waar de afleiding geldt, telt kant A de collectie een
   keer per val en kant B twee keer. Zonder die eis zou een afleiding die
   nooit iets afleidt hier ook slagen.

   De reeksen maken geen TypedArray, geen wortel die bij een lezing de
   collectie verandert en geen wortel in haar eigen collectie. Die drie
   staan alleen als vast geval in de derde toets.

   Twee mutanten op meldNa in de tracker, gedraaid tegen deze toets. De
   mutant zonder de tweede lezing (n = w) sterft op het vaste geval met een
   getter op de wortel. De mutant zonder de vergelijking n === w sterft
   alleen op het vaste geval met de globale van een vm-context als kind
   (het gastheerobject van de open grens): een setter van de zandbak
   vervangt de collectie, en kant A gaf met die mutant kaart:2>2 tegen
   kaart:2>3, op Node 22.23.5 en 26.15.0. Sinds de wacht 'de target is
   niet de wortel' leidt de val bij een wortel in haar eigen collectie niet
   meer af, en zonder dat geval overleeft de mutant deze toets.

   Draai: node --test test/mutatietracker-lengte.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { isProxy } = require('node:util').types;

const trackerPad = require.resolve('../server/db/mutatietracker');
const slagPad = require.resolve('../server/db/mutatietracker-slag');
const nieuw = require(trackerPad);
const slag = require(slagPad);
/* De tweeling: een tweede exemplaar met eigen toestand, daarna de cache terug. */
const bewaard = [trackerPad, slagPad].map(p => require.cache[p]);
for (const p of [trackerPad, slagPad]) delete require.cache[p];
const oud = require(trackerPad);
const oudeSlag = require.cache[slagPad].exports;
oudeSlag.zetVerschil = () => null;
oudeSlag.wegVerschil = () => null;
[trackerPad, slagPad].forEach((p, i) => { require.cache[p] = bewaard[i]; });

/* Welke uitslag kant A kreeg, om de dekking te kunnen eisen. */
const dekking = new Map();
for (const naam of ['zetVerschil', 'wegVerschil']) {
  const echt = slag[naam];
  slag[naam] = function (w, doel) {
    const d = echt.apply(this, arguments);
    const k = naam + ':' + (d === null ? 'vers' : (doel === w ? 'wortel' : 'genest') + d);
    dekking.set(k, (dekking.get(k) || 0) + 1);
    return d;
  };
}

const feiten = { A: [], B: [] };
nieuw.voegWaarnemerToe(f => feiten.A.push(f.collectie + ':' + f.voorLengte + '>' + f.naLengte));
oud.voegWaarnemerToe(f => feiten.B.push(f.collectie + ':' + f.voorLengte + '>' + f.naLengte));

function rng(zaad) {
  let a = zaad >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const geheel = (r, n) => Math.floor(r() * n);
const kies = (r, lijst) => lijst[geheel(r, lijst.length)];

/* Per kant een logboek en een toestand; setters, valueOf en vreemde vallen
   kijken naar `kant` om te weten in welke wereld ze werken. */
let kant = null;
const zij = {};
const logboek = { A: [], B: [] };
const log = (...x) => { if (kant) logboek[kant].push(x.map(String).join(' ')); };
const etiket = new WeakMap();
const merk = (o, naam) => { etiket.set(o, naam); return o; };
const doelVan = new WeakMap();

/* Eigen code die de collectie verandert buiten de ene sleutel om: om de
   beurt een sleutel erbij of eraf, ruw, in elke kaart van deze kant. */
function wortelWerk() {
  const s = zij[kant];
  if (!s) return;
  const n = ++s.n;
  log('wortelwerk', n);
  for (const c of [s.wereld.kaart, s.wereld.ander, s.wereld.nul, s.X, s.Y, s.vreemdDoel, s.wereld.lijst]) {
    if (!c || typeof c !== 'object') continue;
    if (n % 4 === 3) {
      const k = Reflect.ownKeys(c).find(x => typeof x === 'string' && /^[kz]/.test(x));
      if (k !== undefined) Reflect.deleteProperty(c, k);
    } else Reflect.set(c, Array.isArray(c) ? String(c.length + 2) : 'z' + n, n);
  }
}

/* `index` zwijgt over array-indexen: boven Array.prototype ziet de val ook
   elke push in het logboek zelf, en die mag zichzelf niet loggen. */
function vreemdeProxy(doel, naam, index = true) {
  const l = (...x) => { if (index || typeof x[1] !== 'string' || !/^\d+$/.test(x[1])) log(naam, ...x); };
  const p = new Proxy(doel, {
    get(t, k, o) { l('get', k); return Reflect.get(t, k, o); },
    set(t, k, v, o) { l('set', k); if (k === 'wortel') wortelWerk(); return Reflect.set(t, k, v, o); },
    has(t, k) { l('has', k); return Reflect.has(t, k); },
    getOwnPropertyDescriptor(t, k) { l('gopd', k); return Reflect.getOwnPropertyDescriptor(t, k); },
    ownKeys(t) { l('ownKeys'); return Reflect.ownKeys(t); },
    getPrototypeOf(t) { l('proto'); return Reflect.getPrototypeOf(t); },
    deleteProperty(t, k) { l('delete', k); if (k === 'wortel') wortelWerk(); return Reflect.deleteProperty(t, k); },
    defineProperty(t, k, d) { l('define', k); return Reflect.defineProperty(t, k, d); }
  });
  doelVan.set(p, doel);
  return merk(p, naam);
}

/* De setters. `soort` zegt wat hij doet: alleen de wortel raken, de wortel
   raken en zichzelf als gewone eigenschap neerzetten, of alleen dat laatste. */
function maakSetter(soort, k) {
  return merk(function (v) {
    log('setter', soort, k);
    if (soort !== 'data') wortelWerk();
    if (soort !== 'wortel') Object.defineProperty(this, k, { value: v, writable: true, enumerable: true, configurable: true });
  }, 'setter-' + soort);
}
const getter = merk(function () { return 'g'; }, 'getter');

const SYMG = Symbol.for('rtg.toets.lengte');
const SYML = Symbol('lokaal');

function rijVan(r) {
  const s = geheel(r, 5);
  if (s === 0) return geheel(r, 100);
  if (s === 1) return 'tekst' + geheel(r, 9);
  if (s === 2) return [geheel(r, 9), { t: 1 }];
  return { id: 'r' + geheel(r, 1e6), sub: { t: geheel(r, 9) } };
}
function maakKaart(r) {
  const k = {};
  for (let i = 0, n = 2 + geheel(r, 6); i < n; i++) k['k' + i] = rijVan(r);
  return k;
}

function maakWereld(zaad, naam) {
  const r = rng(zaad);
  const kaart = maakKaart(r);
  kaart.sub = { x: 1, diep: { y: 2 } };
  kaart.lijstje = [1, 2, 3, { a: 1 }];
  delete kaart.lijstje[1];
  kaart.nul = Object.assign(Object.create(null), { z: 1 });
  kaart.vast = Object.freeze({ f: 1 });
  Object.defineProperty(kaart, 'verborgen', { value: 1, writable: true, enumerable: false, configurable: true });
  Object.defineProperty(kaart, 'vastVerborgen', { value: 1, writable: false, enumerable: false, configurable: false });
  kaart[SYMG] = 1;
  kaart.zelf = kaart;
  const ander = maakKaart(r);
  kaart.alias = ander;
  ander.terug = kaart;
  ander.sub = { q: 1 };
  const vpDoel = { v: 1, lijst: [1] };
  kaart.vp = vreemdeProxy(vpDoel, 'vp');
  const vreemdDoel = Object.assign(maakKaart(r), { sub: { b: 1 } });
  const nul = Object.assign(Object.create(null), maakKaart(r), { sub: { c: 1 } });
  const X = Object.assign(maakKaart(r), { o: { a: 1 } }), Y = Object.assign(maakKaart(r), { o: { b: 1 }, extra: 1 });
  const wereld = { kaart, ander, nul, lijst: [{ a: 1 }, 2, [3]], vreemd: vreemdeProxy(vreemdDoel, 'vreemd'), getal: 5 };
  const s = { naam, wereld, X, Y, vreemdDoel, origKaart: kaart, n: 0, getterTel: 0, vast: [] };
  /* Een collectie achter een getter die om de beurt een ander object geeft:
     na de write is de collectie dan soms niet meer hetzelfde object. */
  Object.defineProperty(wereld, 'wissel', { enumerable: true, configurable: true,
    get: merk(function () { return s.getterTel++ % 3 === 2 ? Y : X; }, 'wissel') });
  /* Prototypes met een setter: een gewone, een onder Array.prototype en een
     vreemde Proxy waarvan de set-val de wortel raakt bij 'wortel'. */
  s.protos = {
    eigen: merk(Object.create(Object.prototype, { via: { set: maakSetter('wortelData', 'via'), get: getter, configurable: true } }), 'proto-eigen'),
    arr: merk(Object.create(Array.prototype, { via: { set: maakSetter('wortel', 'via'), get: getter, configurable: true } }), 'proto-arr'),
    vreemd: vreemdeProxy({}, 'proto-vreemd'),
    O: Object.prototype, A: Array.prototype, N: null
  };
  s.p = (naam === 'A' ? nieuw : oud).bewaak(wereld);
  return s;
}

const pad = (o, ...ks) => { for (const k of ks) o = o !== null && typeof o === 'object' ? o[k] : undefined; return o; };
const DOELEN = [
  s => s.p.kaart, s => s.p.kaart, s => pad(s.p.kaart, 'sub'), s => pad(s.p.kaart, 'sub', 'diep'),
  s => pad(s.p.kaart, 'lijstje'), s => pad(s.p.kaart, 'nul'), s => pad(s.p.kaart, 'vast'),
  s => pad(s.p.kaart, 'zelf'), s => pad(s.p.kaart, 'zelf', 'sub'), s => pad(s.p.kaart, 'alias'),
  s => s.p.ander, s => pad(s.p.ander, 'terug'), s => pad(s.p.ander, 'terug', 'lijstje'),
  s => pad(s.p.kaart, 'vp'), s => pad(s.p.kaart, 'vp', 'lijst'), s => s.p.vreemd, s => pad(s.p.vreemd, 'sub'),
  s => s.p.nul, s => pad(s.p.nul, 'sub'), s => s.p.lijst, s => pad(s.p.lijst, '0'), s => pad(s.p.lijst, '2'),
  s => s.p.wissel, s => pad(s.p.wissel, 'o'), s => s.vast[s.vast.length - 1], s => s.vast[0]
];
const SLEUTELS = ['k0', 'k1', 'k2', 'n0', 'n1', 'n2', 'n3', 'sub', 'zelf', 'alias', 'verborgen', 'vastVerborgen',
  'length', '0', '1', '2', '5', '9', 'via', 'wortel', 'acc', 'pz', 'az', '__proto__', SYMG, SYML, SYML];

/* Een waarde wordt per kant opnieuw gemaakt uit hetzelfde recept. */
function waarde(rec, s) {
  switch (rec.soort) {
    case 'getal': return rec.n;
    case 'tekst': return 't' + rec.n;
    case 'leeg': return rec.n % 2 ? null : undefined;
    case 'object': return { id: rec.n, sub: { t: 1 } };
    case 'array': return [rec.n, , { x: 1 }];
    case 'proxy': return pad(s.p.kaart, 'sub');
    case 'ander': return s.wereld.ander;
    case 'valueOf': return { valueOf() { log('valueOf'); wortelWerk(); return rec.n % 4; } };
    case 'fnValueOf': return Object.assign(function () {}, { valueOf() { log('valueOf'); wortelWerk(); return rec.n % 4; } });
    case 'symbool': return SYML;
  }
}
const WAARDEN = ['getal', 'getal', 'tekst', 'leeg', 'object', 'object', 'array', 'proxy', 'ander', 'valueOf', 'symbool'];
const LENGTES = [0, 1, 2, 3, 5, 7, -1, 1.5, '2', 'valueOf', 'valueOf', 'fnValueOf'];

function recept(r) {
  const x = r();
  const soort = x < 0.36 ? 'zet' : x < 0.5 ? 'weg' : x < 0.6 ? 'houder' : x < 0.64 ? 'accessor' : x < 0.68 ? 'onopsombaar'
    : x < 0.72 ? 'prototype' : x < 0.76 ? 'objproto' : x < 0.79 ? 'arrproto' : x < 0.81 ? 'arrketen' : x < 0.87 ? 'lengte'
      : x < 0.91 ? 'vervang' : x < 0.94 ? 'houd' : x < 0.95 ? 'bevries' : x < 0.97 ? 'push' : 'houderproxy';
  const rec = { soort, doel: geheel(r, DOELEN.length), sleutel: kies(r, SLEUTELS), n: geheel(r, 1e4),
    waarde: { soort: kies(r, WAARDEN), n: geheel(r, 50) }, variant: kies(r, ['wortel', 'wortelData', 'data']),
    proto: kies(r, ['eigen', 'arr', 'vreemd', 'O', 'A', 'A', 'N']), lengte: kies(r, LENGTES), a: r(), b: r() };
  /* Nooit __proto__ op Object.prototype: die accessor is na afloop niet terug te zetten. */
  if (soort === 'objproto') rec.sleutel = rec.a < 0.8 ? 'pz' : kies(r, SLEUTELS.filter(x => x !== '__proto__'));
  if (soort === 'arrproto') rec.sleutel = rec.a < 0.5 ? 'az' : '9';
  if (soort === 'arrketen') rec.sleutel = rec.a < 0.6 ? 'wortel' : kies(r, SLEUTELS);
  return rec;
}

function voerUit(rec, s) {
  const doel = DOELEN[rec.doel](s);
  const object = doel !== null && typeof doel === 'object';
  const k = rec.sleutel, v = () => waarde(rec.waarde, s);
  switch (rec.soort) {
    case 'zet': if (!object) return 'geen doel'; doel[k] = v(); return 'ok';
    case 'weg': if (!object) return 'geen doel'; return delete doel[k];
    case 'push': if (!Array.isArray(doel)) return 'geen array'; return doel.push(v(), v());
    case 'lengte': {
      if (!object) return 'geen doel';
      doel.length = rec.lengte === 'valueOf' || rec.lengte === 'fnValueOf' ? waarde({ soort: rec.lengte, n: rec.n }, s) : rec.lengte;
      return doel.length;
    }
    case 'houder': {
      const ruw = [s.wereld.kaart, s.origKaart, s.wereld.ander, s.X, s.Y, s.wereld.nul, s.origKaart.sub][rec.n % 7];
      if (!ruw || typeof ruw !== 'object') return 'geen houder';
      return rec.a < 0.7 ? Reflect.set(ruw, rec.a < 0.35 ? 'h' + (rec.n % 13) : k, v()) : Reflect.deleteProperty(ruw, k);
    }
    case 'houderproxy':
      /* Een ruwe houder zet een trackerproxy als collectie neer. */
      s.wereld[rec.a < 0.5 ? 'kaart' : 'ander'] = pad(s.p.kaart, 'sub') || {};
      return 'ok';
    case 'accessor':
      if (!object) return 'geen doel';
      return Reflect.defineProperty(doel, k, rec.b < 0.2 ? { get: getter, enumerable: true, configurable: true }
        : { get: getter, set: maakSetter(rec.variant, k), enumerable: rec.b < 0.7, configurable: true });
    case 'onopsombaar':
      if (!object) return 'geen doel';
      return Reflect.defineProperty(doel, k, { value: v(), enumerable: false, configurable: rec.b < 0.8, writable: rec.a < 0.8 });
    case 'prototype': {
      if (!object) return 'geen doel';
      s.vast.push(doel);
      if (s.vast.length > 6) s.vast.shift();
      if (!Reflect.setPrototypeOf(doel, s.protos[rec.proto])) return 'proto geweigerd';
      doel[rec.a < 0.5 ? 'via' : rec.a < 0.7 ? 'wortel' : k] = v();
      return 'ok';
    }
    case 'objproto': case 'arrproto': {
      if (!object) return 'geen doel';
      const bij = rec.soort === 'objproto' ? Object.prototype : Array.prototype;
      Object.defineProperty(bij, k, { set: maakSetter(rec.variant, k), get: getter, configurable: true });
      try { doel[k] = v(); return 'ok'; } finally { delete bij[k]; }
    }
    case 'arrketen': {
      if (!object) return 'geen doel';
      const midden = vreemdeProxy(Object.create(Object.prototype), 'midden', false);
      Object.setPrototypeOf(Array.prototype, midden);
      try { doel[k] = v(); return 'ok'; } finally { Object.setPrototypeOf(Array.prototype, Object.prototype); }
    }
    case 'vervang': {
      const c = rec.a < 0.7 ? 'kaart' : rec.a < 0.85 ? 'ander' : 'nul';
      const keuzes = [() => pad(s.p.kaart, 'sub'), () => s.origKaart, () => maakKaart(rng(rec.n)), () => s.p.ander,
        () => 7, () => s.vast[0], () => s.origKaart, () => maakKaart(rng(rec.n))];
      s.p[c] = keuzes[Math.floor(rec.b * keuzes.length)]();
      return 'ok';
    }
    case 'houd': if (object) s.vast.push(doel); if (s.vast.length > 6) s.vast.shift(); return 'ok';
    case 'bevries': {
      if (!object || doel === s.p.kaart || doel === s.p.ander) return 'niet de wortel';
      if (rec.b < 0.5) Object.freeze(doel); else Object.preventExtensions(doel);
      return 'ok';
    }
  }
  throw new Error('onbekende stap ' + rec.soort);
}

const protoNaam = q => q === null ? 'null' : q === Object.prototype ? 'O' : q === Array.prototype ? 'A' : (etiket.get(q) || '?');
/* De ruwe wereld zonder een getter of val aan te roepen: een vreemde Proxy
   wordt via zijn target gelezen, een trackerproxy via doorgifte. */
function beeld(wortel) {
  const ids = new Map(), uit = [];
  const stap = (v, p) => {
    if (typeof v === 'function') { uit.push(p + ' fn ' + (etiket.get(v) || v.name)); return; }
    if (v === null || typeof v !== 'object') { uit.push(p + ' ' + typeof v + ' ' + String(v)); return; }
    if (ids.has(v)) { uit.push(p + ' #' + ids.get(v)); return; }
    ids.set(v, ids.size);
    const o = doelVan.has(v) ? doelVan.get(v) : v;
    uit.push(p + (o !== v ? ' vreemd' : isProxy(v) ? ' tracker' : '') + ' #' + ids.get(v) + ' ' + protoNaam(Object.getPrototypeOf(o)) +
      (Object.isExtensible(o) ? '' : ' dicht') + (Array.isArray(o) ? ' arr' : ''));
    for (const k of Reflect.ownKeys(o)) {
      const d = Reflect.getOwnPropertyDescriptor(o, k);
      const q = p + '.' + (typeof k === 'symbol' ? '@' + k.description : k) + ' ' + (d.enumerable ? 'e' : '-') + (d.configurable ? 'c' : '-');
      if ('value' in d) stap(d.value, q + (d.writable ? 'w' : '-'));
      else { stap(d.get, q + ' get'); stap(d.set, q + ' set'); }
    }
  };
  stap(wortel, '$');
  return uit.join('\n');
}
const staat = s => beeld({ wereld: s.wereld, X: s.X, Y: s.Y, orig: s.origKaart, vast: s.vast, vd: s.vreemdDoel }) +
  '\ngetter ' + s.getterTel + ' n ' + s.n;

function uitkomst(fn) {
  try {
    const w = fn();
    return { w: w !== null && typeof w === 'object' ? 'object' : typeof w === 'symbol' ? 'symbool' : typeof w === 'function' ? 'functie' : w };
  } catch (e) { return { fout: e.constructor.name }; }
}

function reeks(zaad, stappen) {
  const r = rng(zaad);
  const z = geheel(r, 2 ** 31);
  zij.A = maakWereld(z, 'A');
  zij.B = maakWereld(z, 'B');
  for (let st = 0; st < stappen; st++) {
    const rec = recept(r), uit = {};
    for (const k of ['A', 'B']) {
      feiten[k].length = 0; logboek[k].length = 0;
      kant = k;
      try { uit[k] = uitkomst(() => voerUit(rec, zij[k])); } finally { kant = null; }
    }
    const wat = `zaad ${zaad} stap ${st} ${rec.soort} ${String(rec.sleutel)}`;
    assert.deepEqual(feiten.A, feiten.B, wat + ': feiten');
    assert.deepEqual(uit.A, uit.B, wat + ': uitkomst');
    assert.deepEqual(logboek.A, logboek.B, wat + ': logboek');
    assert.deepEqual(nieuw.snapshot(), oud.snapshot(), wat + ': vuile collecties');
    if (st % 100 === 99 || st === stappen - 1) assert.equal(staat(zij.A), staat(zij.B), wat + ': ruwe wereld');
  }
}

test('de afgeleide lengte geeft dezelfde feiten als vers tellen, over 10 zaden van 20.000 stappen', () => {
  dekking.clear();
  for (let i = 0; i < 10; i++) reeks(0x1e57 + i * 7919, 20000);
  const d = Object.fromEntries(dekking);
  /* Elke uitslag moet ruim voorkomen, anders bewijst de reeks niets. */
  for (const k of ['zetVerschil:genest0', 'zetVerschil:wortel1', 'zetVerschil:wortel0', 'zetVerschil:vers',
    'wegVerschil:genest0', 'wegVerschil:wortel-1', 'wegVerschil:wortel0', 'wegVerschil:vers']) {
    assert.ok((d[k] || 0) >= 200, k + ' kwam ' + (d[k] || 0) + ' keer voor: ' + JSON.stringify(d));
  }
});

/* Deterministische gevallen: per wacht een geval waarin afleiden zonder die
   wacht een ander feit gaf, met het feit van vandaag letterlijk erbij.
   Twee voorwaarden in zuiver() hebben geen geval: w !== null en
   typeof w === 'object'. Weglaten verandert daar geen feit, want lengte()
   geeft voor alles wat geen object is 0 en de target is dan nooit de
   collectie. De prototypeklassen (null, Object.prototype, Array.prototype)
   zijn geen wacht maar de breedte van de afleiding; die pint de route. */
function tweeling(bouw, stappen) {
  const uit = {};
  for (const k of ['A', 'B']) {
    const ruw = bouw(), p = (k === 'A' ? nieuw : oud).bewaak(ruw);
    zij[k] = { wereld: ruw, X: null, Y: null, n: 0, vast: [] };
    feiten[k].length = 0; logboek[k].length = 0;
    kant = k;
    try { stappen(p, ruw); } finally { kant = null; }
    uit[k] = feiten[k].join(' ');
  }
  assert.equal(uit.A, uit.B, 'kant A en kant B');
  assert.deepEqual(logboek.A, logboek.B, 'logboek van kant A en kant B');
  return uit.A;
}

test('een ruwe houder tussen twee writes: de feiten van vandaag (lengte-houder)', () => {
  assert.equal(tweeling(() => ({}), (d) => {
    const houder = {};
    d.kaart = houder;
    d.kaart.a = 1;
    houder.b = 2;
    houder.c = 3;
    d.kaart.a = 5;
    d.kaart.z = 9;
  }), 'kaart:0>0 kaart:0>1 kaart:3>3 kaart:3>4');
});

test('elke wacht heeft een geval waarin afleiden zonder hem een ander feit gaf', () => {
  const basis = () => ({ kaart: { a: 1, b: { c: 1 }, l: [1, 2] }, ander: { x: 1 } });
  /* Een array als collectie: haar lengte is length, niet het aantal sleutels. */
  assert.equal(tweeling(() => ({ lijst: [1, 2] }), d => { d.lijst[5] = 1; }), 'lijst:2>6');
  /* Een setter op Object.prototype die de collectie een sleutel geeft. */
  assert.equal(tweeling(basis, d => {
    Object.defineProperty(Object.prototype, 'pz', { set: maakSetter('wortelData', 'pz'), configurable: true });
    try { d.kaart.b.pz = 1; d.kaart.pz = 2; } finally { delete Object.prototype.pz; }
  }), 'kaart:3>4 kaart:4>6');
  /* Een eigen accessor die zichzelf een gewone eigenschap maakt en de collectie raakt. */
  assert.equal(tweeling(basis, (d, ruw) => {
    Object.defineProperty(ruw.kaart.b, 'acc', { set: maakSetter('wortelData', 'acc'), configurable: true });
    d.kaart.b.acc = 1;
  }), 'kaart:3>4');
  /* Een setter op een eigen prototype van een array. */
  assert.equal(tweeling(basis, d => {
    const l = d.kaart.l;
    Object.setPrototypeOf(l, Object.create(Array.prototype, { via: { set: maakSetter('wortelData', 'via'), configurable: true } }));
    l.via = 1;
  }), 'kaart:3>4');
  /* Een vreemde Proxy als prototype: zijn set-val raakt de collectie. */
  assert.equal(tweeling(basis, d => {
    const b = d.kaart.b;
    Object.setPrototypeOf(b, vreemdeProxy({}, 'p'));
    b.wortel = 1;
  }), 'kaart:3>4');
  /* Array.prototype met een vreemde Proxy erboven. */
  assert.equal(tweeling(basis, d => {
    const l = d.kaart.l;
    Object.setPrototypeOf(Array.prototype, vreemdeProxy(Object.create(Object.prototype), 'm', false));
    try { l.wortel = 1; } finally { Object.setPrototypeOf(Array.prototype, Object.prototype); }
  }), 'kaart:3>4');
  /* 'length' met een object: ToNumber roept valueOf twee keer aan. */
  assert.equal(tweeling(basis, d => {
    d.kaart.l.length = { valueOf() { wortelWerk(); return 1; } };
  }), 'kaart:3>5');
  /* ... en met een functie: ook daar roept ToNumber valueOf aan. */
  assert.equal(tweeling(basis, d => {
    d.kaart.l.length = Object.assign(function () {}, { valueOf() { wortelWerk(); return 1; } });
  }), 'kaart:3>5');
  /* Een TypedArray die door volg() komt (prototype verwisseld): zijn [[Set]]
     roept valueOf van de waarde aan, ... */
  assert.equal(tweeling(() => ({ kaart: { a: 1, ta: Object.setPrototypeOf(new Float64Array(2), Object.prototype) } }), (d, ruw) => {
    d.kaart.ta[0] = { valueOf() { ruw.kaart.z = 1; return 3; } };
  }), 'kaart:2>3');
  /* ... en een index buiten bereik slaagt zonder dat er een sleutel bijkomt. */
  assert.equal(tweeling(() => ({ kaart: Object.setPrototypeOf(new Uint8Array(2), null) }), d => {
    d.kaart[7] = 1;
    d.kaart.x = 1;
  }), 'kaart:2>2 kaart:2>3');
  /* Symbolen tellen niet mee in Object.keys, ook niet bij weghalen. */
  assert.equal(tweeling(basis, d => {
    d.kaart[SYMG] = 1;
    delete d.kaart[SYMG];
  }), 'kaart:3>3 kaart:3>3');
  /* Een niet-opsombare sleutel weghalen. */
  assert.equal(tweeling(basis, (d, ruw) => {
    Object.defineProperty(ruw.kaart, 'stil', { value: 1, enumerable: false, configurable: true, writable: true });
    delete d.kaart.stil;
    delete d.kaart.a;
  }), 'kaart:3>3 kaart:3>2');
  /* Zelfverwijzing: een geneste weg naar de collectie zelf is de wortel. */
  assert.equal(tweeling(basis, (d, ruw) => {
    ruw.kaart.b.terug = ruw.kaart;
    d.kaart.b.terug.nieuw = 1;
    delete d.kaart.b.terug.nieuw;
  }), 'kaart:3>4 kaart:4>3');
  /* Alias van een andere wortel: genest in 'ander', dus geen kaart-feit. */
  assert.equal(tweeling(basis, (d, ruw) => {
    ruw.ander.ref = ruw.kaart;
    d.ander.ref.nieuw = 1;
  }), 'ander:2>2');
  /* De collectie vervangen door een eigen kind, en terug: een vastgehouden
     proxy is daarna wortel of kind, naar wat de collectie nu IS. */
  assert.equal(tweeling(basis, d => {
    const oudeWortel = d.kaart, kind = d.kaart.b;
    d.kaart = kind;
    kind.nieuw = 1;
    oudeWortel.nieuw = 1;
    d.kaart = oudeWortel;
    kind.later = 1;
  }), 'kaart:3>1 kaart:1>2 kaart:2>2 kaart:2>4 kaart:4>4');
  /* Een vreemde Proxy als kind: zijn vallen draaien eigen code. */
  assert.equal(tweeling(() => ({ kaart: { a: 1, vp: vreemdeProxy({ v: 1 }, 'vp') } }), d => {
    d.kaart.vp.wortel = 1;
    delete d.kaart.vp.wortel;
    d.kaart.vp.v = 2;
  }), 'kaart:2>3 kaart:3>4 kaart:4>4');
  /* Een vreemde Proxy als collectie: Object.keys draait zijn vallen. */
  assert.equal(tweeling(() => ({ vreemd: vreemdeProxy({ a: 1, b: { c: 1 } }, 'v') }), d => {
    d.vreemd.b.c = 2;
    d.vreemd.n = 1;
  }), 'vreemd:2>2 vreemd:2>3');
  /* De lezing van de wortel NA de write draait eigen code die de collectie
     een sleutel geeft en hetzelfde object teruggeeft. In de stap hieronder
     is d.kaart de eerste lezing; de set-val en de delete-val lezen elk voor
     en na. De lezer muteert bij de derde en de vijfde: ... */
  const naWrite = () => {
    const K = { a: 1, b: { c: 1, x: 2 } };
    let tel = 0;
    return { K, lees() { if (++tel > 2 && tel % 2) K['e' + tel] = 1; return K; } };
  };
  const stap = d => { const b = d.kaart.b; b.y = 1; delete b.x; };
  const viaVal = lees => ({ get: (t, k, o) => k === 'kaart' ? lees() : Reflect.get(t, k, o),
    has(t, k) { log('has', k); return k === 'kaart' || Reflect.has(t, k); },
    getOwnPropertyDescriptor(t, k) { log('gopd', k); return Reflect.getOwnPropertyDescriptor(t, k); } });
  /* ... als getter op de wortel, ... */
  assert.equal(tweeling(() => Object.defineProperty({}, 'kaart', { enumerable: true, get: naWrite().lees }), stap),
    'kaart:2>3 kaart:3>4');
  /* ... als get-val van een vreemde Proxy die zelf de wortel is, ... */
  assert.equal(tweeling(() => { const { K, lees } = naWrite(); return new Proxy({ kaart: K }, viaVal(lees)); }, stap),
    'kaart:2>3 kaart:3>4');
  /* ... en geerfd van een Proxy als prototype van de wortel (een array komt
     met elk prototype door volg()): daar is de collectie geen eigen
     eigenschap, en __lookupGetter__ vindt in die keten geen getter. De
     has-val zegt dat 'kaart' er is: een wacht met `in` in plaats van een
     eigen eigenschap leidt hier af en zakt. */
  assert.equal(tweeling(() => Object.setPrototypeOf([], new Proxy({}, viaVal(naWrite().lees))), stap),
    'kaart:2>3 kaart:3>4');
  /* De wortel als kind van zijn eigen collectie: een geneste write vervangt
     de collectie en een geneste delete haalt haar weg. De target is dan de
     wortel zelf, en dan telt de val vers. */
  const kring = () => { const R = { kaart: { a: 1 } }; R.kaart.wortel = R; return R; };
  assert.equal(tweeling(kring, d => { d.kaart.wortel.kaart = { x: 1, y: 2, z: 3 }; }), 'kaart:2>3');
  assert.equal(tweeling(kring, d => { delete d.kaart.wortel.kaart; }), 'kaart:2>0');
  /* Dezelfde delete met een getter op het prototype van de wortel erachter,
     die de collectie een sleutel geeft en dezelfde collectie teruggeeft.
     Zonder de wacht 'de target is niet de wortel' leidde kant A af tot
     kaart:2>2, want de collectie is na afloop hetzelfde object. */
  assert.equal(tweeling(() => {
    const K = { a: 1 };
    const R = Object.setPrototypeOf([], Object.create(Array.prototype, {
      kaart: { configurable: true, get() { K.extra = 1; return K; } } }));
    Object.defineProperty(R, 'kaart', { value: K, writable: true, enumerable: true, configurable: true });
    K.wortel = R;
    return R;
  }, d => { delete d.kaart.wortel.kaart; }), 'kaart:2>3');
  /* ... en via een set: de wortel is een array met de collectie op index 0,
     en length = 0 haalt haar weg. De getter staat nu op Array.prototype;
     de setter erbij laat de push van de waarnemer in dat venster slagen.
     Zonder de wacht bij een set was het feit van kant A 0:2>2. */
  let K0;
  assert.equal(tweeling(() => { K0 = { a: 1 }; const R = [K0]; K0.wortel = R; return R; }, d => {
    const kind = d[0].wortel;
    Object.defineProperty(Array.prototype, '0', { configurable: true, get() { K0.extra = 1; return K0; },
      set(v) { Object.defineProperty(this, '0', { value: v, writable: true, enumerable: true, configurable: true }); } });
    try { kind.length = 0; } finally { delete Array.prototype[0]; }
  }), '0:2>3');
  /* Dezelfde delete met een gewone wortel: de getter staat op Object.prototype. */
  assert.equal(tweeling(() => {
    const K = { a: 1 }, R = { kaartO: K };
    K.wortel = R;
    Object.defineProperty(Object.prototype, 'kaartO', { configurable: true, get() { K.extra = 1; return K; } });
    return R;
  }, d => { try { delete d.kaartO.wortel.kaartO; } finally { delete Object.prototype.kaartO; } }), 'kaartO:2>3');
  /* ... en met een Proxy als prototype van een array-wortel, zonder has-val:
     `in` zegt nee, de lezing geeft de collectie. */
  assert.equal(tweeling(() => {
    const K = { a: 1 };
    const R = Object.setPrototypeOf([], new Proxy({}, { get: (t, k, o) => k === 'kaart' ? Object.assign(K, { extra: 1 }) : Reflect.get(t, k, o) }));
    Object.defineProperty(R, 'kaart', { value: K, writable: true, enumerable: true, configurable: true });
    K.wortel = R;
    return R;
  }, d => { delete d.kaart.wortel.kaart; }), 'kaart:2>3');
  /* ... en met een array-wortel waarvan de getter twee lagen hoger staat,
     op Object.prototype: het directe prototype heeft hem niet. */
  assert.equal(tweeling(() => {
    const K = { a: 1 }, R = [];
    Object.defineProperty(R, 'kaartA', { value: K, writable: true, enumerable: true, configurable: true });
    K.wortel = R;
    Object.defineProperty(Object.prototype, 'kaartA', { configurable: true, get() { K.extra = 1; return K; } });
    return R;
  }, d => { try { delete d.kaartA.wortel.kaartA; } finally { delete Object.prototype.kaartA; } }), 'kaartA:2>3');
  /* De globale van een vm-context als kind (open grens): de setter van de
     zandbak vervangt de collectie, dus na de write is zij een ander object.
     Zonder de vergelijking n === w in meldNa gaf kant A kaart:2>2. */
  assert.equal(tweeling(() => {
    const ruw = { kaart: { a: 1 } }, zandbak = {};
    Object.defineProperty(zandbak, 'x', { configurable: true, enumerable: true, set() { ruw.kaart = { p: 1, q: 2, r: 3 }; } });
    ruw.kaart.g = Object.setPrototypeOf(require('node:vm').runInContext('this', require('node:vm').createContext(zandbak)), null);
    return ruw;
  }, d => { d.kaart.g.x = 1; }), 'kaart:2>3');
  /* Een collectie achter een getter: na de write een ander object. */
  assert.equal(tweeling(() => {
    const X = { a: 1, o: {} }, Y = { a: 1, b: 2, c: 3 };
    let tel = 0;
    return Object.defineProperty({}, 'w', { enumerable: true, get: () => (tel++ % 2 ? Y : X) });
  }, d => {
    const o = d.w.o;
    o.x = 1;
  }), 'w:3>2');
});

test('de route: een kaart met Object.prototype of null als prototype wordt een keer per val geteld, en een idem-registratie meldt hetzelfde', () => {
  const tellen = (k, fn, proto) => {
    const ruw = { payIdem: Object.assign(Object.create(proto), { _keys: [], sub: { a: 1 } }) };
    for (let i = 0; i < 40; i++) { ruw.payIdem['s' + i] = { ok: true }; ruw.payIdem._keys.push('s' + i); }
    const p = (k === 'A' ? nieuw : oud).bewaak(ruw);
    const echt = Object.keys;
    let n = 0;
    Object.keys = function (o) { if (o === ruw.payIdem) n++; return echt(o); };
    feiten[k].length = 0;
    try { fn(p.payIdem); } finally { Object.keys = echt; }
    return { n, feiten: feiten[k].join(' ') };
  };
  const idem = s => {
    s._keys.push('nieuw');
    s.nieuw = { ok: true };
    s.nieuw = { ok: true, herhaald: true };
    s.sub.a = 2;
    s.sub.length = 'lang';
    for (const weg of s._keys.splice(0, 2)) delete s[weg];
  };
  for (const proto of [Object.prototype, null]) {
    const a = tellen('A', idem, proto), b = tellen('B', idem, proto);
    assert.equal(a.feiten, b.feiten);
    assert.equal(a.feiten.split(' ').length, b.feiten.split(' ').length);
    /* push: index en length (2 vallen); twee writes op de collectie; twee
       geneste writes, waarvan een 'length' met tekst op een gewoon object;
       splice(0, 2) op 41: 39 verschuivingen, 2 deletes en length; twee
       deletes op de collectie. */
    const vallen = 2 + 2 + 2 + 39 + 2 + 1 + 2;
    assert.equal(b.n, 2 * vallen, 'de oude weg telt twee keer per val');
    assert.equal(a.n, vallen, 'de nieuwe weg telt een keer per val');
    assert.equal(a.feiten.split(' ')[0], 'payIdem:42>42');
    assert.match(a.feiten, /payIdem:42>43 payIdem:43>43 payIdem:43>43 /);
    assert.match(a.feiten, /payIdem:43>42 payIdem:42>41$/);
  }
});
