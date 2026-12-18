/* ============================================================================
   HET VOORVOEGSEL VAN HET SNELPAD (server/db/collectie-snelpad-bewijs.js)

   De betaalketen ververst betaalWaarheid na elke nieuwe betaling. Vaak is de
   levende collectie dan letterlijk de laatst vastgelegde tekst plus een paar
   nieuwe records achteraan. Voor precies dat geval bewijst voorvoegsel() de
   uitkomst zonder de basis te ontleden, de tweede keuring, de samenvoeging
   per record en de slotserialisatie.

   WAT HIER BEWEZEN WORDT
   1. De vlag van de keuring (server/db/collectie-contract.js): met een vlag
      ziet de wandeling geneste Proxy's, rawJSON en vreemde prototypes; het
      oordeel is met en zonder vlag hetzelfde.
   2. De voorwaarden van voorvoegsel() stuk voor stuk, ook op invoer die de
      beslisser nooit geeft: elke voorwaarde houdt een geval tegen dat zonder
      haar zou slagen. Twee uitzonderingen, waar alleen de reden vastligt: de
      lusgrens m < n (zonder haar zegt de vangst 'fout' in plaats van
      'staart') en de vangst zelf (zonder haar gooit de aanroep). Nagemaakte
      basisteksten worden nooit genomen.
   3. DE DRIELING. Drie echte SQLite-opslagen krijgen per geval dezelfde rij,
      dezelfde cache en een levende waarde uit hetzelfde zaad. De ene ververst
      langs het snelpad ZONDER voorvoegsel (de oude route), de tweede met, de
      derde langs het gewone pad. Oud en nieuw moeten na elk geval letterlijk
      gelijk zijn: jsonNa, rij, versie, cache, levende tekst, antwoord of fout,
      waarschuwingen en de telling van het snelpad. Neemt het nieuwe pad het
      voorvoegsel, dan laat ook het gewone pad dezelfde rij, cache en levende
      tekst achter. 20.000 gevallen met een vast zaad, met niet-canonieke
      getallen, dubbele sleutels, cijfersleutels, verwijderingen, nieuwe
      volgordes, nagemaakte teksten en geneste Proxy's, rawJSON, lijsten met
      een eigen prototype en kaarten zonder prototype.
   4. De echte betaalketen neemt het voorvoegsel bij begin().
   5. Vervuilde prototypes, in de drieling. Een accessor `vreemd` op
      Object.prototype zet de vlag van de keuring niet uit. Met `id`, `a` of
      `b` op Object.prototype of Array.prototype, als tellende accessor of als
      waarde, weigeren het voorvoegsel en de oude route bij vier soorten
      basis: een basis die een deelrij is, een ontlede basis, een basis gelijk
      aan de levende tekst en een basis waarin elk lid anders is. Dat zijn 48
      gevallen, steeds een naam op een prototype. Oud, nieuw en het gewone
      pad laten dezelfde rij, cache en levende tekst achter. Een accessor is
      nog niet gelezen als beslis() terugkomt, en de drie werelden lezen hem
      even vaak.

   WAT HIER NIET BEWEZEN WORDT
   Een vervangen ingebouwde methode die het bewijs zelf aanroept, zoals
   Object.prototype.toString of Array.prototype.join: de open grens in de kop
   van server/db/collectie-snelpad-bewijs.js. De 20.000 gevallen van deel 3
   vervuilen geen ingebouwd prototype en zeggen daar niets over.

   Draai los: node --test test/collectie-voorvoegsel.test.js
   ========================================================================== */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const WORTEL = path.join(__dirname, '..'), SERVER = path.join(WORTEL, 'server') + path.sep;
const kloon = x => JSON.parse(JSON.stringify(x));
const bewijs = require('../server/db/collectie-snelpad-bewijs');
const contractVan = require('../server/db/collectie-contract');
const HEEFT_RAW = typeof JSON.rawJSON === 'function';

/* ---------- een vast zaad ---------- */
function willekeur(zaad) {
  let a = zaad >>> 0;
  return () => {
    a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
const kies = (r, lijst) => lijst[Math.floor(r() * lijst.length)];
const telVerschil = (voor, na) => {
  const uit = {};
  if (na.genomen !== voor.genomen) uit.genomen = na.genomen - voor.genomen;
  for (const [reden, n] of Object.entries(na.geweigerd)) if (n !== (voor.geweigerd[reden] || 0)) uit[reden] = n - (voor.geweigerd[reden] || 0);
  return uit;
};
/* Wat voorvoegsel() zei tijdens fn, met de telling van de module zelf. */
function vv(fn, mod = bewijs) {
  const voor = mod.voorvoegselTelling(), ja = fn();
  return { ja, telling: telVerschil(voor, mod.voorvoegselTelling()) };
}

/* ====================== 1. de vlag van de keuring ====================== */

test('de vlag van de keuring: geneste Proxy, rawJSON en vreemde prototypes; het oordeel blijft gelijk', () => {
  const c = contractVan({ k: 'kaart' }, () => {});
  class Lijst extends Array {}
  const gewoon = { a: { x: [1, { id: 'b', n: null }], y: 'z' }, b: [], c: {} };
  const vreemd = [
    ['een geneste Proxy', () => ({ a: new Proxy({ x: 1 }, {}) })],
    ['een Proxy om een lijst', () => ({ a: { l: new Proxy([1, 2], {}) } })],
    ['een lijst met een eigen prototype', () => ({ a: { l: Lijst.from([1]) } })],
    ['een lijst zonder prototype', () => ({ a: Object.setPrototypeOf([1], null) })],
    ['een kaart zonder prototype', () => ({ a: [Object.assign(Object.create(null), { x: 1 })] })],
    ...(HEEFT_RAW ? [['rawJSON', () => ({ a: { n: JSON.rawJSON('1') } })]] : [])
  ];
  // zonder vlag: niets verandert, met vlag: hetzelfde oordeel
  const vlag = {};
  c.controleer('k', gewoon); c.controleer('k', gewoon, vlag);
  assert.deepEqual(vlag, {}, 'een gewone boom zet de vlag niet');
  // de collectie zelf mag een Proxy zijn: dat is de aanwijzer van de tracker
  const wortel = {};
  c.controleer('k', new Proxy({ a: { x: 1 } }, {}), wortel);
  assert.deepEqual(wortel, {}, 'de wortel telt niet');
  for (const [naam, maak] of vreemd) {
    const v = {};
    assert.doesNotThrow(() => c.controleer('k', maak()), naam);
    c.controleer('k', maak(), v);
    assert.deepEqual(v, { vreemd: true }, naam);
  }
  // fouten blijven fouten, met en zonder vlag, ook als de vlag al gezet is
  for (const kapot of [{ a: { toJSON: 1 } }, { a: [1, , 2] }, { a: () => 1 }, { a: NaN }, { a: new Date(0) }]) {
    const zonder = (() => { try { c.controleer('k', kapot); return null; } catch (e) { return e.message; } })();
    const met = (() => { try { c.controleer('k', { p: new Proxy({}, {}), ...kapot }, {}); return null; } catch (e) { return e.message; } })();
    assert.ok(zonder && zonder === met, JSON.stringify(Object.keys(kapot)) + ': ' + zonder + ' / ' + met);
  }
  // een Proxy wordt niet aangeraakt om hem te herkennen: geen extra val
  const spoor = [];
  const p = new Proxy({ x: 1 }, { getPrototypeOf(d) { spoor.push('proto'); return Reflect.getPrototypeOf(d); },
    ownKeys(d) { spoor.push('ownKeys'); return Reflect.ownKeys(d); } });
  c.controleer('k', { p }); const zonder = spoor.splice(0).join(' ');
  c.controleer('k', { p }, {}); assert.equal(spoor.join(' '), zonder, 'dezelfde vallen met en zonder vlag');
});

/* ====================== 2. de voorwaarden, stuk voor stuk ====================== */

/* De nagemaakte teksten: de vier van test/collectie-snelpad.test.js
   ('nagemaakte staten'), records zonder komma, en de variant die een eerdere
   versie zonder staartbewijs wel aannam. Bij elk de levende waarde die er het
   dichtst bij komt. */
const NAGEMAAKT = [
  ['X"a":{"x":1}}', { a: { x: 1 } }], ['X}', { a: { x: 1 } }], ['{"a":{"x":1}},"b":{"y":2}}', { a: { x: 1 } }],
  ['{"a":{"x":1}]', { a: { x: 1 } }], ['{"a":{"x":1}"b":{"y":2}}', { a: { x: 1 }, b: { y: 2 } }],
  ['{"a":{"x":1}]', { a: { x: 1 }, b: { y: 2 } }], ['{"a":{"x":1}}}', { a: { x: 1 } }], ['{"a":{"x":1}', { a: { x: 1 } }],
  ['{"a":{"x":1}', { a: { x: 1 }, b: 2 }], ['{"a":1,"b}', { a: 1, b: 2 }], ['{"a":1,"b":}', { a: 1, b: 2 }],
  ['{"a":1,}', { a: 1, b: 2 }], ['{,}', { a: 1 }], ['{"a":1 }', { a: 1, b: 2 }], ['', { a: 1 }], ['}', { a: 1 }]
];

test('nagemaakte basisteksten worden nooit genomen', () => {
  for (const [tekst, live] of NAGEMAAKT) {
    const { ja, telling } = vv(() => bewijs.voorvoegsel(tekst, JSON.stringify(live), live, {}));
    assert.equal(ja, false, JSON.stringify(tekst));
    assert.equal(telling.genomen, undefined, JSON.stringify(tekst));
  }
  // de tegenproef: dezelfde levende waarden met hun echte basis worden wel genomen
  assert.equal(bewijs.voorvoegsel('{"a":{"x":1}}', '{"a":{"x":1},"b":{"y":2}}', { a: { x: 1 }, b: { y: 2 } }, {}), true);
  assert.equal(bewijs.voorvoegsel('{}', '{"a":1,"b":2}', { a: 1, b: 2 }, {}), true);
});

test('elke voorwaarde houdt een geval tegen dat zonder haar zou slagen; bij de lusgrens m < n en bij wat gooit ligt alleen de reden vast', () => {
  const nee = (reden, ...a) => assert.deepEqual(vv(() => bewijs.voorvoegsel(...a)), { ja: false, telling: { [reden]: 1 } }, reden);
  const ja = (...a) => assert.deepEqual(vv(() => bewijs.voorvoegsel(...a)), { ja: true, telling: { genomen: 1 } });
  const ab = { a: 1, b: 2 };
  ja('{"a":1}', '{"a":1,"b":2}', ab, {});
  ja('{"a":1,"b":2}', '{"a":1,"b":2}', ab, {});                    // gelijke tekst: m = 0
  ja('{}', '{}', {}, {});
  // de vlag van de keuring
  nee('vreemd', '{"a":1}', '{"a":1,"b":2}', ab, { vreemd: true });
  // '{' en '}': een tekst die niet met '{' begint, ook als de rest past
  nee('vorm', '}', ',"b":2}', ab, {});
  nee('vorm', '{"a":1]', '{"a":1,"b":2}', ab, {});
  // de prototypes en de collectie zelf als Proxy
  nee('prototype', '{"a":1}', '{"a":1,"b":2}', new Proxy(ab, {}), {});
  Object.defineProperty(Array.prototype, 'toJSON', { configurable: true, writable: true, value() { return this; } });
  try { nee('prototype', '{"a":1}', '{"a":1,"b":2}', ab, {}); } finally { delete Array.prototype.toJSON; }
  /* id, a of b bereikbaar via Array.prototype of Object.prototype, als waarde
     of als accessor: nee, en de accessor is dan nog niet gelezen. Zonder deze
     weigering leest mergeVast hem op het lijstje en de kaart hieronder, en
     wordt het geval genomen. */
  const kaal = () => ({ n: [], l: [[{}]] });
  for (const doel of [Object.prototype, Array.prototype]) for (const naam of ['id', 'a', 'b']) {
    let gelezen = 0;
    for (const d of [{ writable: true, value: 1 }, { get() { gelezen++; return 1; } }]) {
      Object.defineProperty(doel, naam, { configurable: true, ...d });
      try { nee('prototype', '{"n":[]}', '{"n":[],"l":[[{}]]}', kaal(), {}); } finally { delete doel[naam]; }
    }
    assert.equal(gelezen, 0, 'de accessor ' + naam + ' is niet gelezen');
  }
  ja('{"n":[]}', '{"n":[],"l":[[{}]]}', kaal(), {});               // de tegenproef: zonder vervuiling genomen
  // het begin
  nee('begin', '{"a":2}', '{"a":1,"b":2}', ab, {});
  // de staart: lengte, tekst, en het aantal nieuwe leden
  nee('staart', '{"a":1,"b}', '{"a":1,"b":2}', ab, {});            // te lange staart: P eindigt midden in b
  nee('staart', '{"a":1}', '{"a":1,"b":3}', ab, {});               // de tekst van b is een andere
  const veel = Object.fromEntries(Array.from({ length: 12 }, (_, i) => ['k' + i, i]));
  const tot = n => JSON.stringify(Object.fromEntries(Object.entries(veel).slice(0, n)));
  ja(tot(4), JSON.stringify(veel), veel, {});                       // acht nieuwe: precies de grens
  nee('staart', tot(3), JSON.stringify(veel), veel, {});            // negen nieuwe: een te veel
  assert.equal(bewijs.MAX_NIEUW, 8);
  /* De lusgrens m < n. Dit geval slaagt ook zonder haar niet: de staart loopt
     dan voorbij het eerste lid en de vangst zegt 'fout'. Alleen de reden ligt
     hier vast. */
  nee('staart', '{}', '{' + 'x'.repeat(30), ab, {});
  // P === '{' precies als alle leden nieuw zijn
  nee('leden', '{}', '{,"b":2}', ab, {});                          // P is '{' terwijl a niet nieuw is
  nee('leden', '{"x":0}', '{"x":0"a":1,"b":2}', ab, {});            // alle leden nieuw terwijl P meer is
  // mergeVast op elk lid, oud of nieuw
  const dubbel = { a: [{ id: 'x' }, { id: 'x' }], b: 2 };
  nee('niet-vast', '{"a":[{"id":"x"},{"id":"x"}]}', JSON.stringify(dubbel), dubbel, {});
  nee('niet-vast', '{"b":2}', '{"b":2,"a":[{"id":"x"},{"id":"x"}]}', { b: 2, a: dubbel.a }, {});
  // gooit iets, dan nee
  const gek = { a: [{ id: { toString: 1, valueOf: 2 } }, { id: 'z' }] };
  nee('fout', '{}', JSON.stringify(gek), gek, {});
  nee('fout', '{}', undefined, {}, {});
});

/* ====================== 3. de drieling ====================== */

const OMGEVING = ['RTG_STORE', 'RTG_DATA_DIR', 'DATABASE_URL', 'PG_URL', 'RTG_ENC_KEY', 'RTG_SQLITE_VOLLEDIG_MS',
  'RTG_SQLITE_GROOT_BYTES', 'RTG_SQLITE_GROOT_MS', 'RTG_ROL'];
/* Een echte opslag met een eigen modulegraaf. De rol 'oud' krijgt het snelpad
   zonder voorvoegsel: dezelfde module, met een voorvoegsel dat altijd nee zegt
   en niets telt. */
function laadWereld(map, rol) {
  const oud = Object.fromEntries(OMGEVING.map(n => [n, process.env[n]]));
  Object.assign(process.env, { RTG_STORE: 'sqlite', RTG_DATA_DIR: map, DATABASE_URL: '', PG_URL: '', RTG_ENC_KEY: '',
    RTG_SQLITE_VOLLEDIG_MS: '0', RTG_SQLITE_GROOT_BYTES: '', RTG_SQLITE_GROOT_MS: '', RTG_ROL: '' });
  try {
    for (const id of Object.keys(require.cache)) if (id.startsWith(SERVER)) delete require.cache[id];
    const bewijsPad = require.resolve('../server/db/collectie-snelpad-bewijs');
    const eigenBewijs = require(bewijsPad);
    if (rol === 'oud') require.cache[bewijsPad].exports = { ...eigenBewijs, voorvoegsel: () => false };
    const poortPad = require.resolve('../server/db/collectie-sqlite'), echtePoort = require(poortPad);
    let deps = null;
    require.cache[poortPad].exports = d => { deps = d; return echtePoort(d); };
    const db = require('../server/db');
    db.load();
    require.cache[poortPad].exports = echtePoort;
    const snelpad = require('../server/db/collectie-snelpad'), kv = deps.verbinding();
    const w = { rol, db, deps, snelpad, bewijs: eigenBewijs, tracker: require('../server/db/mutatietracker'), na: [],
      st: { bump: kv.prepare("UPDATE meta SET v=v+1 WHERE k='ver'"), huidig: kv.prepare("SELECT v FROM meta WHERE k='ver'"),
        rij: kv.prepare('SELECT val, ver, deleted FROM kv WHERE key=?'),
        zet: kv.prepare('INSERT INTO kv(key,val,ver,deleted) VALUES(?,?,?,0) ON CONFLICT(key) DO UPDATE SET ' +
          'val=excluded.val, ver=excluded.ver, deleted=0') } };
    // jsonNa van elke stand die het snelpad neemt
    const schrijf = snelpad.schrijf;
    snelpad.schrijf = (stand, x) => { w.na.push(stand.jsonNa); return schrijf(stand, x); };
    return w;
  } finally {
    for (const n of OMGEVING) { if (oud[n] === undefined) delete process.env[n]; else process.env[n] = oud[n]; }
  }
}
function drieling(t) {
  const wortel = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-voorvoegsel-')), bron = path.join(wortel, 'bron');
  fs.mkdirSync(bron);
  const kv = new DatabaseSync(path.join(bron, 'store.db'));
  kv.exec('PRAGMA journal_mode=WAL; CREATE TABLE kv (key TEXT PRIMARY KEY, val TEXT, ver INTEGER NOT NULL DEFAULT 0, ' +
    'deleted INTEGER NOT NULL DEFAULT 0); CREATE INDEX idx_kv_ver ON kv(ver); ' +
    "CREATE TABLE meta (k TEXT PRIMARY KEY, v INTEGER); INSERT INTO meta VALUES('ver',1); " +
    "INSERT INTO kv(key,val,ver,deleted) VALUES('anker','{\"n\":1}',1,0)");
  kv.close();
  const w = {};
  for (const rol of ['oud', 'nieuw', 'gewoon']) {
    fs.cpSync(bron, path.join(wortel, rol), { recursive: true });
    w[rol] = laadWereld(path.join(wortel, rol), rol);
  }
  t.after(() => {
    for (const x of Object.values(w)) { try { x.deps.verbinding().close(); } catch (e) { /* al dicht */ } }
    fs.rmSync(wortel, { recursive: true, force: true });
  });
  return w;
}
/* Rij, cache en levende waarde zoals na een poll van een rij die dit proces
   als laatste las: de tekst mag van elders komen en hoeft niet canoniek te zijn. */
function zet(w, k, jsonVoor, live) {
  const kv = w.deps.verbinding();
  kv.exec('BEGIN IMMEDIATE');
  w.st.bump.run();
  const v = w.st.huidig.get().v;
  w.st.zet.run(k, w.deps.naarStore(jsonVoor), v);
  kv.exec('COMMIT');
  w.deps.laatsteJson.set(k, jsonVoor); w.deps.toegepast.set(k, v);
  w.db.db.data[k] = live;
}
function alsTekst(f) {
  try { const j = f(); return j === undefined ? '<undefined>' : j; } catch (e) { return '<gooit ' + e.name + '>'; }
}
function ververs(w, k) {
  const oudWarn = console.warn, waarschuwingen = [], voor = w.snelpad.meting(), rijVoor = w.st.rij.get(k);
  w.na.length = 0;
  console.warn = (...a) => waarschuwingen.push(a.join(' '));
  let uit;
  try {
    w.db.bewerkCollectie({ [k]: 'kaart' }, w.rol === 'gewoon' ? () => {} : w.db.bewerkCollectie.alleenVerversen);
    uit = 'ok';
  } catch (e) { uit = { naam: e.name, code: e.code, bericht: e.message }; } finally { console.warn = oudWarn; }
  const r = w.st.rij.get(k);
  return { uit, waarschuwingen, jsonNa: w.na[0], telling: telVerschil(voor, w.snelpad.meting()),
    rij: r && { ver: r.ver, deleted: r.deleted, tekst: r.val == null ? null : w.deps.uitStore(r.val) },
    geschreven: !!r && !!rijVoor && r.ver !== rijVoor.ver, meta: w.st.huidig.get().v,
    laatsteJson: w.deps.laatsteJson.get(k), toegepast: w.deps.toegepast.get(k),
    eigen: Object.hasOwn(w.db.db.data, k), live: alsTekst(() => w.tracker.serialiseerVoorOpslag(w.db.db.data[k])) };
}

/* ---------- de generator ---------- */
const TEKSTEN = ['', 'a', '1', '01', '\u00e9', 'x"y', ',"k":{"x":1}', '}', '{', '\u2028', 'toJSON', '\ud800', '"b":2}'];
const VELDEN = ['a', 'b', 'id', 'n', 'status', '1', '2', '10', 'valueOf', 'k"q', ''];
const scalar = r => kies(r, [null, true, false, 0, 1, -1, 2, 7, 1.5, -0.25, 1e21, 123456789012, ...TEKSTEN]);
function waarde(r, d = 0) {
  const x = r();
  if (d > 3 || x < 0.35) return scalar(r);
  if (x < 0.65) {
    const o = {}, n = Math.floor(r() * 4);
    for (let i = 0; i < n; i++) o[kies(r, VELDEN)] = waarde(r, d + 1);
    return o;
  }
  const n = Math.floor(r() * 4);
  switch (Math.floor(r() * 8)) {
    case 0: return [];
    case 1: return Array.from({ length: n }, () => scalar(r));
    case 2: return Array.from({ length: n + 1 }, (_, i) => ({ id: 'i' + i, v: waarde(r, d + 2) }));
    case 3: return [{ id: 'dub', v: waarde(r, d + 2) }, { id: 'x' }, { id: 'dub', v: 1 }];   // dubbele id
    case 4: return [{ id: 1 }, { id: '1', v: waarde(r, d + 2) }];                         // 1 tegen "1"
    case 5: return [{ a: 1, b: 2 }, { a: 2, b: 1, v: waarde(r, d + 2) }];                 // gespiegeld a/b
    case 6: return [{ id: { toString: 1, valueOf: 2 } }, { id: 'z' }];                    // merge3 gooit
    default: return [{ id: 'p' }, 3];
  }
}
const SLEUTELS = ['BW-1', 'BW-2', 'BW-3', 'BW-4', 'BW-5', '7', '3', '10', 'x', 'valueOf', 'k"q', '\u00e9', ''];
const record = (r, n) => r() < 0.5 ? waarde(r, 1) : { id: 'BW-' + n, centen: 1000 + n, status: kies(r, ['AANGEMAAKT', 'BEVESTIGD']),
  gebeurtenissen: Array.from({ length: 1 + Math.floor(r() * 3) }, (_, i) => ({ nr: i + 1, soort: 'STATUS', zegel: 'z' + n + '-' + i })) };

/* De basistekst: meestal canoniek, anders zoals een ander proces of een
   kapotte schrijver hem kan achterlaten. */
function basisTekst(r, B) {
  const tekst = JSON.stringify(B), x = r(), leden = Object.entries(B).map(([k, v]) => JSON.stringify(k) + ':' + JSON.stringify(v));
  if (x < 0.50) return { soort: 'canoniek', tekst };
  if (x < 0.54) return { soort: '1.0', tekst: tekst.replace(/:(\d+)([,}\]])/, ':$1.0$2') };
  if (x < 0.57) return { soort: '1e0', tekst: tekst.replace(/:(\d)([,}\]])/, ':$1e0$2') };
  if (x < 0.60) return { soort: '-0', tekst: tekst.replace(/:0([,}\]])/, ':-0$1') };
  if (x < 0.63) return { soort: '1e999', tekst: tekst.replace(/:(\d+)([,}\]])/, ':1e999$2') };
  if (x < 0.66) return { soort: 'dubbele sleutel', tekst: tekst.replace(/^\{"([^"]*)":/, '{"$1":1,"$1":') };
  if (x < 0.68) return { soort: 'witruimte', tekst: JSON.stringify(B, null, 1) };
  if (x < 0.72) return { soort: 'omgekeerd', tekst: '{' + leden.reverse().join(',') + '}' };
  if (x < 0.74) return { soort: 'cijfersleutel achteraan', tekst: '{' + leden.join(',') + (leden.length ? ',' : '') + '"5":{"c":1}}' };
  if (x < 0.86) {
    const plek = 1 + Math.floor(r() * Math.max(1, tekst.length - 2));
    return { soort: 'nagemaakt', tekst: kies(r, [
      () => tekst.slice(0, plek) + '}', () => tekst.slice(0, -1) + ']', () => tekst.replace('},"', '}"'),
      () => 'X' + tekst.slice(1), () => tekst + '}', () => tekst.slice(0, -1), () => tekst.slice(0, -1) + ',}',
      () => tekst.slice(0, -1) + (tekst === '{}' ? '' : ',') + '"b}'])() };
  }
  return { soort: 'canoniek', tekst };
}

/* De levende waarde, vers uit een zaad: twee aanroepen geven dezelfde boom met
   eigen objecten, en exotische waarden met een eigen staat. */
function vreemdeWaarde(r) {
  const v = kloon(waarde(r, 1));
  class Lijst extends Array {}
  class Gek extends Array { toJSON() { return { constructor: 'uit toJSON' }; } }
  let n = 0;
  const soort = kies(r, ['proxy', 'telt', 'lijst', 'gek', 'zonder', ...(HEEFT_RAW ? ['raw', 'raw'] : [])]);
  switch (soort) {
    case 'proxy': return new Proxy(v && typeof v === 'object' ? v : { v }, {});
    /* De eerste lezing (de serialisatie) ziet een dubbele id, elke latere een unieke. */
    case 'telt': return new Proxy({ l: [] }, { get(d, s, ontv) {
      if (s !== 'l') return Reflect.get(d, s, ontv);
      return n++ ? [{ id: 'a' }, { id: 'b' }] : [{ id: 'a' }, { id: 'a' }];
    } });
    case 'lijst': return Lijst.from(Array.isArray(v) ? v : [v]);
    case 'gek': return Gek.from([1]);
    case 'zonder': return Object.assign(Object.create(null), v && typeof v === 'object' && !Array.isArray(v) ? v : { v });
    default: return JSON.rawJSON(kies(r, ['1', '"x"', 'null', '-0', '1e2', '1.0', 'true']));
  }
}
function bouwLive(zaad, bron) {
  const r = willekeur(zaad);
  let L = JSON.parse(bron);
  if (r() < 0.5) L = kloon(L);                                     // niet-eindig wordt null
  const ks = Object.keys(L), nieuw = () => 'N' + Math.floor(r() * 1e6).toString(36);
  const erbij = n => { for (let i = 0; i < n; i++) L[nieuw()] = record(r, i); };
  const x = r();
  if (x < 0.12) { /* gelijk */ } else if (x < 0.45) erbij(1 + Math.floor(r() * 10));
  else if (x < 0.52) L[String(Math.floor(r() * 20))] = record(r, 1);  // een cijfersleutel schuift naar voren
  else if (x < 0.60 && ks.length) { L[kies(r, ks)] = waarde(r, 1); if (r() < 0.5) erbij(1); }
  else if (x < 0.66 && ks.length) { delete L[kies(r, ks)]; if (r() < 0.6) erbij(1 + Math.floor(r() * 2)); }
  else if (x < 0.72 && ks.length) { const k = kies(r, ks), v = L[k]; delete L[k]; L[k] = v; if (r() < 0.3) erbij(1); }
  else if (x < 0.84) L[nieuw()] = { id: 'BW-v', inhoud: vreemdeWaarde(r) };
  else if (x < 0.92 && ks.length) { const k = kies(r, ks); L[k] = { id: 'BW-o', inhoud: vreemdeWaarde(r) }; }
  else if (x < 0.96) L[nieuw()] = kies(r, [{ n: -0 }, [{ id: 'd' }, { id: 'd' }], [{ id: 2 }, { id: '2' }], [{ a: 1, b: 2 }, { a: 2, b: 1 }]]);
  else erbij(1);
  return L;
}
function maakGeval(r, i) {
  const B = {}, nb = Math.floor(r() * 5);
  for (let j = 0; j < nb; j++) {
    const k = r() < 0.03 ? kies(r, ['constructor', 'toJSON']) : kies(r, SLEUTELS);
    B[k] = record(r, i * 10 + j);
  }
  /* Een afgekapte tekst die precies op een lidgrens eindigt, is geen namaak
     maar een geldige kortere basis: die heet 'ingekort'. */
  const b = basisTekst(r, B), tekst = b.tekst;
  let bron = tekst, soort = tekst === JSON.stringify(B) ? 'canoniek' : b.soort;
  try { if (JSON.stringify(JSON.parse(tekst)) === tekst && soort === 'nagemaakt') soort = 'ingekort'; }
  catch (e) { bron = JSON.stringify(B); }
  const zaad = Math.floor(r() * 4294967296);
  return { soort, jsonVoor: tekst, bouw: () => bouwLive(zaad, bron) };
}

const GEVALLEN = 20000, K = 'proef';
test('de drieling: oud en nieuw laten na elk geval dezelfde staat achter, en genomen is ook het gewone pad gelijk (' + GEVALLEN + ' gevallen)', t => {
  const w = drieling(t), r = willekeur(20261218);
  const telling = { genomen: 0, oudGenomen: 0, gewoonVergeleken: 0, soort: {}, geweigerd: {} };
  for (let i = 0; i < GEVALLEN; i++) {
    const geval = maakGeval(r, i);
    for (const rol of ['oud', 'nieuw', 'gewoon']) zet(w[rol], K, geval.jsonVoor, geval.bouw());
    const vvVoor = w.nieuw.bewijs.voorvoegselTelling();
    const uit = { oud: ververs(w.oud, K), nieuw: ververs(w.nieuw, K) };
    const zei = telVerschil(vvVoor, w.nieuw.bewijs.voorvoegselTelling());
    const spoor = '\ngeval ' + i + ' (' + geval.soort + '): ' + JSON.stringify(geval.jsonVoor).slice(0, 300) + '\nvoorvoegsel: ' + JSON.stringify(zei);
    if (JSON.stringify(uit.nieuw) !== JSON.stringify(uit.oud)) assert.deepEqual(uit.nieuw, uit.oud, 'oud en nieuw wijken af' + spoor);
    assert.deepEqual(w.oud.bewijs.voorvoegselTelling(), { genomen: 0, geweigerd: {} }, 'de oude route vraagt het voorvoegsel nooit');
    for (const [reden, n] of Object.entries(zei)) telling.geweigerd[reden] = (telling.geweigerd[reden] || 0) + n;
    if (uit.oud.telling.genomen) telling.oudGenomen++;
    if (!zei.genomen) { ververs(w.gewoon, K); continue; }
    telling.genomen++; telling.soort[geval.soort] = (telling.soort[geval.soort] || 0) + 1;
    assert.notEqual(geval.soort, 'nagemaakt', 'een nagemaakte basis is genomen' + spoor);
    assert.equal(uit.nieuw.jsonNa, JSON.stringify(JSON.parse(uit.nieuw.live)), 'jsonNa is de levende tekst' + spoor);
    /* Het bewijs zelf: de basis is '{', de eerste leden van live en '}'. */
    const n = Object.keys(JSON.parse(geval.jsonVoor)).length, leden = Object.entries(JSON.parse(uit.nieuw.jsonNa));
    assert.equal(geval.jsonVoor, JSON.stringify(Object.fromEntries(leden.slice(0, n))), 'de basis is een voorvoegsel van live' + spoor);
    assert.ok(leden.length - n <= 8, 'hooguit acht nieuwe' + spoor);
    /* Genomen: het gewone pad, dat de basis ontleedt, keurt en samenvoegt,
       komt op dezelfde rij, cache en levende tekst uit. */
    const g = ververs(w.gewoon, K);
    telling.gewoonVergeleken++;
    const vergelijk = x => ({ uit: x.uit, waarschuwingen: x.waarschuwingen, tekst: x.rij.tekst, geschreven: x.geschreven,
      laatsteJson: x.laatsteJson, live: x.live, eigen: x.eigen });
    assert.deepEqual(vergelijk(g), vergelijk(uit.nieuw), 'het gewone pad wijkt af' + spoor);
  }
  t.diagnostic('voorvoegsel: ' + JSON.stringify(telling));
  delete telling.geweigerd.genomen;
  assert.ok(telling.genomen >= 3000, 'genomen: ' + telling.genomen);
  assert.ok(telling.oudGenomen > telling.genomen, 'de oude route nam meer, het voorvoegsel is een deel daarvan');
  for (const reden of ['vreemd', 'vorm', 'begin', 'staart', 'niet-vast', 'fout'])
    assert.ok(telling.geweigerd[reden] >= 20, reden + ': ' + JSON.stringify(telling.geweigerd));
  for (const soort of ['canoniek', 'cijfersleutel achteraan']) assert.ok(telling.soort[soort] >= 10, soort + ': ' + JSON.stringify(telling.soort));
});

/* ====================== de randen bij naam, in de drieling ====================== */

function eenGeval(w, jsonVoor, maak, opties = {}) {
  for (const rol of ['oud', 'nieuw', 'gewoon']) zet(w[rol], K, jsonVoor, maak(rol));
  const vvVoor = w.nieuw.bewijs.voorvoegselTelling(), uit = {}, rond = opties.rond || ((rol, fn) => fn());
  if (opties.voor) opties.voor();
  try { for (const rol of ['oud', 'nieuw', 'gewoon']) uit[rol] = rond(rol, () => ververs(w[rol], K)); } finally { if (opties.na) opties.na(); }
  return { ...uit, zei: telVerschil(vvVoor, w.nieuw.bewijs.voorvoegselTelling()) };
}
const gelijk = (uit, naam) => assert.deepEqual(uit.nieuw, uit.oud, naam + ': oud en nieuw');

test('randen: acht nieuwe genomen, negen niet; een vervuild prototype; een lijst met een eigen toJSON; een liegende collectie', t => {
  const w = drieling(t);
  const reeks = n => Object.fromEntries(Array.from({ length: n }, (_, i) => ['R' + i, { id: 'BW-' + i, n: i }]));
  // acht nieuwe: genomen, negen: geweigerd op de staart, en beide keren is de uitkomst die van de oude route
  for (const [nieuw, verwacht] of [[8, { genomen: 1 }], [9, { staart: 1 }]]) {
    const uit = eenGeval(w, JSON.stringify(reeks(3)), () => reeks(3 + nieuw));
    assert.deepEqual(uit.zei, verwacht, nieuw + ' nieuwe');
    gelijk(uit, nieuw + ' nieuwe');
    assert.deepEqual(uit.oud.telling, { genomen: 1 }, 'de oude route nam het snelpad');
    assert.equal(uit.nieuw.rij.tekst, JSON.stringify(reeks(3 + nieuw)));
  }
  /* Array.prototype.toJSON die een element toevoegt: de tekst is dan geen
     vaste functie van de waarde, en het gewone pad schrijft telkens meer. */
  const lijst = () => ({ a: { l: [1, 2] }, b: { id: 'b' } });
  let tekst;
  const vervuil = () => Object.defineProperty(Array.prototype, 'toJSON', { configurable: true, writable: true, value() { return [...this, 'x']; } });
  vervuil(); try { tekst = JSON.stringify({ a: { l: [1, 2] } }); } finally { delete Array.prototype.toJSON; }
  let uit = eenGeval(w, tekst, lijst, { voor: vervuil, na: () => { delete Array.prototype.toJSON; } });
  assert.deepEqual(uit.zei, { prototype: 1 }); gelijk(uit, 'Array.prototype.toJSON');
  assert.notEqual(uit.nieuw.rij.tekst, '{"a":{"l":[1,2,"x"]},"b":{"id":"b"}}', 'het gewone pad liet de tekst niet staan');
  /* Een id op Object.prototype: een kaart zonder prototype ziet hem niet, de
     ontlede kopie wel. Zonder de vlag voor een kaart zonder prototype nam het
     voorvoegsel deze lijst als vast aan, en klapte het gewone pad haar in. */
  const zonder = () => ({ a: { l: [Object.assign(Object.create(null), { n: 1 }), Object.assign(Object.create(null), { n: 2 })] }, b: 1 });
  uit = eenGeval(w, '{"a":{"l":[{"n":1},{"n":2}]}}', zonder, {
    voor: () => Object.defineProperty(Object.prototype, 'id', { configurable: true, writable: true, value: 'p' }),
    na: () => { delete Object.prototype.id; } });
  assert.deepEqual(uit.zei, { vreemd: 1 }); gelijk(uit, 'Object.prototype.id');
  assert.equal(uit.oud.rij.tekst, '{"a":{"l":[{"n":2}]},"b":1}', 'het gewone pad klapte de lijst in');
  // een lijst met een toJSON die een verboden sleutel teruggeeft, en een tellende Proxy
  class Gek extends Array { toJSON() { return { constructor: 1 }; } }
  uit = eenGeval(w, '{"a":1}', () => ({ a: 1, b: Gek.from([1]) }));
  assert.deepEqual(uit.zei, { vreemd: 1 }); gelijk(uit, 'een eigen toJSON');
  assert.equal(uit.oud.uit.code, 'COLLECTIE_TYPE');
  /* Een Proxy in een bestaand record die bij de eerste lezing een dubbele id
     geeft en daarna niet: de tekst is die van de basis, maar alleen het
     gewone pad, dat de tekst leest, ziet dat merge3 haar inklapt. */
  uit = eenGeval(w, '{"a":1,"b":{"l":[{"id":1},{"id":1}]}}', () => {
    let n = 0;
    return { a: 1, b: new Proxy({ l: [] }, { get: (d, s, o) => s === 'l' ? (n++ ? [{ id: 1 }, { id: 2 }] : [{ id: 1 }, { id: 1 }]) : Reflect.get(d, s, o) }), c: 2 };
  });
  assert.deepEqual(uit.zei, { vreemd: 1 }); gelijk(uit, 'een tellende Proxy');
  assert.equal(uit.oud.rij.tekst, '{"a":1,"b":{"l":[{"id":1}]},"c":2}', 'het gewone pad klapte de dubbele id in');
  /* De collectie zelf als Proxy die bij een descriptor iets anders zegt dan bij
     een lezing: de keuring ziet unieke ids, de tekst een dubbele. */
  uit = eenGeval(w, '{"a":[{"id":1},{"id":1}]}', () => new Proxy({ a: [{ id: 1 }, { id: 2 }], b: 1 },
    { get: (d, s, o) => s === 'a' ? [{ id: 1 }, { id: 1 }] : Reflect.get(d, s, o) }));
  assert.deepEqual(uit.zei, { prototype: 1 }); gelijk(uit, 'een liegende collectie');
  assert.equal(uit.oud.rij.tekst, '{"a":[{"id":1}],"b":1}', 'het gewone pad klapte de dubbele id in');
  // en daarna loopt het voorvoegsel gewoon weer
  uit = eenGeval(w, '{"a":1}', () => ({ a: 1, b: 2 }));
  assert.deepEqual(uit.zei, { genomen: 1 }); gelijk(uit, 'gewoon');
});

test('randen onder een vervuild prototype: een accessor vreemd op Object.prototype zet de vlag niet uit; met id, a of b op Object.prototype of Array.prototype weigert beslis() voor het een accessor leest, en de staat is die van het gewone pad', t => {
  const w = drieling(t);
  /* Een accessor `vreemd` op Object.prototype slikte de toewijzing van de
     keuring in zolang de vlag een lege kaart was: het voorvoegsel nam de
     tellende Proxy uit de vorige toets dan aan. De vlag is een eigen
     eigenschap. */
  let uit = eenGeval(w, '{"a":1,"b":{"l":[{"id":1},{"id":1}]}}', () => {
    let n = 0;
    return { a: 1, b: new Proxy({ l: [] }, { get: (d, s, o) => s === 'l' ? (n++ ? [{ id: 1 }, { id: 2 }] : [{ id: 1 }, { id: 1 }]) : Reflect.get(d, s, o) }), c: 2 };
  }, { voor: () => Object.defineProperty(Object.prototype, 'vreemd', { configurable: true, set() {}, get() { return undefined; } }),
    na: () => { delete Object.prototype.vreemd; } });
  assert.deepEqual(uit.zei, { vreemd: 1 }); gelijk(uit, 'een accessor Object.prototype.vreemd');
  assert.equal(uit.oud.rij.tekst, '{"a":1,"b":{"l":[{"id":1}]},"c":2}', 'het gewone pad klapte de dubbele id in');
  /* `id`, `a` of `b` op Object.prototype of Array.prototype, als accessor of
     als waarde, per wereld opnieuw gezet. De accessor geeft de eerste twee
     lezingen een unieke waarde en daarna steeds dezelfde. De items hebben
     het veld niet zelf: onder Object.prototype zijn het kaarten (bij `a` of
     `b` met de andere helft als eigen veld), onder Array.prototype lijsten,
     en die dragen onder de keuring geen eigen `a` of `b`. Elke vorm met vier
     soorten basis: een deelrij van de levende leden; een basis waarin lid `c`
     anders is en die de oude route dus ontleedt; een basis gelijk aan de
     levende tekst; en een basis waarin elk lid anders is. Dat zijn 48
     gevallen. Het voorvoegsel en de oude route weigeren, en als beslis()
     terugkomt is de accessor nog niet gelezen. Daarna loopt in alle drie de
     werelden het gewone pad, dat de accessor even vaak leest. Alleen `b` op
     Array.prototype leest niemand: itemSleutel vraagt `b` pas na `a`, en `a`
     heeft een lijst hier niet. */
  const staat = x => ({ uit: x.uit, tekst: x.rij.tekst, geschreven: x.geschreven, laatsteJson: x.laatsteJson, live: x.live });
  let gevallen = 0;
  for (const doel of [Object.prototype, Array.prototype]) for (const naam of ['id', 'a', 'b']) {
    const item = (veld, i) => doel === Array.prototype ? [i] : naam === 'id' ? { [veld]: i } : { [naam === 'a' ? 'b' : 'a']: 1, [veld]: i };
    const oud = () => ({ l: [item('n', 1), item('n', 2)] }), nieuw = () => [item('m', 1), item('m', 2)];
    for (const [soort, basis, maak] of [
      ['een deelrij', JSON.stringify({ a: oud() }), () => ({ a: oud(), b: nieuw() })],
      ['een ontlede basis', JSON.stringify({ a: oud(), c: 5 }), () => ({ a: oud(), c: 6, b: nieuw() })],
      ['de levende tekst zelf', JSON.stringify({ a: oud() }), () => ({ a: oud() })],
      ['een basis waarin elk lid anders is', JSON.stringify({ a: oud(), c: 5 }), () => ({ a: { ...oud(), x: 1 }, c: 6 })]]) for (const vorm of ['accessor', 'waarde']) {
      const geval = (doel === Array.prototype ? 'Array' : 'Object') + '.prototype.' + naam + ' als ' + vorm + ', ' + soort;
      // de vraag van de oude route zelf: is deze basis een deelrij van de levende leden?
      const leden = Object.entries(maak()).map(([s, v]) => [s, JSON.stringify(v)]);
      assert.equal(bewijs.deelrij(basis, leden.map(([s]) => s), new Map(leden)) !== null, soort === 'een deelrij' || soort === 'de levende tekst zelf', geval);
      const gelezen = {}, naBeslis = {};
      uit = eenGeval(w, basis, maak, {
        rond(rol, fn) {
          let n = 0;
          const snelpad = w[rol].snelpad, beslis = snelpad.beslis;
          snelpad.beslis = a => { const stand = beslis(a); naBeslis[rol] = n; return stand; };
          Object.defineProperty(doel, naam, vorm === 'accessor' ? { configurable: true, get() { n++; return n <= 2 ? 'u' + n : 'zelfde'; } }
            : { configurable: true, writable: true, value: 'p' });
          try { return fn(); } finally { delete doel[naam]; snelpad.beslis = beslis; gelezen[rol] = n; }
        } });
      gevallen++;
      assert.deepEqual(uit.zei, { prototype: 1 }, geval + ': het voorvoegsel weigerde'); gelijk(uit, geval);
      assert.deepEqual(uit.oud.telling, { prototype: 1 }, geval + ': de oude route weigerde');
      assert.deepEqual(staat(uit.gewoon), staat(uit.nieuw), geval + ': het gewone pad laat dezelfde rij, cache en levende tekst achter');
      if (vorm !== 'accessor') continue;
      assert.deepEqual(naBeslis, { oud: 0, nieuw: 0, gewoon: 0 }, geval + ': beslis() las de accessor niet');
      assert.equal(gelezen.gewoon > 0, !(doel === Array.prototype && naam === 'b'), geval + ': het gewone pad las de accessor ' + gelezen.gewoon + ' keer');
      assert.deepEqual(gelezen, { oud: gelezen.gewoon, nieuw: gelezen.gewoon, gewoon: gelezen.gewoon }, geval + ': evenveel lezingen als zonder snelpad');
      // het geval waar deze toets mee begon: hier ligt ook de tekst vast
      if (doel === Object.prototype && naam === 'id' && soort === 'een deelrij')
        assert.equal(uit.gewoon.rij.tekst, '{"a":{"l":[{"n":2}]},"b":[{"m":1},{"m":2}]}', 'het gewone pad klapte de lijst in');
    }
  }
  assert.equal(gevallen, 48);
});

/* ====================== 4. de echte betaalketen ====================== */

test('de echte betaalketen: begin() na een nieuwe betaling neemt het voorvoegsel', async t => {
  const crypto = require('node:crypto'), w = drieling(t).nieuw;
  zet(w, 'betaalWaarheid', '{}', {});
  zet(w, 'betaalWaarheidMeldingen', '{}', {});
  const keten = require('../server/opzet/betaalketen')({ db: w.db.db, save: w.db.save, bewerkCollectie: w.db.bewerkCollectie, crypto,
    betaal: { async maakBetaling() { return { id: 'pi_voorvoegsel', aanbieder: 'stripe', status: 'processing' }; } },
    nu: () => '2026-12-18T10:00:00.000Z', env: {} }).betaalWaarheid;
  for (let i = 0; i < 3; i++) {
    const voor = w.bewijs.voorvoegselTelling().genomen;
    const r = keten.maak({ actor: 'acc:1', idem: 'voorvoegsel-' + i, soort: 'factuur', bronRef: 'INV-' + i, centen: 1200 + i });
    await keten.begin(r.id, { aanbieder: 'stripe' });
    assert.equal(keten.van(r.id).providerId, 'pi_voorvoegsel');
    assert.equal(w.bewijs.voorvoegselTelling().genomen, voor + 1, 'begin() ' + i + ' nam het voorvoegsel');
  }
});
