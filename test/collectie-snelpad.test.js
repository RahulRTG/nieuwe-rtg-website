/* ============================================================================
   HET EXACTE SNELPAD VAN DE COLLECTIEPOORT (server/db/collectie-snelpad.js)

   De betaalketen ververst betaalWaarheid met een bewerker die niets doet. Voor
   precies die aanroep heeft de SQLite-poort een snelpad. Exact betekent hier:
   voor elke bereikbare invoer laat het snelpad DEZELFDE waarneembare staat
   achter als het gewone pad, of het wordt niet genomen.

   WAT HIER BEWEZEN WORDT
   1. De wandelaar mergeVast zegt precies wanneer merge3(r, r, r) de tekst van r
      behoudt, en deelrij ontleedt een basistekst alleen als dat de enige
      ontleding is. Allebei met een fuzzer tegen de echte merge3 en JSON.parse.
   2. DE TWEELING. Twee echte SQLite-opslagen uit dezelfde bytes krijgen
      dezelfde reeks handelingen. De ene ververst langs het gewone pad (een
      eigen lege bewerker), de andere langs het snelpad (de ene lege bewerker
      van de opslagingang). Na ELKE stap moeten rijen, versies, cache, tracker,
      voorcheck, antwoord of fout en de waarschuwingen letterlijk gelijk zijn;
      de volgende save() en saveDuurzaam() zijn zelf stappen in de reeks.
   3. Het pad wordt werkelijk GENOMEN op de betaalvorm en werkelijk GEWEIGERD
      in elk uitwijkgeval. De telling van het snelpad maakt dat zichtbaar, zodat
      een groene tweeling geen pad kan verbergen dat nooit loopt.
   4. Wat de tegenlezing vond (deel 4 onderaan): een basisrij met een
      niet-eindig getal en een record voorbij de dieptegrens blijven het gewone
      pad lopen; een COMMIT die faalt, de identiteit van de levende collectie
      en een kill -9 op de COMMIT van het snelpad laten dezelfde staat achter
      als het gewone pad; en de ene grens van de belofte (een serialisatie die
      zelf iets doet) staat er met haar getallen, genomen en doorgevallen,
      met de benoemde uitzondering waar de basis zelf de keuring niet haalt,
      met een waarde die alleen de eerste keer gooit, en met een levende
      collectie zonder tekstserialisatie, die in beide paden gooit.

   De reeksen komen uit een generator met een vast zaad: geen Math.random.

   Draai los: node --test test/collectie-snelpad.test.js
   ========================================================================== */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const WORTEL = path.join(__dirname, '..'), SERVER = path.join(WORTEL, 'server') + path.sep;
const SLEUTEL = 'ab'.repeat(32);
const kloon = x => JSON.parse(JSON.stringify(x));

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

/* ---------- de generator van JSON-waarden ---------- */
const TEKSTEN = ['', 'a', 'b', '1', '01', '\u00e9', 'x"y', 'pad\\naam', 'regel\nnieuw', ',"k":{"x":1}', '}', '{',
  '\u2028', 'toJSON', '\ud83d\ude00', '\ud800'];
const VELDEN = ['a', 'b', 'id', 'n', 'naam', 'status', 'lijst', '1', '2', '10', 'valueOf', 'hasOwnProperty',
  'toString', 'k"q', '\u00e9', ''];
const scalar = r => kies(r, [null, true, false, 0, 1, -1, 2, 7, 1.5, -0.25, 1e21, 123456789012, ...TEKSTEN]);
function waarde(r, diepte = 0) {
  const x = r();
  if (diepte > 3 || x < 0.35) return scalar(r);
  if (x < 0.65) {
    const o = {}, n = Math.floor(r() * 4);
    for (let i = 0; i < n; i++) o[kies(r, VELDEN)] = waarde(r, diepte + 1);
    return o;
  }
  return lijst(r, diepte + 1);
}
function lijst(r, diepte) {
  const item = () => waarde(r, diepte + 1), n = Math.floor(r() * 4);
  switch (Math.floor(r() * 11)) {
    case 0: return [];
    case 1: return Array.from({ length: n }, () => scalar(r));                             // niet keybaar
    case 2: return Array.from({ length: n + 1 }, (_, i) => ({ id: 'i' + i, v: item() }));  // unieke ids
    case 3: return [{ id: 'dub', v: item() }, { id: 'x', v: item() }, { id: 'dub', v: item() }]; // dubbele id
    case 4: return [{ id: 1, v: item() }, { id: '1', v: item() }];                         // 1 tegen "1"
    case 5: return [{ a: 1, b: 2, v: item() }, { a: 3, b: 4 }];                            // a/b uniek
    case 6: return [{ a: 1, b: 2 }, { a: 2, b: 1, v: item() }];                            // gespiegeld: dezelfde sleutel
    case 7: return [{ id: 'dub' }, { id: 'dub' }, item()];              // dubbel, maar meestal niet keybaar
    case 8: return [{ id: [1, 2] }, { id: '1,2', v: item() }];          // een lijst als id botst met zijn tekst
    case 9: return [{ id: kies(r, [0, '', false, { x: 1 }]), v: item() }, { id: kies(r, [0, '', false, { y: 2 }]) }];
    default: return [item(), item()];
  }
}
/* Een record in de vorm van kern/betaalwaarheid/aanmaken.js, of zomaar iets. */
function record(r, teller) {
  if (r() < 0.45) return waarde(r, 1);
  const nr = teller.n++;
  return { id: 'BW-' + nr, actor: 'acc:' + (nr % 7), soort: 'factuur', bronRef: 'INV-' + nr, supplierCode: null,
    centen: 1000 + nr, valuta: 'eur', status: kies(r, ['AANGEMAAKT', 'BEVESTIGD']), provider: null, providerId: null,
    providerStatus: null, context: r() < 0.5 ? null : waarde(r, 2), aangemaaktAt: '2026-12-17T10:00:00.000Z',
    bijgewerktAt: '2026-12-17T10:00:00.000Z',
    gebeurtenissen: Array.from({ length: 1 + Math.floor(r() * 3) }, (_, i) => ({ nr: i + 1,
      at: '2026-12-17T10:00:00.000Z', soort: 'STATUS', status: 'AANGEMAAKT', vorig: 'BEGIN', zegel: 'z' + nr + '-' + i })),
    terugbetaaldCenten: 0 };
}

/* ---------- een echte opslag, per wereld een eigen modulegraaf ---------- */
const OMGEVING = ['RTG_STORE', 'RTG_DATA_DIR', 'DATABASE_URL', 'PG_URL', 'RTG_ENC_KEY', 'RTG_SQLITE_VOLLEDIG_MS',
  'RTG_SQLITE_GROOT_BYTES', 'RTG_SQLITE_GROOT_MS', 'RTG_ROL'];
function laadWereld(map, { versleuteld = false, kleineVoorcheck = false } = {}) {
  const oud = Object.fromEntries(OMGEVING.map(n => [n, process.env[n]]));
  Object.assign(process.env, { RTG_STORE: 'sqlite', RTG_DATA_DIR: map, DATABASE_URL: '', PG_URL: '',
    RTG_ENC_KEY: versleuteld ? SLEUTEL : '',
    /* Geen vangrail op een klok: elke save in de reeks is er een die de toets zelf vraagt. */
    RTG_SQLITE_VOLLEDIG_MS: '0',
    /* Met een lage grens doet de voorcheck mee voor gewone collecties, en met
       een lang venster hangt zijn oordeel niet van de klok af. */
    RTG_SQLITE_GROOT_BYTES: kleineVoorcheck ? '64' : '', RTG_SQLITE_GROOT_MS: kleineVoorcheck ? '600000' : '',
    RTG_ROL: '' });
  try {
    for (const id of Object.keys(require.cache)) if (id.startsWith(SERVER)) delete require.cache[id];
    /* De cache en de versies zijn privé in sqlite.js. De poort krijgt ze als
       afhankelijkheid aangereikt; die ene overdracht kijkt deze toets af. */
    const poortPad = require.resolve('../server/db/collectie-sqlite'), pollPad = require.resolve('../server/db/sqlite-poll');
    const echtePoort = require(poortPad), echtePoll = require(pollPad);
    let deps = null, poll = null;
    require.cache[poortPad].exports = d => { deps = d; return echtePoort(d); };
    const pollWikkel = d => (poll = echtePoll(d));
    Object.assign(pollWikkel, echtePoll);
    require.cache[pollPad].exports = pollWikkel;
    const db = require('../server/db');
    db.load();
    require.cache[poortPad].exports = echtePoort; require.cache[pollPad].exports = echtePoll;
    const w = { map, db, deps, poll: () => poll(), feiten: [],
      tracker: require('../server/db/mutatietracker'), snelpad: require('../server/db/collectie-snelpad'),
      voorcheck: require('../server/db/voorcheck'), botsing: require('../server/db/botsing') };
    assert.equal(db.STORE, 'sqlite'); assert.equal(db.DATA_DIR, map);
    assert.ok(deps && deps.laatsteJson instanceof Map && deps.toegepast instanceof Map && typeof poll === 'function');
    w.tracker.voegWaarnemerToe(f => w.feiten.push(f.collectie + ':' + f.voorLengte + '>' + f.naLengte));
    return w;
  } finally {
    for (const n of OMGEVING) { if (oud[n] === undefined) delete process.env[n]; else process.env[n] = oud[n]; }
  }
}

/* Het sjabloon: dezelfde tabellen als sqliteInit, met een ankerrij zodat load()
   geen seedwereld aanmaakt. Een rij is tekst, of { tekst, deleted, ver }. */
function maakSjabloon(map, rijen) {
  fs.mkdirSync(map, { recursive: true });
  const kv = new DatabaseSync(path.join(map, 'store.db'));
  kv.exec('PRAGMA journal_mode=WAL; CREATE TABLE kv (key TEXT PRIMARY KEY, val TEXT, ver INTEGER NOT NULL DEFAULT 0, ' +
    'deleted INTEGER NOT NULL DEFAULT 0); CREATE INDEX idx_kv_ver ON kv(ver); ' +
    "CREATE TABLE meta (k TEXT PRIMARY KEY, v INTEGER); INSERT INTO meta VALUES('ver',0)");
  let v = 0;
  for (const [k, rij] of Object.entries({ anker: '{"n":1}', ...rijen })) {
    const r = typeof rij === 'string' ? { tekst: rij } : rij;
    kv.prepare('INSERT INTO kv(key,val,ver,deleted) VALUES(?,?,?,?)').run(k, r.tekst ?? null, ++v, r.deleted ? 1 : 0);
  }
  kv.prepare("UPDATE meta SET v=? WHERE k='ver'").run(v);
  kv.close();
}

/* Twee werelden uit DEZELFDE bytes. */
function tweeling(t, opties = {}, rijen = {}) {
  const wortel = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-snelpad-'));
  maakSjabloon(path.join(wortel, 'bron'), rijen);
  for (const naam of ['traag', 'snel']) fs.cpSync(path.join(wortel, 'bron'), path.join(wortel, naam), { recursive: true });
  for (const f of fs.readdirSync(path.join(wortel, 'bron')))
    assert.ok(fs.readFileSync(path.join(wortel, 'traag', f)).equals(fs.readFileSync(path.join(wortel, 'snel', f))), f);
  const tw = { traag: laadWereld(path.join(wortel, 'traag'), opties), snel: laadWereld(path.join(wortel, 'snel'), opties),
    k: 'proef', spoor: '', stappen: 0 };
  tw.sluit = () => {
    for (const w of [tw.traag, tw.snel]) { try { w.deps.verbinding().close(); } catch (e) { /* al dicht */ } }
    fs.rmSync(wortel, { recursive: true, force: true });
  };
  t.after(tw.sluit);
  return tw;
}

/* ---------- waarnemen ---------- */
function alsTekst(x) {
  try { const j = JSON.stringify(x); return j === undefined ? '<undefined>' : j; }
  catch (e) { return '<niet te serialiseren: ' + e.name + '>'; }
}
const opSleutel = paren => paren.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
function stand(w, k) {
  const kv = w.deps.verbinding(), data = w.db.db.data;
  return {
    rijen: kv.prepare('SELECT key, val, ver, deleted FROM kv ORDER BY key').all().map(r => ({ key: r.key, ver: r.ver,
      deleted: r.deleted, tekst: r.val == null ? null : w.deps.uitStore(r.val),
      versleuteld: typeof r.val === 'string' && r.val.startsWith('RTGENC1:') })),
    meta: kv.prepare('SELECT k, v FROM meta ORDER BY k').all().map(r => [r.k, r.v]),
    laatsteJson: opSleutel([...w.deps.laatsteJson]), toegepast: opSleutel([...w.deps.toegepast]),
    wereld: Object.keys(data).map(n => [n, alsTekst(data[n])]),
    eigen: Object.hasOwn(data, k),
    tracker: w.tracker.snapshot(), feiten: w.feiten.splice(0),
    voorcheck: w.voorcheck.magOverslaan(k, data[k], false, Date.now()),
    botsingen: w.botsing.teller.aantal,
    synchroon: kv.prepare('PRAGMA synchronous').get().synchronous
  };
}
function doe(fn) {
  const oud = console.warn, waarschuwingen = [];
  console.warn = (...a) => waarschuwingen.push(a.join(' '));
  try { return { uit: fn(), waarschuwingen }; }
  catch (e) { return { fout: { naam: e.name, code: e.code, bericht: e.message }, waarschuwingen }; }
  finally { console.warn = oud; }
}
/* Dezelfde stap in beide werelden, en daarna moet ALLES gelijk zijn. */
function beide(tw, naam, fn) {
  const a = doe(() => fn(tw.traag, 'traag')), b = doe(() => fn(tw.snel, 'snel'));
  const sa = stand(tw.traag, tw.k), sb = stand(tw.snel, tw.k);
  tw.spoor += '\n  ' + naam + (a.fout ? ' -> ' + a.fout.bericht : ''); tw.stappen++;
  assert.deepEqual(b, a, 'antwoord of fout van het snelpad wijkt af na:' + tw.spoor);
  /* Eerst als tekst (snel), en alleen bij een verschil de dure vergelijking die het verschil ook toont. */
  if (JSON.stringify(sb) !== JSON.stringify(sa)) assert.deepEqual(sb, sa, 'snelpad wijkt af van het gewone pad na:' + tw.spoor);
  return { ...a, ...sa };
}
const ververs = (k, opties) => (w, rol) =>
  w.db.bewerkCollectie({ [k]: 'kaart' }, rol === 'snel' ? w.db.bewerkCollectie.alleenVerversen : () => {}, opties);
const bak = (w, k) => {
  const d = w.db.db.data;
  if (d[k] === null || typeof d[k] !== 'object' || Array.isArray(d[k])) d[k] = {};
  return d[k];
};
const rijTekst = (w, k) => {
  const r = w.deps.verbinding().prepare('SELECT val, deleted FROM kv WHERE key=?').get(k);
  return r && !r.deleted && r.val != null ? w.deps.uitStore(r.val) : null;
};
/* Een TWEEDE verbinding op hetzelfde bestand: zo schrijft een ander proces. */
function extern(w, k, { tekst = null, grafsteen = false, ver = null, houdTekst = false }) {
  const kv = new DatabaseSync(path.join(w.map, 'store.db'));
  try {
    kv.exec('BEGIN IMMEDIATE');
    let v = ver;
    if (v == null) { kv.exec("UPDATE meta SET v=v+1 WHERE k='ver'"); v = kv.prepare("SELECT v FROM meta WHERE k='ver'").get().v; }
    if (grafsteen && houdTekst) kv.prepare('UPDATE kv SET ver=?, deleted=1 WHERE key=?').run(v, k);
    else kv.prepare('INSERT INTO kv(key,val,ver,deleted) VALUES(?,?,?,?) ON CONFLICT(key) DO UPDATE SET ' +
      'val=excluded.val, ver=excluded.ver, deleted=excluded.deleted')
      .run(k, grafsteen ? null : w.deps.naarStore(tekst), v, grafsteen ? 1 : 0);
    kv.exec('COMMIT');
  } finally { kv.close(); }
}
/* Wat het snelpad in de snelle wereld deed tijdens fn; de trage wereld mag het nooit raken. */
function geteld(tw, fn) {
  const voor = tw.snel.snelpad.meting(), traagVoor = tw.traag.snelpad.meting();
  fn();
  const na = tw.snel.snelpad.meting(), uit = {};
  if (na.genomen !== voor.genomen) uit.genomen = na.genomen - voor.genomen;
  for (const [reden, n] of Object.entries(na.geweigerd))
    if (n !== (voor.geweigerd[reden] || 0)) uit[reden] = n - (voor.geweigerd[reden] || 0);
  assert.deepEqual(tw.traag.snelpad.meting(), traagVoor, 'de trage wereld loopt nooit het snelpad in');
  return uit;
}
/* Een verversing in beide werelden, met wat het snelpad erover zegt. */
function verversMet(tw, verwacht, opties) {
  let uit;
  const telling = geteld(tw, () => { uit = beide(tw, 'ververs' + (opties ? ' duurzaam' : ''), ververs(tw.k, opties)); });
  assert.deepEqual(telling, { [verwacht]: 1 }, 'het snelpad zei: ' + JSON.stringify(telling) + tw.spoor);
  return uit;
}

/* ====================== 1. de bouwstenen, met een fuzzer ====================== */

test('mergeVast zegt precies wanneer merge3(r, r, r) de tekst van r behoudt (fuzzer, 20.000 waarden)', () => {
  const { mergeVast } = require('../server/db/collectie-snelpad'), { merge3 } = require('../server/db/merge');
  const echt = v => JSON.stringify(JSON.parse(JSON.stringify(merge3(v, kloon(v), v)))) === JSON.stringify(v);
  /* merge3 gooit zelf een TypeError op een item waarvan het id geen tekst kan
     worden (een object met een eigen, niet-aanroepbare toString en valueOf).
     Dan mag de wandelaar nooit "vast" zeggen: hij gooit mee of zegt nee, en in
     beide gevallen loopt het gewone pad en gooit dat zijn eigen fout. */
  const of = fn => { try { return fn(); } catch (e) { return 'gooit ' + e.name; } };
  const r = willekeur(20261217);
  let vast = 0, los = 0, gooit = 0;
  for (let i = 0; i < 20000; i++) {
    let v = kloon(waarde(r));
    if (i % 50 === 0) v = JSON.parse('{"a":' + JSON.stringify(v) + ',"__proto__":{"x":1}}');
    if (i % 75 === 0) v = [{ id: 'buiten', v }, { id: 'ander', w: JSON.parse('{"__proto__":1}') }];
    if (i % 90 === 0) v = { eerst: v, lijst: [{ id: { toString: 1, valueOf: 2 } }, { id: 'z' }] };
    const waar = of(() => echt(v)), zegt = of(() => mergeVast(v));
    if (waar === 'gooit TypeError') { gooit++; assert.notEqual(zegt, true, 'vast gezegd waar merge3 gooit: ' + JSON.stringify(v)); continue; }
    assert.equal(zegt, waar, 'afwijking bij ' + JSON.stringify(v));
    if (waar) vast++; else los++;
  }
  assert.ok(vast > 5000 && los > 1500 && gooit > 100, 'de fuzzer raakt alle kanten: ' + vast + ' vast, ' + los + ' niet, ' + gooit + ' gooit');
  const onzegbaar = [{ id: { toString: 1, valueOf: 2 }, n: 1 }, { id: 'b' }];
  assert.throws(() => merge3(onzegbaar, kloon(onzegbaar), onzegbaar), TypeError);
  assert.throws(() => mergeVast(onzegbaar), TypeError);
  // de gevallen bij naam
  for (const [v, verwacht] of [
    [[{ id: 1 }, { id: '1' }], false], [[{ id: 1 }, { id: 2 }], true], [[{ id: 'x' }, { id: 'x' }, 5], true],
    [[{ a: 1, b: 2 }, { a: 2, b: 1 }], false], [[{ a: 1, b: 2 }, { a: 1, b: 3 }], true], [[], true],
    [{ diep: { lijst: [{ id: 'a', k: [{ id: 0 }, { id: '0' }] }] } }, false], [[[{ id: 1 }, { id: 1 }], 2], true],
    [JSON.parse('{"__proto__":{"a":1}}'), false], [[{ id: [1, 2] }, { id: '1,2' }], false], [null, true], ['tekst', true]
  ]) {
    assert.equal(mergeVast(v), verwacht, JSON.stringify(v));
    assert.equal(echt(v), verwacht, 'merge3 zelf: ' + JSON.stringify(v));
  }
});

test('deelrij ontleedt een basistekst alleen als zij letterlijk een deelrij van de levende records is (fuzzer)', () => {
  const { deelrij } = require('../server/db/collectie-snelpad');
  const r = willekeur(417);
  let raak = 0, mis = 0;
  for (let i = 0; i < 4000; i++) {
    const live = {}, teller = { n: 1 };
    for (let j = Math.floor(r() * 6); j > 0; j--)
      live[kies(r, ['R' + j, String(j * 3), 'k"q', '\u00e9', 'valueOf', '', 'a', 'ab'])] = kloon(record(r, teller));
    const sleutels = Object.keys(live), tekst = new Map(sleutels.map(s => [s, JSON.stringify(live[s])]));
    const deel = Object.fromEntries(sleutels.filter(() => r() < 0.7).map(s => [s, live[s]]));
    let basis = JSON.stringify(deel);
    const soort = Math.floor(r() * 8);
    if (soort === 0) basis = JSON.stringify(deel, null, 1);
    if (soort === 1) basis = basis.slice(0, -1) + (basis === '{}' ? '' : ',') + '"vreemd":{"x":1}}';
    if (soort === 2 && sleutels.length > 1) basis = JSON.stringify(Object.fromEntries(Object.entries(deel).reverse()));
    if (soort === 3) basis = '[' + basis.slice(1, -1) + ']';
    if (soort === 4 && Object.keys(deel).length) {
      /* Dezelfde sleutels en dezelfde lengte, maar een record met een ander
         teken: alleen de sleutel vergelijken is dus niet genoeg. */
      const doel = kies(r, Object.keys(deel)), lijf = tekst.get(doel), plek = Math.floor(r() * lijf.length);
      const anders = lijf.slice(0, plek) + (lijf[plek] === '7' ? '8' : '7') + lijf.slice(plek + 1);
      basis = '{' + Object.keys(deel).map(s => JSON.stringify(s) + ':' + (s === doel ? anders : tekst.get(s))).join(',') + '}';
      assert.equal(basis.length, JSON.stringify(deel).length);
    }
    // dezelfde records zonder de komma ertussen: geen JSON, dus geen deelrij
    if (soort === 5 && Object.keys(deel).length > 1)
      basis = '{' + Object.keys(deel).map(s => JSON.stringify(s) + ':' + tekst.get(s)).join('') + '}';
    const uit = deelrij(basis, sleutels, tekst);
    let waar = false;
    try { waar = basis === JSON.stringify(deel) && JSON.stringify(JSON.parse(basis)) === basis; } catch (e) { waar = false; }
    assert.equal(uit !== null, waar, 'afwijking bij ' + basis);
    if (uit) {
      raak++;
      assert.deepEqual([...uit], Object.keys(JSON.parse(basis)), 'dezelfde sleutels in dezelfde volgorde als JSON.parse');
      for (const s of uit) assert.equal(JSON.stringify(JSON.parse(basis)[s]), tekst.get(s));
    } else mis++;
  }
  assert.ok(raak > 1000 && mis > 500, raak + ' raak, ' + mis + ' mis');
  const t = new Map([['a', '1']]);
  for (const basis of ['X"a":1}', 'X}', '{"a":1},"b":2}', '{"a":1]', '{"a":1} ', ' {"a":1}', '', '{', '{"a":1'])
    assert.equal(deelrij(basis, ['a'], t), null, JSON.stringify(basis));
  assert.deepEqual([...deelrij('{"a":1}', ['a'], t)], ['a']);
  assert.deepEqual([...deelrij('{}', ['a'], t)], []);
});

test('de ene lege bewerker hangt bevroren aan de opslagingang en is voor de andere motoren een gewone bewerker', () => {
  const snelpad = require('../server/db/collectie-snelpad');
  const db = { data: { x: { a: 1 } }, writable: true };
  let bewaard = 0;
  const bewerk = require('../server/db/collectie-bewerken')({ store: 'json', db, save: () => { bewaard++; } });
  assert.equal(bewerk.alleenVerversen, snelpad.ALLEEN_VERVERSEN);
  assert.equal(typeof bewerk.alleenVerversen, 'function');
  assert.ok(Object.isFrozen(bewerk.alleenVerversen));
  assert.equal(bewerk.alleenVerversen({ x: {} }, {}), undefined);
  // de JSON-motor: een lege bewerking, geen save, hetzelfde antwoord als een eigen lege bewerker
  assert.equal(bewerk({ x: 'kaart' }, bewerk.alleenVerversen), bewerk({ x: 'kaart' }, () => {}));
  assert.equal(bewaard, 0); assert.deepEqual(db.data, { x: { a: 1 } });
  // de telling is alleen te lezen: wie het antwoord aanpast, verandert de teller niet
  const m = snelpad.meting(); m.genomen += 5; m.geweigerd.verzonnen = 1;
  assert.notEqual(snelpad.meting().genomen, m.genomen); assert.equal(snelpad.meting().geweigerd.verzonnen, undefined);
});

/* ====================== 2. de tweeling ====================== */

const VERBODEN_LIVE = [
  ['undefined als waarde', c => { c.vb = { a: undefined }; }],
  ['een functie', c => { c.vb = { f() { return 1; } }; }],
  ['een getter', c => { c.vb = {}; Object.defineProperty(c.vb, 'g', { get: () => 1, enumerable: true, configurable: true }); }],
  ['een sleutel toJSON', c => { c.vb = { toJSON: 1 }; }],
  ['een functie toJSON', c => { c.vb = { toJSON() { return { x: 1 }; } }; }],
  ['een eigen sleutel __proto__', c => { c.vb = JSON.parse('{"__proto__":{"x":1}}'); }],
  ['een sleutel constructor', c => { c.vb = { diep: [{ constructor: 1 }] }; }],
  ['NaN', c => { c.vb = { n: NaN }; }],
  ['Infinity', c => { c.vb = [1, -Infinity]; }],
  ['een lijst met een gat', c => { const a = [1]; a[3] = 4; c.vb = { a }; }],
  ['een lijst met een extra eigenschap', c => { const a = [1]; a.extra = 1; c.vb = { a }; }],
  ['een cyclus', c => { const o = {}; o.zelf = o; c.vb = o; }],
  ['een Date', c => { c.vb = { d: new Date(0) }; }],
  ['een symboolsleutel', c => { c.vb = { [Symbol('s')]: 1 }; }],
  ['een niet-opsombare eigenschap', c => { c.vb = {}; Object.defineProperty(c.vb, 'h', { value: 1, enumerable: false, configurable: true }); }],
  ['een BigInt', c => { c.vb = { n: 5n }; }]
];
const VERBODEN_BASIS = [
  ['constructor in een record', c => { c.vb = { constructor: 1 }; }],
  ['prototype diep in een record', c => { c.vb = { a: [{ prototype: {} }] }; }],
  ['toJSON als gewone waarde', c => { c.vb = { toJSON: 'x' }; }],
  ['__proto__ in een record', c => { c.vb = JSON.parse('{"__proto__":1}'); }]
];
const RUWE_TEKSTEN = [
  nu => JSON.stringify(JSON.parse(nu), null, 1), nu => ' ' + nu + '\n',
  nu => (nu === '{}' ? '{"dub":1,"dub":{"x":2}}' : '{"dub":1,' + nu.slice(1, -1) + ',"dub":{"x":2}}'),
  () => '{"min":{"n":-0,"e":1e2,"f":1.0},"\\u0061bc":{"x":"\\u0041"}}',
  () => '{"x":{"constructor":1}}', () => '{"x":{"n":1e999}}', () => '{"toJSON":{"a":1}}',
  () => '{"x":{"__proto__":{"y":1}},"y":{"a":1}}', () => '[]', () => '5', () => 'null', () => '"tekst"', () => '{}'
];

function maakOp(r, w, k, teller) {
  const d = w.db.db.data, c = d[k] && typeof d[k] === 'object' && !Array.isArray(d[k]) ? d[k] : {};
  const bestaand = Object.keys(c), x = r();
  const nieuweSleutel = () => kies(r, [() => 'R' + teller.n++, () => String(teller.n++),
    () => 'BW-' + (teller.n++).toString(16).toUpperCase(), () => 'R' + teller.n++,
    () => kies(r, ['valueOf', 'hasOwnProperty', 'toString', 'k"q', '\u00e9', ''])])();
  if (!bestaand.length || x < 0.40) return { soort: 'nieuw', sleutel: nieuweSleutel(), waarde: record(r, teller) };
  const sleutel = kies(r, bestaand);
  if (x < 0.52) return { soort: 'veld', sleutel, veld: kies(r, VELDEN), waarde: waarde(r, 2) };
  if (x < 0.62) return { soort: 'duw', sleutel, waarde: { nr: teller.n++, soort: 'STATUS', zegel: 'z' + teller.n } };
  if (x < 0.72) return { soort: 'nieuw', sleutel, waarde: record(r, teller) };
  if (x < 0.83) return { soort: 'weg', sleutel };
  if (x < 0.91) return { soort: 'herplaats', sleutel };
  if (x < 0.96) return { soort: 'vervang' };
  if (x < 0.985) return { soort: 'leeg' };
  return { soort: 'verdwijn' };
}
function pas(w, k, op) {
  const d = w.db.db.data;
  if (op.soort === 'vervang') { d[k] = kloon(bak(w, k)); return; }
  if (op.soort === 'leeg') { d[k] = {}; return; }
  if (op.soort === 'verdwijn') { delete d[k]; return; }
  const c = bak(w, k), r = c[op.sleutel];
  if (op.soort === 'nieuw') c[op.sleutel] = kloon(op.waarde);
  else if (op.soort === 'weg') delete c[op.sleutel];
  else if (op.soort === 'herplaats') { delete c[op.sleutel]; c[op.sleutel] = r; }
  else if (op.soort === 'veld') {
    if (r && typeof r === 'object' && !Array.isArray(r)) r[op.veld] = kloon(op.waarde);
    else c[op.sleutel] = { [op.veld]: kloon(op.waarde) };
  } else if (op.soort === 'duw') {
    if (r && typeof r === 'object' && Array.isArray(r.gebeurtenissen)) r.gebeurtenissen.push(kloon(op.waarde));
    else c[op.sleutel] = { gebeurtenissen: [kloon(op.waarde)] };
  }
}
/* De tekst die een ander proces schrijft, afgeleid van wat er nu staat. */
function externeTekst(r, nu, teller) {
  let o = {};
  try { const p = JSON.parse(nu); if (p && typeof p === 'object' && !Array.isArray(p)) o = p; } catch (e) { /* geen rij */ }
  const sleutels = Object.keys(o), x = r();
  if (x < 0.2 && nu != null) return nu;                         // dezelfde tekst, een nieuwe versie
  if (x < 0.55 || !sleutels.length) o['E' + teller.n++] = kloon(record(r, teller));
  else if (x < 0.8) o[kies(r, sleutels)] = kloon(record(r, teller));
  else delete o[kies(r, sleutels)];
  return JSON.stringify(o);
}

function scenario(tw, zaad) {
  const r = willekeur(zaad), teller = { n: 1 }, k = (r() < 0.6 ? 'betaalProef' : 'proefKaart') + zaad;
  tw.k = k; tw.spoor = '\nzaad ' + zaad + ', collectie ' + k;
  const duurzaam = () => (r() < 0.3 ? { duurzaam: true } : undefined);
  const stapVervers = () => { const o = duurzaam(); beide(tw, 'ververs' + (o ? ' duurzaam' : ''), ververs(k, o)); };
  for (let i = 10 + Math.floor(r() * 16); i > 0; i--) {
    const x = r();
    if (x < 0.34) {
      for (let n = 1 + Math.floor(r() * 3); n > 0; n--) {
        const op = maakOp(r, tw.traag, k, teller);
        beide(tw, 'muteer ' + op.soort + (op.sleutel === undefined ? '' : ' ' + JSON.stringify(op.sleutel)), w => pas(w, k, op));
      }
    } else if (x < 0.64) stapVervers();
    else if (x < 0.73) beide(tw, 'save', w => w.db.save());
    else if (x < 0.78) beide(tw, 'saveDuurzaam', w => w.db.saveDuurzaam());
    else if (x < 0.84) {
      const tekst = externeTekst(r, rijTekst(tw.traag, k), teller);
      beide(tw, 'extern schrijft', w => extern(w, k, { tekst }));
    } else if (x < 0.87) {
      const nu = rijTekst(tw.traag, k);
      let tekst = '{}';
      try { tekst = kies(r, RUWE_TEKSTEN)(nu == null || !nu.startsWith('{') ? '{}' : JSON.stringify(JSON.parse(nu))); } catch (e) { /* '{}' */ }
      beide(tw, 'extern schrijft ruw ' + tekst.slice(0, 40), w => extern(w, k, { tekst }));
      if (r() < 0.8) beide(tw, 'poll', w => w.poll());
    } else if (x < 0.93) beide(tw, 'poll', w => w.poll());
    else if (x < 0.97) {
      const [naam, zet] = kies(r, VERBODEN_LIVE);
      beide(tw, 'live krijgt ' + naam, w => zet(bak(w, k)));
      stapVervers();
      beide(tw, 'live opgeruimd', w => { delete bak(w, k).vb; });
    } else {
      const [naam, zet] = kies(r, VERBODEN_BASIS), vervolg = Math.floor(r() * 3);
      beide(tw, 'live krijgt ' + naam, w => zet(bak(w, k)));
      beide(tw, 'save', w => w.db.save());
      if (vervolg === 1) beide(tw, 'het record gewijzigd', w => { bak(w, k).vb = { schoon: 1 }; });
      if (vervolg === 2) beide(tw, 'het record weg', w => { delete bak(w, k).vb; });
      stapVervers();
      beide(tw, 'live opgeruimd', w => { delete bak(w, k).vb; });
      beide(tw, 'save', w => w.db.save());
    }
  }
  if (r() < 0.12) {
    beide(tw, 'extern zet een grafsteen', w => extern(w, k, { grafsteen: true }));
    stapVervers();
    beide(tw, 'poll', w => w.poll());
    stapVervers();
  }
  beide(tw, 'save', w => w.db.save());
  beide(tw, 'saveDuurzaam', w => w.db.saveDuurzaam());
}

const geraakt = { genomen: 0, stappen: 0, geweigerd: {} };
for (const [naam, opties, zaden] of [
  ['versleuteling uit', {}, [1000, 1090]],
  ['versleuteling aan (RTG_ENC_KEY)', { versleuteld: true }, [2000, 2070]],
  ['versleuteling uit, voorcheck doet mee', { kleineVoorcheck: true }, [3000, 3070]],
  ['versleuteling aan, voorcheck doet mee', { versleuteld: true, kleineVoorcheck: true }, [4000, 4050]]
]) test('tweeling: snelpad en gewoon pad laten na elke stap dezelfde staat achter (' + naam + ')', t => {
  /* Per tien zaden een verse tweeling: de wereld blijft klein, en elke portie
     begint opnieuw bij dezelfde bytes. */
  for (let eerste = zaden[0]; eerste < zaden[1]; eerste += 10) {
    const tw = tweeling(t, opties);
    for (let zaad = eerste; zaad < Math.min(eerste + 10, zaden[1]); zaad++) scenario(tw, zaad);
    assert.deepEqual(tw.traag.snelpad.meting(), { genomen: 0, geweigerd: {} }, 'de trage wereld liep het gewone pad');
    const m = tw.snel.snelpad.meting();
    geraakt.genomen += m.genomen; geraakt.stappen += tw.stappen;
    for (const [reden, n] of Object.entries(m.geweigerd)) geraakt.geweigerd[reden] = (geraakt.geweigerd[reden] || 0) + n;
    assert.equal(opties.versleuteld === true, stand(tw.snel, 'anker').rijen.some(rij => rij.versleuteld));
    tw.sluit();
  }
});

test('de tweeling raakte het snelpad en elk uitwijkgeval dat de generator kan maken', () => {
  if (process.env.SNELPAD_TOON) console.log('# tweeling: ' + JSON.stringify(geraakt));
  assert.ok(geraakt.stappen >= 5000, 'stappen: ' + geraakt.stappen);
  assert.ok(geraakt.genomen >= 400, 'genomen: ' + geraakt.genomen);
  for (const reden of ['geen-rij', 'grafsteen', 'andere-basis', 'geen-live', 'fout-live-contract', 'fout-basis',
    'niet-vast', 'andere-uitkomst', 'basisvorm'])
    assert.ok(geraakt.geweigerd[reden] >= 1, reden + ' kwam niet voor: ' + JSON.stringify(geraakt));
});

/* ====================== 3. genomen en geweigerd, bij naam ====================== */

const R1 = { id: 'BW-1', centen: 1200, status: 'AANGEMAAKT', gebeurtenissen: [{ nr: 1, soort: 'AANGEMAAKT' }, { nr: 2, soort: 'STATUS' }] };
const R2 = { id: 'BW-2', centen: 500, status: 'BEVESTIGD', lijst: [{ id: 'a', n: 1 }, { id: 'b', n: 2 }], paren: [{ a: 1, b: 2 }] };
const begin = (extra = {}) => ({ proef: JSON.stringify({ 'BW-1': R1, 'BW-2': R2, ...extra }) });
const rijVan = (tw, k = tw.k) => stand(tw.snel, k).rijen.find(r => r.key === k);

test('genomen: live is letterlijk de basis; er wordt niets geschreven en geen versie opgehoogd', t => {
  const tw = tweeling(t, {}, begin());
  const voor = rijVan(tw), meta = stand(tw.snel, tw.k).meta;
  verversMet(tw, 'genomen');
  assert.deepEqual(rijVan(tw), voor); assert.deepEqual(stand(tw.snel, tw.k).meta, meta);
  verversMet(tw, 'genomen', { duurzaam: true });
  assert.deepEqual(rijVan(tw), voor, 'ook duurzaam schrijft een ongewijzigde collectie niet opnieuw');
  beide(tw, 'save', w => w.db.save()); beide(tw, 'saveDuurzaam', w => w.db.saveDuurzaam());
});

test('genomen: de betaalvorm, een nieuw record erbij en de basis ongewijzigd, landt in de rij', t => {
  const tw = tweeling(t, {}, begin());
  const nieuw = { id: 'BW-3', centen: 700, status: 'AANGEMAAKT', gebeurtenissen: [{ nr: 1, soort: 'AANGEMAAKT' }] };
  beide(tw, 'nieuw record', w => { w.db.db.data.proef['BW-3'] = kloon(nieuw); });
  const voor = rijVan(tw);
  verversMet(tw, 'genomen');
  const na = rijVan(tw);
  assert.equal(na.tekst, JSON.stringify({ 'BW-1': R1, 'BW-2': R2, 'BW-3': nieuw }));
  assert.ok(na.ver > voor.ver, 'een nieuwe versie');
  assert.equal(tw.snel.deps.laatsteJson.get('proef'), na.tekst); assert.equal(tw.snel.deps.toegepast.get('proef'), na.ver);
  beide(tw, 'save', w => w.db.save());
  assert.deepEqual(rijVan(tw), na, 'de save erna heeft niets meer te schrijven');
  beide(tw, 'nog een record', w => { w.db.db.data.proef['BW-4'] = kloon(nieuw); });
  verversMet(tw, 'genomen', { duurzaam: true });
  beide(tw, 'saveDuurzaam', w => w.db.saveDuurzaam());
});

test('genomen: gewijzigd, verwijderd, cijfersleutel en geërfde naam volgen de echte merge3', t => {
  const tw = tweeling(t, {}, begin({ valueOf: { x: 1 }, 7: { z: 1 } }));
  beide(tw, 'veld gewijzigd', w => { w.db.db.data.proef['BW-1'].status = 'BEVESTIGD'; });
  verversMet(tw, 'genomen');
  beide(tw, 'gebeurtenis erbij', w => { w.db.db.data.proef['BW-1'].gebeurtenissen.push({ nr: 3, soort: 'STATUS' }); });
  verversMet(tw, 'genomen');
  beide(tw, 'record weg', w => { delete w.db.db.data.proef['BW-2']; });
  verversMet(tw, 'genomen');
  beide(tw, 'cijfersleutel erbij', w => { w.db.db.data.proef[3] = { c: 1 }; w.db.db.data.proef[12] = { c: 2 }; });
  verversMet(tw, 'genomen');
  assert.deepEqual(Object.keys(JSON.parse(rijVan(tw).tekst)), ['3', '7', '12', 'BW-1', 'valueOf']);
  beide(tw, 'geërfde naam weg en een andere erbij', w => { delete w.db.db.data.proef.valueOf; w.db.db.data.proef.toString = { t: 1 }; });
  verversMet(tw, 'genomen');
  beide(tw, 'geërfde naam gewijzigd', w => { w.db.db.data.proef.toString = 'tekst'; w.db.db.data.proef.hasOwnProperty = [1]; });
  verversMet(tw, 'genomen');
  beide(tw, 'lege collectie', w => { w.db.db.data.proef = {}; });
  verversMet(tw, 'genomen');
  assert.equal(rijVan(tw).tekst, '{}');
  beide(tw, 'save', w => w.db.save());
});

test('genomen via de echte betaalketen: maak() en begin() verversen betaalWaarheid langs het snelpad', async t => {
  const crypto = require('node:crypto');
  for (const uitgesteld of [true, false]) {
    const tw = tweeling(t, {}, { betaalWaarheid: JSON.stringify({ 'BW-OUD': R1 }), betaalWaarheidMeldingen: '{}' });
    tw.k = 'betaalWaarheid';
    const maakKeten = require('../server/opzet/betaalketen');
    for (const [w, rol] of [[tw.traag, 'traag'], [tw.snel, 'snel']]) {
      /* De trage wereld krijgt een ingang ZONDER de ene lege bewerker, zoals een
         toetsdubbel: de keten valt dan terug op een eigen lege bewerker. */
      const poort = rol === 'snel' ? w.db.bewerkCollectie : (...a) => w.db.bewerkCollectie(...a);
      w.keten = maakKeten({ db: w.db.db, save: uitgesteld ? () => {} : w.db.save, bewerkCollectie: poort, crypto,
        betaal: { async maakBetaling() { return { id: 'pi_snelpad', aanbieder: 'stripe', status: 'processing' }; } },
        nu: () => '2026-12-17T10:00:00.000Z', env: {} }).betaalWaarheid;
    }
    const telling = {};
    for (const [w, rol] of [[tw.traag, 'traag'], [tw.snel, 'snel']]) {
      const voor = w.snelpad.meting();
      const r = w.keten.maak({ actor: 'acc:1', idem: 'snelpad-proef', soort: 'factuur', bronRef: 'INV-1', centen: 1200 });
      await w.keten.begin(r.id, { aanbieder: 'stripe' });
      assert.equal(w.keten.van(r.id).providerId, 'pi_snelpad');
      telling[rol] = [w.snelpad.meting().genomen - voor.genomen, w.snelpad.meting().geweigerd];
      /* Bij een uitgestelde save is de verversing de enige die schreef: het
         nieuwe record staat dan in de rij zoals het bij de verversing was. */
      if (uitgesteld) assert.equal(JSON.parse(rijTekst(w, 'betaalWaarheid'))[r.id].providerId, null);
    }
    assert.deepEqual(telling, { traag: [0, {}], snel: [1, {}] }, 'begin() nam het snelpad precies een keer');
    beide(tw, 'na begin()', () => {});
    beide(tw, 'save', w => w.db.save()); beide(tw, 'saveDuurzaam', w => w.db.saveDuurzaam());
  }
});

test('geweigerd: alleen de ene lege bewerker op een contract van precies een kaart opent het snelpad', t => {
  const tw = tweeling(t, {}, { ...begin(), lijstje: '[{"id":1}]', tweede: '{"a":{"x":1}}' });
  const met = (sleutel, verwacht) => {
    const telling = geteld(tw, () => beide(tw, 'ververs ' + JSON.stringify(sleutel), (w, rol) =>
      w.db.bewerkCollectie(sleutel, rol === 'snel' ? w.db.bewerkCollectie.alleenVerversen : () => {})));
    assert.deepEqual(telling, verwacht, JSON.stringify(sleutel));
  };
  met('proef', { contract: 1 });                                  // de oude stringpoort
  met({ proef: 'kaart', tweede: 'kaart' }, { contract: 1 });      // twee collecties
  met({ lijstje: 'lijst' }, { contract: 1 });                     // een lijst
  beide(tw, 'beide collecties krijgen werk', w => { w.db.db.data.proef.n = { a: 1 }; w.db.db.data.tweede.n = { b: 2 }; });
  met({ proef: 'kaart', tweede: 'kaart' }, { contract: 1 });
  assert.equal(JSON.parse(rijVan(tw, 'tweede').tekst).n.b, 2, 'ook de tweede collectie is geschreven');
  // Een eigen lege bewerker telt niet eens als weigering, en wordt gewoon aangeroepen.
  for (const w of [tw.traag, tw.snel]) {
    let aanroepen = 0;
    const voor = w.snelpad.meting();
    w.db.db.data.proef.m = { c: 3 };
    w.db.bewerkCollectie({ proef: 'kaart' }, (s, ctx) => { aanroepen++; assert.equal(s.proef.m.c, 3); assert.equal(ctx.bestaat.proef, true); });
    assert.equal(aanroepen, 1); assert.deepEqual(w.snelpad.meting(), voor);
  }
  beide(tw, 'na de eigen bewerkers', () => {});
});

test('geweigerd: geen rij, een grafsteen, een rij van een ander proces en een rij zonder tekst', t => {
  const tw = tweeling(t, {}, { ...begin(), leeg: { tekst: null } });
  tw.k = 'nieuw';
  beide(tw, 'alleen lokaal', w => { w.db.db.data.nieuw = { a: { x: 1 } }; });
  verversMet(tw, 'geen-rij');
  assert.equal(rijVan(tw).tekst, '{"a":{"x":1}}');
  verversMet(tw, 'genomen');
  tw.k = 'proef';
  beide(tw, 'extern schrijft', w => extern(w, 'proef', { tekst: JSON.stringify({ 'BW-1': R1, 'BW-2': R2, extern: { e: 1 } }) }));
  beide(tw, 'lokaal werk', w => { w.db.db.data.proef.lokaal = { l: 1 }; });
  verversMet(tw, 'andere-basis');
  assert.deepEqual(Object.keys(JSON.parse(rijVan(tw).tekst)), ['BW-1', 'BW-2', 'lokaal', 'extern'], 'beide kanten bleven');
  verversMet(tw, 'genomen');
  // een rij zonder tekst die geen grafsteen is: load() las hem als null
  tw.k = 'leeg';
  verversMet(tw, 'andere-basis');
  beide(tw, 'de doos maakt hem aan', w => { w.db.db.data.leeg = {}; });
  verversMet(tw, 'andere-basis');
  tw.k = 'proef';
  beide(tw, 'extern zet een grafsteen', w => extern(w, 'proef', { grafsteen: true }));
  const uit = verversMet(tw, 'grafsteen');
  assert.equal(uit.fout.code, 'COLLECTIE_VERWIJDERD');
});

test('geweigerd: een grafsteen wint ook als zijn rij nog de oude tekst draagt', t => {
  const tw = tweeling(t, {}, begin());
  beide(tw, 'grafsteen met behoud van tekst', w => extern(w, 'proef', { grafsteen: true, houdTekst: true }));
  assert.equal(rijVan(tw).tekst, tw.snel.deps.laatsteJson.get('proef'), 'de tekst is nog die van de cache');
  assert.equal(verversMet(tw, 'grafsteen').fout.code, 'COLLECTIE_VERWIJDERD');
});

test('geweigerd: de levende collectie ontbreekt of is null', t => {
  const tw = tweeling(t, {}, begin());
  beide(tw, 'live is null', w => { w.db.db.data.proef = null; });
  assert.equal(verversMet(tw, 'geen-live').fout.code, 'COLLECTIE_TYPE');
  beide(tw, 'live is weg', w => { delete w.db.db.data.proef; });
  verversMet(tw, 'geen-live');
  assert.equal(rijVan(tw).tekst, '{}', 'het gewone pad leest een verdwenen collectie met cache als een lokale verwijdering');
});

test('geweigerd: verboden inhoud in live gooit dezelfde fout als het gewone pad en laat niets achter', t => {
  const tw = tweeling(t, {}, begin());
  for (const [naam, zet] of VERBODEN_LIVE) {
    const voor = rijVan(tw);
    beide(tw, 'live krijgt ' + naam, w => zet(bak(w, 'proef')));
    const uit = verversMet(tw, 'fout-live-contract', naam === 'een cyclus' ? undefined : { duurzaam: true });
    assert.equal(uit.fout.code, 'COLLECTIE_TYPE', naam);
    assert.deepEqual(rijVan(tw), voor, naam);
    beide(tw, 'live opgeruimd', w => { delete w.db.db.data.proef.vb; });
  }
  for (const [naam, waarde] of [['een lijst als collectie', []], ['een getal als collectie', 5], ['een Map als collectie', new Map()]]) {
    beide(tw, naam, w => { w.oud = w.db.db.data.proef; w.db.db.data.proef = waarde; });
    assert.equal(verversMet(tw, 'fout-live-contract').fout.code, 'COLLECTIE_TYPE', naam);
    beide(tw, 'teruggezet', w => { w.db.db.data.proef = w.oud; });
  }
  verversMet(tw, 'genomen');
});

test('geweigerd: wat pas in de TEKST verboden wordt, ziet de keuring van de uitkomst', t => {
  const tw = tweeling(t, {}, begin());
  /* Een lijst met een toJSON op haar prototype: het levende object doorstaat de
     keuring, maar de tekst die eruit komt draagt een verboden sleutel. Het
     gewone pad struikelt daar pas over bij de samengevoegde waarde. */
  class Vreemd extends Array { toJSON() { return { constructor: 'uit toJSON' }; } }
  beide(tw, 'een lijst met een eigen toJSON', w => { w.db.db.data.proef.vreemd = Vreemd.from([1, 2]); });
  const voor = rijVan(tw);
  assert.equal(verversMet(tw, 'fout-uitkomst-contract').fout.code, 'COLLECTIE_TYPE');
  assert.deepEqual(rijVan(tw), voor);
});

test('geweigerd: een basis die geen kaart is, en verboden inhoud die alleen nog in de basis staat', t => {
  const tw = tweeling(t, {}, begin());
  for (const [naam, zet] of [...VERBODEN_BASIS,
    ['een record onder de sleutel constructor', c => { c.constructor = { x: 1 }; }, 'constructor'],
    ['een record onder de sleutel __proto__', c => Object.defineProperty(c, '__proto__',
      { value: { x: 1 }, enumerable: true, writable: true, configurable: true }), '__proto__']]) {
    for (const vervolg of ['weg', 'gewijzigd']) {
      const sleutel = naam.startsWith('een record onder') ? naam.split(' ').pop() : 'vb';
      beide(tw, 'live krijgt ' + naam, w => zet(bak(w, 'proef')));
      beide(tw, 'save', w => w.db.save());
      assert.ok(rijVan(tw).tekst.includes(JSON.stringify(sleutel) + ':'), 'de basis draagt het record');
      beide(tw, 'het record ' + vervolg, w => {
        delete w.db.db.data.proef[sleutel];
        if (vervolg === 'gewijzigd') w.db.db.data.proef[sleutel === 'vb' ? 'vb' : 'schoon'] = { schoon: 1 };
      });
      const voor = rijVan(tw);
      const uit = verversMet(tw, 'fout-basis');
      assert.equal(uit.fout.code, 'COLLECTIE_TYPE', naam + ', ' + vervolg);
      assert.deepEqual(rijVan(tw), voor, 'de transactie blijft geweigerd: ' + naam + ', ' + vervolg);
      beide(tw, 'opgeruimd', w => { delete w.db.db.data.proef.vb; delete w.db.db.data.proef.schoon; });
      beide(tw, 'save', w => w.db.save());
      verversMet(tw, 'genomen');
    }
  }
  /* Een gewijzigd record van precies DEZELFDE lengte: de sleutel en de plek in
     de tekst kloppen, de inhoud niet. De basis draagt nog het verboden record,
     dus de transactie blijft geweigerd. */
  beide(tw, 'verboden record in de basis', w => { w.db.db.data.proef.vb = { constructor: 1 }; });
  beide(tw, 'save', w => w.db.save());
  beide(tw, 'even lang gewijzigd', w => { w.db.db.data.proef.vb = { constructoR: 1 }; });
  assert.equal(verversMet(tw, 'fout-basis').fout.code, 'COLLECTIE_TYPE');
  assert.ok(rijVan(tw).tekst.includes('"vb":{"constructor":1}'), 'de rij draagt nog de basis');
  beide(tw, 'opgeruimd', w => { delete w.db.db.data.proef.vb; });
  beide(tw, 'save', w => w.db.save());
  verversMet(tw, 'genomen');
  /* De fout uit de basis gaat voor de fout uit live: het gewone pad keurt de
     databaserij eerst. Het snelpad gooit daarom nooit zelf. */
  beide(tw, 'verboden record in de basis', w => { w.db.db.data.proef.vb = { constructor: 1 }; });
  beide(tw, 'save', w => w.db.save());
  beide(tw, 'en een gat in live', w => { const a = [1]; a[2] = 3; w.db.db.data.proef.vb = { schoon: 1 }; w.db.db.data.proef.gat = a; });
  assert.match(verversMet(tw, 'fout-live-contract').fout.bericht, /niet-opslagbare eigenschappen/);
  beide(tw, 'opgeruimd', w => { delete w.db.db.data.proef.vb; delete w.db.db.data.proef.gat; });
  beide(tw, 'save', w => w.db.save());
  // een basis die geen kaart is: een ander proces schreef hem, de poll nam hem over
  for (const ruw of ['[]', '[1,2]', 'null', '5', '"tekst"']) {
    const vers = tweeling(t, {}, begin());
    beide(vers, 'extern schrijft ' + ruw, w => extern(w, 'proef', { tekst: ruw }));
    beide(vers, 'poll', w => w.poll());
    beide(vers, 'live wordt weer een kaart', w => { w.db.db.data.proef = { a: { x: 1 } }; });
    assert.equal(vers.snel.deps.laatsteJson.get('proef'), ruw);
    assert.equal(verversMet(vers, 'basisvorm').fout.code, 'COLLECTIE_TYPE', ruw);
    assert.equal(rijVan(vers).tekst, ruw, 'de rij blijft staan: ' + ruw);
  }
});

test('geweigerd: een ongewijzigd record dat merge3 zou inklappen, en een uitkomst in een andere volgorde', t => {
  const dubbel = { lijst: [{ id: 'x', n: 1 }, { id: 'x', n: 2 }] }, eenEnEen = { lijst: [{ id: 1, n: 1 }, { id: '1', n: 2 }] };
  const gespiegeld = { paren: [{ a: 1, b: 2 }, { a: 2, b: 1, n: 2 }] };
  for (const [naam, rec, na] of [['dubbele id', dubbel, { lijst: [{ id: 'x', n: 2 }] }],
    ['id 1 tegen "1"', eenEnEen, { lijst: [{ id: '1', n: 2 }] }], ['a en b gespiegeld', gespiegeld, { paren: [{ a: 2, b: 1, n: 2 }] }]]) {
    const tw = tweeling(t, {}, begin({ raar: rec }));
    verversMet(tw, 'niet-vast');
    assert.deepEqual(JSON.parse(rijVan(tw).tekst).raar, na, naam + ': het gewone pad klapt in en schrijft dat');
    verversMet(tw, 'genomen');
    // als GEWIJZIGD record klapt het ook in: de uitkomst is dan niet de levende tekst
    beide(tw, 'gewijzigd record met ' + naam, w => { w.db.db.data.proef['BW-2'] = { ...kloon(rec), extra: 1 }; });
    verversMet(tw, 'andere-uitkomst');
    assert.deepEqual(JSON.parse(rijVan(tw).tekst)['BW-2'], { ...na, extra: 1 }, naam);
    verversMet(tw, 'genomen');
    // hetzelfde record NIEUW in live is voor merge3 geen samenvoeging: het landt heel in de rij ...
    beide(tw, 'nieuw record met ' + naam, w => { w.db.db.data.proef.nieuw = kloon(rec); });
    verversMet(tw, 'genomen');
    assert.deepEqual(JSON.parse(rijVan(tw).tekst).nieuw, rec, naam);
    // ... en klapt pas in bij de verversing daarna, als het in basis en live staat
    verversMet(tw, 'niet-vast');
    assert.deepEqual(JSON.parse(rijVan(tw).tekst).nieuw, na, naam);
  }
  /* Een id dat geen tekst kan worden: merge3 gooit dan zelf. Het snelpad vangt
     dat op en laat het gewone pad dezelfde fout gooien. */
  const stuk = tweeling(t, {}, begin({ raar: { lijst: [{ id: { toString: 1, valueOf: 2 } }, { id: 'b' }] } }));
  assert.equal(verversMet(stuk, 'fout-samenvoegen').fout.naam, 'TypeError');
  const tw = tweeling(t, {}, begin());
  beide(tw, 'weg en opnieuw erbij', w => { const r = kloon(R1); delete w.db.db.data.proef['BW-1']; w.db.db.data.proef['BW-1'] = r; });
  assert.deepEqual(Object.keys(tw.snel.db.db.data.proef), ['BW-2', 'BW-1']);
  verversMet(tw, 'andere-uitkomst');
  assert.deepEqual(Object.keys(tw.snel.db.db.data.proef), ['BW-1', 'BW-2'], 'het gewone pad zet de volgorde van de basis terug');
  verversMet(tw, 'genomen');
});

test('een ruwe basis (witruimte, dubbele sleutels, -0) loopt de algemene tak en wordt canoniek herschreven', t => {
  for (const ruw of [' {"a":{"n":1}}\n', '{"a":{"n":1},"a":{"n":2}}', '{"a":{"n":-0,"e":1e2}}', '{ "b" : {"x":"\\u0041"}, "a" : [1.0] }']) {
    const tw = tweeling(t, {}, begin());
    beide(tw, 'extern schrijft ruw', w => extern(w, 'proef', { tekst: ruw }));
    beide(tw, 'poll', w => w.poll());
    assert.equal(tw.snel.deps.laatsteJson.get('proef'), ruw);
    verversMet(tw, 'genomen');
    assert.equal(rijVan(tw).tekst, JSON.stringify(JSON.parse(ruw)), ruw);
    verversMet(tw, 'genomen');
    beide(tw, 'save', w => w.db.save());
  }
  // -0 in live: de tekst zegt 0, in beide paden
  const tw = tweeling(t, {}, begin());
  beide(tw, 'min nul', w => { w.db.db.data.proef['BW-1'].centen = -0; });
  verversMet(tw, 'genomen');
  assert.equal(JSON.parse(rijVan(tw).tekst)['BW-1'].centen, 0);
});

test('een rij die de poll overnam terwijl er lokaal werk openstond, neemt het gewone pad', t => {
  const tw = tweeling(t, {}, begin());
  beide(tw, 'lokaal werk', w => { w.db.db.data.proef['BW-1'].status = 'BEVESTIGD'; });
  beide(tw, 'extern schrijft', w => extern(w, 'proef', { tekst: JSON.stringify({ 'BW-1': R1, 'BW-2': R2, extern: { e: 1 } }) }));
  beide(tw, 'poll', w => w.poll());
  assert.notEqual(tw.snel.deps.laatsteJson.get('proef'), rijVan(tw).tekst, 'de cache is nog de oude basis');
  verversMet(tw, 'andere-basis');
  const na = JSON.parse(rijVan(tw).tekst);
  assert.equal(na['BW-1'].status, 'BEVESTIGD'); assert.deepEqual(na.extern, { e: 1 });
  verversMet(tw, 'genomen');
});

test('versies: dezelfde tekst onder een nieuwere versie wordt gevolgd, onder een oudere niet teruggezet', t => {
  const tw = tweeling(t, {}, begin());
  const tekst = rijVan(tw).tekst, eerst = tw.snel.deps.toegepast.get('proef');
  beide(tw, 'extern: dezelfde tekst, nieuwe versie', w => extern(w, 'proef', { tekst }));
  verversMet(tw, 'genomen');
  assert.ok(tw.snel.deps.toegepast.get('proef') > eerst, 'de bekende versie volgt de rij');
  const hoog = tw.snel.deps.toegepast.get('proef');
  beide(tw, 'extern: dezelfde tekst, oudere versie', w => extern(w, 'proef', { tekst, ver: 1 }));
  verversMet(tw, 'genomen');
  assert.equal(tw.snel.deps.toegepast.get('proef'), hoog, 'een oudere rij zet de cache niet terug');
});

test('duurzaam: de vlag naar de duurzame wikkel is die van het gewone pad', t => {
  const tw = tweeling(t, { versleuteld: true }, begin());
  const tik = () => (stand(tw.snel, 'proef').meta.find(m => m[0] === '_duurzaam') || [0, null])[1];
  beide(tw, 'nieuw record', w => { w.db.db.data.proef.n1 = { a: 1 }; });
  verversMet(tw, 'genomen', { duurzaam: true });
  assert.equal(tik(), null, 'een schrijvende commit is zelf de barrière: geen losse tik');
  verversMet(tw, 'genomen', { duurzaam: true });
  assert.equal(tik(), 1, 'zonder schrijfactie zet de wikkel de fysieke barrière');
  verversMet(tw, 'genomen', { duurzaam: true });
  assert.equal(tik(), 0);
  assert.equal(stand(tw.snel, 'proef').synchroon, stand(tw.traag, 'proef').synchroon);
});

test('voorcheck: na het snelpad kijkt de volgende save de collectie weer exact na', t => {
  const tw = tweeling(t, { kleineVoorcheck: true }, { proefKaart: JSON.stringify({ a: { tekst: 'x'.repeat(200), n: 1 } }) });
  tw.k = 'proefKaart';
  beide(tw, 'aanraken', w => { w.db.db.data.proefKaart.a.n = 2; });
  beide(tw, 'save', w => w.db.save());
  assert.equal(stand(tw.snel, 'proefKaart').voorcheck, true, 'de voorcheck zou deze collectie nu overslaan');
  verversMet(tw, 'genomen');
  assert.equal(stand(tw.snel, 'proefKaart').voorcheck, false, 'de verversing vergeet de maten');
  beide(tw, 'wijziging op zijn plaats', w => { w.db.db.data.proefKaart.a.n = 3; });
  beide(tw, 'save', w => w.db.save());
  assert.equal(JSON.parse(rijVan(tw).tekst).a.n, 3, 'de wijziging staat in de rij');
});

test('een schrijffout in het snelpad rolt de transactie terug, net als in het gewone pad', t => {
  const tw = tweeling(t, {}, begin());
  beide(tw, 'trekker op de rij', w => w.deps.verbinding().exec(
    "CREATE TRIGGER stuk BEFORE UPDATE ON kv WHEN NEW.key='proef' BEGIN SELECT RAISE(ABORT,'schijf vol'); END"));
  beide(tw, 'nieuw record', w => { w.db.db.data.proef.n1 = { a: 1 }; });
  const voor = rijVan(tw), meta = stand(tw.snel, 'proef').meta;
  const uit = verversMet(tw, 'genomen');
  assert.match(uit.fout.bericht, /schijf vol/);
  assert.deepEqual(rijVan(tw), voor); assert.deepEqual(stand(tw.snel, 'proef').meta, meta, 'ook de versieteller is teruggerold');
  beide(tw, 'trekker weg', w => w.deps.verbinding().exec('DROP TRIGGER stuk'));
  verversMet(tw, 'genomen', { duurzaam: true });
  assert.equal(JSON.parse(rijVan(tw).tekst).n1.a, 1);
});

/* ---------- staten die de echte opslag niet kan maken ----------
   De bewijzen van het snelpad leunen nergens op "dit komt niet voor". Deze
   toetsen zetten de poort daarom op een nagemaakte opslag in een staat die
   load(), save() en poll() nooit achterlaten, en vergelijken ook dan. */
function nagemaakt(rijen, maakData, { laatste, toegepast: bekend } = {}) {
  const fabriek = require('../server/db/collectie-sqlite'), snelpad = require('../server/db/collectie-snelpad');
  const maak = () => {
    const kv = new DatabaseSync(':memory:');
    kv.exec('CREATE TABLE kv(key TEXT PRIMARY KEY,val TEXT,ver INTEGER,deleted INTEGER DEFAULT 0); ' +
      "CREATE TABLE meta(k TEXT PRIMARY KEY,v INTEGER); INSERT INTO meta VALUES('ver',9)");
    for (const [k, [tekst, ver]] of Object.entries(rijen)) kv.prepare('INSERT INTO kv VALUES(?,?,?,0)').run(k, tekst, ver);
    const echt = { bump: kv.prepare("UPDATE meta SET v=v+1 WHERE k='ver'"), huidig: kv.prepare("SELECT v FROM meta WHERE k='ver'"),
      lees: kv.prepare('SELECT val,ver,deleted FROM kv WHERE key=?'),
      up: kv.prepare('INSERT INTO kv VALUES(?,?,?,0) ON CONFLICT(key) DO UPDATE SET val=excluded.val,ver=excluded.ver,deleted=0') };
    /* De volgorde van elke aanraking van de database: de beslissing van het
       snelpad hoort BINNEN de schrijftransactie te lezen en voor de eerste
       schrijfactie te vallen. */
    const volgorde = [];
    const s = Object.fromEntries(Object.entries(echt).map(([naam, st]) => [naam, {
      get: (...a) => { volgorde.push(naam); return st.get(...a); }, run: (...a) => { volgorde.push(naam); return st.run(...a); } }]));
    const poort = { exec: sql => { volgorde.push(sql); return kv.exec(sql); } };
    const db = { data: maakData(), writable: true }, logboek = [];
    const laatsteJson = new Map(Object.entries(laatste || Object.fromEntries(Object.entries(rijen).map(([k, [tekst]]) => [k, tekst]))));
    const toegepast = new Map(Object.entries(bekend || Object.fromEntries(Object.entries(rijen).map(([k, [, ver]]) => [k, ver]))));
    const bewerk = fabriek({ db, verbinding: () => poort, statements: () => s, uitStore: x => x, naarStore: x => x, laatsteJson,
      toegepast, voorcheck: { vergeet: k => logboek.push('voorcheck ' + k) }, mutaties: { vergeet: k => logboek.push('tracker ' + k) },
      bevestigWal: () => true });
    return { bewerk, volgorde, zie: () => ({ rijen: kv.prepare('SELECT * FROM kv ORDER BY key').all().map(r => ({ ...r })),
      meta: kv.prepare('SELECT * FROM meta').all().map(r => ({ ...r })),
      laatsteJson: [...laatsteJson], toegepast: [...toegepast], data: alsTekst(db.data), eigen: Object.keys(db.data), logboek }) };
  };
  const traag = maak(), snel = maak(), voor = snelpad.meting();
  const a = doe(() => traag.bewerk({ k: 'kaart' }, () => {})), b = doe(() => snel.bewerk({ k: 'kaart' }, snelpad.ALLEEN_VERVERSEN));
  assert.deepEqual({ ...b, ...snel.zie() }, { ...a, ...traag.zie() });
  const na = snelpad.meting(), telling = {};
  if (na.genomen !== voor.genomen) telling.genomen = na.genomen - voor.genomen;
  for (const [reden, n] of Object.entries(na.geweigerd)) if (n !== (voor.geweigerd[reden] || 0)) telling[reden] = n - (voor.geweigerd[reden] || 0);
  return { ...a, ...traag.zie(), telling, volgorde: snel.volgorde, volgordeTraag: traag.volgorde };
}

test('nagemaakte staten: een basistekst die geen JSON is, een versie zonder getal en een geërfde levende waarde', () => {
  // De cache draagt dezelfde kapotte tekst als de rij; alleen het gewone pad mag daarover oordelen.
  for (const kapot of ['X"a":{"x":1}}', 'X}', '{"a":{"x":1}},"b":{"y":2}}', '{"a":{"x":1}]']) {
    const uit = nagemaakt({ k: [kapot, 3] }, () => ({ k: { a: { x: 1 } } }));
    assert.equal(uit.fout.naam, 'SyntaxError', kapot);
    assert.deepEqual(uit.telling, { 'fout-basis': 1 }, kapot);
  }
  // Records zonder komma ertussen: elk record klopt met live, maar de tekst is geen JSON.
  let uit = nagemaakt({ k: ['{"a":{"x":1}"b":{"y":2}}', 3] }, () => ({ k: { a: { x: 1 }, b: { y: 2 } } }));
  assert.equal(uit.fout.naam, 'SyntaxError'); assert.deepEqual(uit.telling, { 'fout-basis': 1 });
  // Een rij zonder versienummer: de cache mag dan geen versie 0 of null gaan dragen.
  uit = nagemaakt({ k: ['{"a":{"x":1}}', null] }, () => ({ k: { a: { x: 1 } } }), { toegepast: {} });
  assert.deepEqual(uit.telling, { genomen: 1 });
  assert.deepEqual(uit.toegepast, []); assert.deepEqual(uit.logboek, ['voorcheck k']);
  assert.deepEqual(uit.volgorde, ['BEGIN IMMEDIATE', 'lees', 'COMMIT'], 'dezelfde tekst: gelezen binnen de transactie, niets geschreven');
  // Een levende waarde die niet eigen is maar geërfd: het gewone pad ruimt hem op, het snelpad blijft eraf.
  uit = nagemaakt({ k: ['{"a":{"x":1}}', 3] }, () => Object.create({ k: { a: { x: 1 } } }));
  assert.deepEqual(uit.telling, { 'geen-live': 1 });
  assert.deepEqual(uit.eigen, []);
  assert.deepEqual(uit.volgorde.slice(0, 3), ['BEGIN IMMEDIATE', 'lees', 'lees'], 'geweigerd: het gewone pad leest verder in DEZELFDE transactie');
  assert.equal(uit.volgorde.filter(x => x === 'BEGIN IMMEDIATE').length, 1);
  // En de gewone gevallen lopen ook op de nagemaakte opslag gelijk.
  uit = nagemaakt({ k: ['{"a":{"x":1}}', 3] }, () => ({ k: { a: { x: 1 }, b: { y: 2 } } }));
  assert.deepEqual(uit.telling, { genomen: 1 });
  assert.deepEqual(uit.rijen, [{ key: 'k', val: '{"a":{"x":1},"b":{"y":2}}', ver: 10, deleted: 0 }]);
  assert.deepEqual(uit.toegepast, [['k', 10]]);
  /* Genomen: de beslissing leest NA BEGIN IMMEDIATE en voor de eerste
     schrijfactie, en de aanrakingen zijn letterlijk die van het gewone pad. */
  assert.deepEqual(uit.volgorde, ['BEGIN IMMEDIATE', 'lees', 'bump', 'huidig', 'up', 'COMMIT']);
  assert.deepEqual(uit.volgordeTraag, uit.volgorde);
});

/* ====================== 4. na de tegenlezing ======================
   De tegenlezing vond twee plekken waar het snelpad slaagde en het gewone pad
   weigert, en vier gaten in deze toets zelf. Elk heeft hieronder een eigen
   toets; elke toets is met een mutatie van de code bewezen. */

/* Alleen wat op schijf en in de cache staat. Anders dan stand() leest deze
   waarneming de levende wereld niet terug: bij een diep record of een tellende
   toJSON zou de waarneming zelf de proef worden. */
function schijf(w, k) {
  const kv = w.deps.verbinding(), r = kv.prepare('SELECT key, val, ver, deleted FROM kv WHERE key=?').get(k);
  return { rij: r ? { key: r.key, ver: r.ver, deleted: r.deleted, tekst: r.val == null ? null : w.deps.uitStore(r.val) } : null,
    meta: kv.prepare('SELECT k, v FROM meta ORDER BY k').all().map(m => [m.k, m.v]),
    laatsteJson: w.deps.laatsteJson.get(k), toegepast: w.deps.toegepast.get(k) };
}

/* DEZELFDE TEKST IS NIET DEZELFDE WAARDE. JSON.parse maakt van 1e999 het getal
   Infinity, en JSON.stringify maakt daar weer null van. Een basisrij met zo'n
   getal heeft dus letterlijk de tekst van een levend record met null op die
   plek. Het gewone pad keurt de HELE ontlede basis en weigert de transactie;
   het snelpad keurde alleen de basisrecords die live anders had, noemde dit
   record ongewijzigd en schreef de rij zonder fout over. */
const NIET_EINDIG = [
  ['een veld in een record', '{"BW-1":{"id":"BW-1","centen":1e999,"status":"AANGEMAAKT"},"BW-2":{"id":"BW-2","centen":5}}',
    d => { d.proef['BW-1'].centen = null; }],
  ['een negatief getal', '{"BW-1":{"id":"BW-1","centen":-1e999},"BW-2":{"id":"BW-2","centen":5}}', d => { d.proef['BW-1'].centen = null; }],
  ['het record zelf', '{"BW-1":1e999,"BW-2":{"id":"BW-2","centen":5}}', d => { d.proef['BW-1'] = null; }],
  ['diep in een lijst', '{"BW-1":{"id":"BW-1","regels":[{"id":"r1","bedragen":[1,1E400]}]},"BW-2":{"id":"BW-2","centen":5}}',
    d => { d.proef['BW-1'].regels[0].bedragen[1] = null; }],
  ['een lange mantisse zonder exponent', '{"BW-1":{"n":' + '9'.repeat(400) + '},"BW-2":{"id":"BW-2","centen":5}}', d => { d.proef['BW-1'].n = null; }],
  ['de hele collectie door een JSON-rondreis', '{"BW-1":{"id":"BW-1","centen":1e999},"BW-2":{"id":"BW-2","centen":5}}',
    d => { d.proef = kloon(d.proef); }],
  ['een rondreis en daarna een nieuwe betaling', '{"BW-1":{"id":"BW-1","centen":1e999},"BW-2":{"id":"BW-2","centen":5}}',
    d => { d.proef = kloon(d.proef); d.proef['BW-3'] = { id: 'BW-3', centen: 7 }; }]
];

test('geweigerd: een basisrij met een niet-eindig getal blijft geweigerd, ook als live op die plek null draagt', t => {
  NIET_EINDIG.forEach(([naam, tekst, zet], i) => {
    const tw = tweeling(t, { versleuteld: i % 3 === 2 }, { proef: tekst });
    assert.equal(tw.snel.deps.laatsteJson.get('proef'), tekst, 'de cache draagt de ruwe rijtekst: ' + naam);
    beide(tw, 'live krijgt null waar de basis Infinity leest', w => zet(w.db.db.data));
    const voor = schijf(tw.snel, 'proef');
    const uit = verversMet(tw, 'fout-basis', i % 2 ? { duurzaam: true } : undefined);
    assert.equal(uit.fout.code, 'COLLECTIE_TYPE', naam);
    assert.match(uit.fout.bericht, /niet-opslagbare inhoud/, naam);
    assert.deepEqual(schijf(tw.snel, 'proef'), voor, 'rij, versie en cache zijn onaangeroerd: ' + naam);
    assert.equal(voor.rij.tekst, tekst, naam);
    /* Pas de gewone save schrijft de rij canoniek; daarna is de basis schoon
       en mag het snelpad weer. */
    beide(tw, 'save', w => w.db.save());
    assert.ok(!rijVan(tw).tekst.includes('999') && !rijVan(tw).tekst.includes('E400'), 'de save schreef canonieke tekst: ' + naam);
    verversMet(tw, 'genomen');
    tw.sluit();
  });
  /* De tegenproeven. Houdt live zelf nog Infinity (zo laadt de rij), dan weigert
     de keuring van live; en is het record ook elders gewijzigd, dan zag de oude
     keuring van gewijzigde basisrecords het al. */
  for (const [naam, zet, verwacht] of [['live houdt Infinity', () => {}, 'fout-live-contract'],
    ['het record is ook elders gewijzigd', d => { d.proef['BW-1'].centen = null; d.proef['BW-1'].status = 'X'; }, 'fout-basis']]) {
    const tw = tweeling(t, {}, { proef: NIET_EINDIG[0][1] });
    beide(tw, naam, w => zet(w.db.db.data));
    assert.equal(verversMet(tw, verwacht).fout.code, 'COLLECTIE_TYPE', naam);
    tw.sluit();
  }
});

test('elke schrijfwijze van een getal in de basis: alleen wat geen eindig getal oplevert, weigert', t => {
  for (const [getal, eindig] of [['1e999', false], ['-1e999', false], ['1E400', false], ['-1E+400', false], ['9'.repeat(400), false],
    ['1e308', true], ['1e-400', true], ['-0', true], ['-0.0', true], ['0e0', true], ['1.0', true], ['1e2', true],
    ['123456789012345678901234567890', true], ['0.1e1', true]]) {
    const tekst = '{"R":{"n":' + getal + ',"lijst":[' + getal + ']},"S":{"x":1}}';
    const tw = tweeling(t, {}, { proef: tekst });
    beide(tw, 'live door een JSON-rondreis', w => { w.db.db.data.proef = kloon(w.db.db.data.proef); });
    const uit = verversMet(tw, eindig ? 'genomen' : 'fout-basis');
    assert.equal(uit.fout ? uit.fout.code : null, eindig ? null : 'COLLECTIE_TYPE', getal);
    assert.equal(rijVan(tw).tekst, eindig ? JSON.stringify(JSON.parse(tekst)) : tekst, getal);
    tw.sluit();
  }
});

/* DE DIEPTEGRENS. Voor een ongewijzigd record liep het snelpad alleen de
   wandelaar mergeVast, en die kost per laag minder stapel dan merge3. Er was
   dus een dieptevenster waarin het gewone pad met een RangeError stopt en niets
   schrijft, terwijl het snelpad slaagde en de rij schreef. De wandelaar zegt
   nu dieper dan zijn grens altijd nee, zodat merge3 daar zelf beslist. */
const keten = (n, vorm) => {
  let o = { blad: 1 };
  for (let i = 0; i < n; i++) o = vorm === 'kaart' ? { a: o } : [{ id: 1, o }];
  return o;
};

test('mergeVast zegt dieper dan zijn grens altijd nee, in elke tak, ook waar merge3 de tekst behoudt', () => {
  const { mergeVast } = require('../server/db/collectie-snelpad'), { merge3 } = require('../server/db/merge');
  const echt = v => JSON.stringify(merge3(v, kloon(v), v)) === JSON.stringify(v);
  /* Een kaart telt een laag per stap, een keybare lijst twee (de lijst en haar
     item). De grens is 64 lagen onder het record. */
  for (const [vorm, n, verwacht] of [['kaart', 0, true], ['kaart', 63, true], ['kaart', 64, true], ['kaart', 65, false],
    ['kaart', 66, false], ['kaart', 1000, false], ['keybaar', 31, true], ['keybaar', 32, true], ['keybaar', 33, false], ['keybaar', 500, false]]) {
    const v = keten(n, vorm);
    assert.equal(mergeVast(v), verwacht, vorm + ' ' + n);
    assert.equal(echt(v), true, 'merge3 zelf behoudt de tekst: ' + vorm + ' ' + n);
  }
  // Gemengd: de lagen van beide takken tellen samen op.
  assert.equal(mergeVast({ lijst: [{ id: 1, o: keten(61, 'kaart') }] }), true);
  assert.equal(mergeVast({ lijst: [{ id: 1, o: keten(62, 'kaart') }] }), false);
  // Een niet-keybare lijst wordt niet betreden, hoe diep zij ook is: merge3 betreedt haar ook niet.
  let lijst = [1];
  for (let i = 0; i < 500; i++) lijst = [lijst];
  assert.equal(mergeVast({ lijst }), true);
  // De grens geldt de diepte, niet de breedte.
  assert.equal(mergeVast(Object.fromEntries(Array.from({ length: 500 }, (_, i) => ['k' + i, { a: { b: [{ id: i }] } }]))), true);
});

test('diepte: een ongewijzigd record dieper dan de grens loopt het gewone pad, ook waar merge3 de stapel uitput', t => {
  const R3 = { id: 'BW-3', centen: 700, status: 'AANGEMAAKT' };
  // Ondiep: de hele waarneming van de tweeling, en precies op de grens.
  for (const [vorm, n, verwacht] of [['kaart', 64, 'genomen'], ['kaart', 65, 'niet-vast'], ['keybaar', 32, 'genomen'],
    ['keybaar', 33, 'niet-vast'], ['kaart', 300, 'niet-vast']]) {
    const tw = tweeling(t, {}, begin({ diep: keten(n, vorm) }));
    beide(tw, 'nieuw record', w => { w.db.db.data.proef['BW-3'] = kloon(R3); });
    assert.equal(verversMet(tw, verwacht).fout, undefined, vorm + ' ' + n);
    assert.deepEqual(Object.keys(JSON.parse(rijVan(tw).tekst)), ['BW-1', 'BW-2', 'diep', 'BW-3'], vorm + ' ' + n);
    verversMet(tw, verwacht);
    beide(tw, 'save', w => w.db.save());
    tw.sluit();
  }
  /* Diep: hier put merge3 in het gewone pad de stapel uit (op deze machine
     vanaf ruim 2.000 lagen), terwijl keuring en wandelaar nog slagen. Waar die
     grens precies ligt hangt van de stapel af; wat vaststaat is dat het snelpad
     niet genomen wordt en dat beide werelden dezelfde fout en dezelfde schijf
     overhouden. Zonder de dieptegrens nam het snelpad deze verversingen en
     schreef het de rij. */
  const uitkomsten = [];
  for (const [vorm, n] of [['kaart', 2500], ['kaart', 3000], ['kaart', 4000], ['keybaar', 1500], ['keybaar', 2000]]) {
    const tw = tweeling(t, {}, { proef: JSON.stringify({ 'BW-1': R1, diep: keten(n, vorm) }) });
    const uit = {};
    const telling = geteld(tw, () => {
      for (const [w, rol] of [[tw.traag, 'traag'], [tw.snel, 'snel']]) {
        w.db.db.data.proef['BW-3'] = kloon(R3);
        const voor = schijf(w, 'proef');
        uit[rol] = { ...doe(() => ververs('proef')(w, rol)), ...schijf(w, 'proef') };
        const sleutels = Object.keys(JSON.parse(uit[rol].rij.tekst));
        if (uit[rol].fout) {
          assert.equal(uit[rol].fout.naam, 'RangeError', vorm + ' ' + n + ', ' + rol + ': ' + uit[rol].fout.bericht);
          assert.deepEqual({ rij: uit[rol].rij, meta: uit[rol].meta }, { rij: voor.rij, meta: voor.meta }, 'een fout schrijft niets: ' + rol);
        } else assert.deepEqual(sleutels, ['BW-1', 'diep', 'BW-3'], vorm + ' ' + n + ', ' + rol);
      }
    });
    assert.equal(telling.genomen, undefined, 'dieper dan de grens wordt het snelpad nooit genomen: ' + vorm + ' ' + n + ' ' + JSON.stringify(telling));
    assert.equal(Object.values(telling).reduce((a, b) => a + b, 0), 1, 'precies een weigering: ' + JSON.stringify(telling));
    assert.deepEqual(uit.snel, uit.traag, 'dezelfde fout en dezelfde schijf: ' + vorm + ' ' + n);
    uitkomsten.push(vorm + ' ' + n + ': ' + (uit.traag.fout ? uit.traag.fout.naam : 'geslaagd') + ' (' + Object.keys(telling)[0] + ')');
    tw.sluit();
  }
  t.diagnostic('diepe records, gewoon pad en snelpad gelijk: ' + uitkomsten.join('; '));
});

/* DE GRENS VAN DE BELOFTE. De keuring laat een lijst door waarvan het
   prototype een toJSON draagt (zij kijkt niet naar het prototype van een
   lijst). Zolang die toJSON zuiver is, blijven de werelden gelijk. Telt hij
   zijn eigen aanroepen, dan is elk verschil in het AANTAL serialisaties
   zichtbaar: het gewone pad serialiseert de levende waarde twee keer per
   verversing (voor de samenvoeging en bij de publicatie), het snelpad een keer.
   Dat verschil is niet weg te nemen zonder de tweede serialisatie terug te
   zetten, en het gewone pad is het daar met zichzelf oneens (rijtekst en
   publicatiebasis verschillen). De plek om het te dichten is de keuring in
   server/db/collectie-contract.js: een lijst met een vreemd prototype weigeren.
   Tot dan pint deze toets de grens: wat op schijf landt is ook dan gelijk, en
   het aantal is precies een tegen twee. */
test('grens van de belofte: een zuivere toJSON blijft gelijk, een tellende toont een serialisatie minder', t => {
  const tel = { traag: 0, snel: 0 };
  const zetLijst = uitvoer => (w, rol) => {
    class Lijst extends Array { toJSON() { tel[rol]++; return uitvoer(rol); } }
    w.db.db.data.proef.raar = { id: 'raar', lijst: Lijst.from([0]) };
  };
  let tw = tweeling(t, {}, begin());
  beide(tw, 'een lijst met een zuivere toJSON', zetLijst(() => ['vast']));
  verversMet(tw, 'genomen');
  assert.deepEqual(JSON.parse(rijVan(tw).tekst).raar, { id: 'raar', lijst: ['vast'] });
  verversMet(tw, 'genomen', { duurzaam: true });
  beide(tw, 'save', w => w.db.save());
  beide(tw, 'nieuw record ernaast', w => { w.db.db.data.proef['BW-3'] = kloon(R1); });
  verversMet(tw, 'genomen');
  beide(tw, 'saveDuurzaam', w => w.db.saveDuurzaam());
  tw.sluit();

  tw = tweeling(t, {}, begin());
  const uit = {};
  for (const [w, rol] of [[tw.traag, 'traag'], [tw.snel, 'snel']]) {
    zetLijst(r => [tel[r]])(w, rol);
    tel[rol] = 0;
    const antwoord = doe(() => ververs('proef')(w, rol));
    uit[rol] = { antwoord, aanroepen: tel[rol], ...schijf(w, 'proef') };
  }
  assert.deepEqual(tw.snel.snelpad.meting(), { genomen: 1, geweigerd: {} });
  assert.deepEqual({ ...uit.snel, aanroepen: 0 }, { ...uit.traag, aanroepen: 0 }, 'antwoord, rij, versie en cache zijn gelijk');
  assert.deepEqual(JSON.parse(uit.snel.rij.tekst).raar, { id: 'raar', lijst: [1] }, 'de rij draagt de EERSTE serialisatie, in beide paden');
  assert.deepEqual([uit.traag.aanroepen, uit.snel.aanroepen], [2, 1], 'het gewone pad serialiseert twee keer, het snelpad een keer');
  tw.sluit();
});

/* DOORGEVALLEN NA DE SERIALISATIE. Weigert het snelpad pas nadat het de
   levende waarde keurde en serialiseerde, dan neemt het gewone pad oordeel en
   tekst over (`doorval`). Een tellende toJSON en een Proxy met een tellende
   ownKeys-val zien dan letterlijk wat ze zonder snelpad zien: dezelfde
   aanroepen in dezelfde volgorde, en de rij uit de eerste serialisatie. Zonder
   die overname serialiseerde en keurde een doorgevallen verversing een keer
   meer en droeg de rij de tweede serialisatie. Twee weigeringen die pas
   na de serialisatie vallen: een uitkomst in een andere volgorde, en een
   ongewijzigd record dat merge3 zou inklappen. En twee die daar gooien, bij
   een basis die deugt: een toJSON die een verboden sleutel teruggeeft
   (fout-uitkomst-contract), en een id zonder aanroepbare toString in een
   ongewijzigd record (fout-samenvoegen). Ook dan neemt het gewone pad
   keuring en tekst over, en gooit het dezelfde fout na dezelfde aanroepen;
   de rij blijft staan. */
test('grens van de belofte, doorgevallen: het gewone pad neemt keuring en tekst over, de aanroepen zijn gelijk', t => {
  const dubbel = { lijst: [{ id: 'x', n: 1 }, { id: 'x', n: 2 }] };
  const gek = { lijst: [{ id: { toString: 1, valueOf: 2 } }, { id: 'z' }] }, verboden = () => ({ constructor: 'uit toJSON' });
  for (const [reden, rijen, vooraan, uitvoer, fout] of [['andere-uitkomst', begin(), true], ['niet-vast', begin({ dubbel }), false],
    ['fout-uitkomst-contract', begin(), false, verboden, { naam: 'Error', code: 'COLLECTIE_TYPE' }],
    ['fout-samenvoegen', begin({ gek }), false, undefined, { naam: 'TypeError', code: undefined }]]) {
    const tw = tweeling(t, {}, rijen), spoor = { traag: [], snel: [] }, uit = {};
    for (const [w, rol] of [[tw.traag, 'traag'], [tw.snel, 'snel']]) {
      let n = 0;
      class Lijst extends Array { toJSON() { spoor[rol].push('toJSON'); return uitvoer ? uitvoer() : [++n]; } }
      const p = new Proxy({ a: 1 }, { ownKeys(doel) { spoor[rol].push('ownKeys'); return Reflect.ownKeys(doel); } });
      const raar = { id: 'raar', lijst: Lijst.from([0]), p };
      if (vooraan) w.db.db.data.proef = { raar, ...kloon(w.db.db.data.proef) };
      else w.db.db.data.proef.raar = raar;
      spoor[rol].length = 0; n = 0;
      const antwoord = doe(() => ververs('proef')(w, rol));
      uit[rol] = { antwoord, spoor: spoor[rol].join(' '), ...schijf(w, 'proef') };
    }
    assert.deepEqual(tw.snel.snelpad.meting(), { genomen: 0, geweigerd: { [reden]: 1 } }, reden);
    assert.equal(tw.traag.snelpad.meting().genomen, 0);
    assert.deepEqual(uit.snel, uit.traag, reden + ': antwoord, rij, versie, cache en de volgorde van de aanroepen zijn gelijk');
    if (fout) {
      const { naam, code } = uit.traag.antwoord.fout || {};
      assert.deepEqual({ naam, code }, fout, reden + ': het gewone pad gooit');
      assert.equal(uit.traag.spoor, 'ownKeys toJSON ownKeys', reden + ': een keer gekeurd en geserialiseerd, in beide paden');
      assert.equal(uit.snel.rij.tekst, rijen.proef, reden + ': de rij blijft staan');
      tw.sluit();
      continue;
    }
    assert.deepEqual(JSON.parse(uit.snel.rij.tekst).raar, { id: 'raar', lijst: [1], p: { a: 1 } }, reden + ': de rij draagt de EERSTE serialisatie');
    // de waarneming zelf is niet leeg: het gewone pad keurt (ownKeys) en serialiseert (toJSON, ownKeys) eerst
    assert.ok(uit.traag.spoor.startsWith('ownKeys toJSON ownKeys'), reden + ': ' + uit.traag.spoor);
    t.diagnostic(reden + ': ' + uit.traag.spoor);
    tw.sluit();
  }
});

/* GEEN TEKST. De keuring laat een levende collectie door waarvan de
   serialisatie undefined geeft: een Proxy over een gewone kaart met een
   get-val die alleen 'toJSON' zelf teruggeeft (eigen sleutels en
   descriptors zijn die van het doel), of een toJSON die ERBIJ hangt aan
   Object.prototype en alleen voor deze collectie undefined geeft. Het gewone
   pad maakte daar een lege liveVoor van, en de verversing schreef de rij
   leeg ('{}', een nieuwe versie), met en zonder snelpad. Nu gooien beide
   paden COLLECTIE_TYPE en blijft de rij staan. Het snelpad valt door op de
   uitkomst (fout-uitkomst-contract) en het gewone pad neemt die over uit
   `doorval`: de collectie is in beide paden een keer gekeurd en een keer
   geserialiseerd. */
test('grens van de belofte, geen tekst: een levende collectie zonder tekstserialisatie gooit in beide paden, en de rij blijft staan', t => {
  for (const vorm of ['proxy-get', 'object-prototype']) {
    const tw = tweeling(t, {}, begin()), spoor = { traag: [], snel: [] }, uit = {};
    for (const [w, rol] of [[tw.traag, 'traag'], [tw.snel, 'snel']]) {
      const doel = kloon(w.db.db.data.proef), voor = schijf(w, 'proef');
      w.db.db.data.proef = vorm === 'object-prototype' ? doel : new Proxy(doel, {
        ownKeys(d) { spoor[rol].push('ownKeys'); return Reflect.ownKeys(d); },
        get(d, s, r) { if (s !== 'toJSON') return Reflect.get(d, s, r); spoor[rol].push('toJSON'); return () => undefined; } });
      spoor[rol].length = 0;
      if (vorm === 'object-prototype') Object.defineProperty(Object.prototype, 'toJSON', { configurable: true, writable: true,
        value: function () { if (this !== doel) return this; spoor[rol].push('toJSON'); return undefined; } });
      let antwoord;
      try { antwoord = doe(() => ververs('proef')(w, rol)); } finally { delete Object.prototype.toJSON; }
      uit[rol] = { antwoord, spoor: spoor[rol].join(' '), ...schijf(w, 'proef') };
      assert.deepEqual(schijf(w, 'proef'), voor, vorm + ', ' + rol + ': rij, versie en cache blijven staan');
    }
    assert.deepEqual(tw.snel.snelpad.meting(), { genomen: 0, geweigerd: { 'fout-uitkomst-contract': 1 } }, vorm);
    assert.equal(tw.traag.snelpad.meting().genomen, 0);
    assert.deepEqual(uit.traag.antwoord.fout, { naam: 'Error', code: 'COLLECTIE_TYPE', bericht: 'De collectie proef is niet als tekst te bewaren.' }, vorm);
    assert.equal(uit.traag.spoor, vorm === 'proxy-get' ? 'ownKeys toJSON' : 'toJSON', vorm + ': een keer gekeurd en geserialiseerd');
    assert.deepEqual(uit.snel, uit.traag, vorm + ': fout, spoor, rij, versie en cache zijn gelijk');
    assert.deepEqual(stand(tw.snel, 'proef'), stand(tw.traag, 'proef'), vorm + ': en de rest van de staat ook');
    tw.sluit();
  }
});

/* DE BENOEMDE UITZONDERING: DE BASIS ZELF ZAKT. Het gewone pad ontleedt en
   keurt de databaserij voor het de levende waarde aanraakt, en gooit daar.
   Het snelpad heeft de levende waarde dan al aangeraakt voor het bij de basis
   kwam. Dat is het enige verschil: fout, rij, versie, cache en de rest van de
   staat zijn gelijk. Vier weigeringen komen hier uit. Bij drie is de levende
   waarde een keer gekeurd (ownKeys) en geserialiseerd (toJSON, ownKeys): een
   basis met verboden inhoud (fout-basis), een basis die geen kaart is
   (basisvorm), en dezelfde verboden basis terwijl ook de uitkomst al zakte,
   omdat de toJSON een verboden sleutel teruggeeft (fout-uitkomst-contract).
   De vierde, fout-live-contract, raakt haar tot waar het snelpad zelf gooit:
   staat het verboden record ook live, na `raar`, dan keurde het alleen raar
   (ownKeys); gooit de toJSON, dan keurde het (ownKeys) en kwam de
   serialisatie tot die toJSON.
   EN DE EENMALIGE FOUT, de laatste twee rijen, bij een basis die wel deugt.
   Gooit de toJSON of de ownKeys-val alleen de eerste keer, dan gooit hij in
   het snelpad (fout-live-contract), en het gewone pad keurt en serialiseert
   haar zelf: de uitkomst van die tweede keer telt. Zonder snelpad gooit de
   verversing en blijft de rij staan; met snelpad slaagt ze en draagt een
   nieuwe versie de tekst van die tweede keer. Het snelpad raakte de waarde
   tot waar ze gooide, net als het gewone pad zonder snelpad; daarna keurt
   het gewone pad haar en serialiseert het haar twee keer (ownKeys, toJSON
   ownKeys, toJSON ownKeys). */
test('grens van de belofte, de uitzondering: haalt de basis de keuring niet, dan raakte alleen het snelpad de levende waarde; gooit die alleen de eerste keer, dan telt de tweede keer', t => {
  const verboden = ookLive => () => {
    const tw = tweeling(t, {}, begin());
    beide(tw, 'verboden record in live', w => { w.db.db.data.proef.vb = { constructor: 1 }; });
    beide(tw, 'save', w => w.db.save());
    if (!ookLive) beide(tw, 'het record weer weg', w => { delete w.db.db.data.proef.vb; });
    assert.ok(rijVan(tw).tekst.includes('"vb":{"constructor":1}'), 'de basis draagt het verboden record');
    return tw;
  };
  const geenKaart = () => {
    const tw = tweeling(t, {}, begin());
    beide(tw, 'extern schrijft een lijst', w => extern(w, 'proef', { tekst: '[]' }));
    beide(tw, 'poll', w => w.poll());
    beide(tw, 'live wordt weer een kaart', w => { w.db.db.data.proef = { a: { x: 1 } }; });
    return tw;
  };
  const vers = () => tweeling(t, {}, begin());
  const GOOI = Symbol('toJSON gooit'), heel = 'ownKeys toJSON ownKeys';
  for (const [reden, maak, uitvoer, snelSpoor, vooraan, eenmalig] of [['fout-basis', verboden(false), [0], heel],
    ['basisvorm', geenKaart, [0], heel], ['fout-uitkomst-contract', verboden(false), { constructor: 'uit toJSON' }, heel],
    ['fout-live-contract', verboden(true), [0], 'ownKeys', true], ['fout-live-contract', verboden(false), GOOI, 'ownKeys toJSON'],
    ['fout-live-contract', vers, [0], 'ownKeys toJSON', false, 'toJSON'], ['fout-live-contract', vers, [0], 'ownKeys', false, 'ownKeys']]) {
    const tw = maak(), spoor = { traag: [], snel: [] }, uit = {};
    for (const [w, rol] of [[tw.traag, 'traag'], [tw.snel, 'snel']]) {
      let eenmaal = false;
      const val = naam => {
        spoor[rol].push(naam);
        if (naam === eenmalig && eenmaal) { eenmaal = false; throw new Error(naam + ' gooit de eerste keer'); }
      };
      class Lijst extends Array {
        toJSON() { val('toJSON'); if (uitvoer === GOOI) throw new Error('toJSON gooit'); return uitvoer; }
      }
      const p = new Proxy({ a: 1 }, { ownKeys(doel) { val('ownKeys'); return Reflect.ownKeys(doel); } });
      const raar = { id: 'raar', lijst: Lijst.from([0]), p };
      if (vooraan) w.db.db.data.proef = { raar, ...kloon(w.db.db.data.proef) };
      else w.db.db.data.proef.raar = raar;
      spoor[rol].length = 0; eenmaal = true;
      const antwoord = doe(() => ververs('proef')(w, rol));
      uit[rol] = { antwoord, spoor: spoor[rol].join(' '), ...schijf(w, 'proef') };
    }
    const geval = reden + ' (' + snelSpoor + (eenmalig ? ', ' + eenmalig + ' gooit alleen de eerste keer' : '') + ')';
    assert.deepEqual(tw.snel.snelpad.meting(), { genomen: 0, geweigerd: { [reden]: 1 } }, geval);
    assert.equal(tw.traag.snelpad.meting().genomen, 0);
    if (eenmalig) {
      assert.deepEqual([uit.traag.antwoord.fout, uit.snel.antwoord.fout], [{ naam: 'Error', code: undefined, bericht: eenmalig + ' gooit de eerste keer' }, undefined],
        geval + ': zonder snelpad gooit de verversing, met snelpad slaagt ze');
      assert.deepEqual([uit.traag.spoor, uit.snel.spoor], [snelSpoor, snelSpoor + ' ownKeys toJSON ownKeys toJSON ownKeys'],
        geval + ': het snelpad raakte haar tot waar ze gooide, daarna keurde en serialiseerde het gewone pad haar zelf');
      assert.equal(uit.traag.rij.tekst, begin().proef, geval + ': zonder snelpad blijft de rij staan');
      assert.deepEqual([uit.snel.rij.ver, JSON.parse(uit.snel.rij.tekst).raar], [uit.traag.rij.ver + 1, { id: 'raar', lijst: [0], p: { a: 1 } }],
        geval + ': met snelpad draagt een nieuwe versie de tekst van de tweede keer');
      tw.sluit();
      continue;
    }
    assert.equal(uit.traag.antwoord.fout.code, 'COLLECTIE_TYPE', geval);
    assert.deepEqual([uit.traag.spoor, uit.snel.spoor], ['', snelSpoor],
      geval + ': het gewone pad gooit op de basis voor het de levende waarde aanraakt, alleen het snelpad raakte haar');
    assert.deepEqual({ ...uit.snel, spoor: '' }, { ...uit.traag, spoor: '' }, geval + ': fout, rij, versie en cache zijn gelijk');
    const sa = stand(tw.traag, 'proef'), sb = stand(tw.snel, 'proef');
    assert.deepEqual(sb, sa, geval + ': en de rest van de staat ook');
    tw.sluit();
  }
});

/* EEN COMMIT DIE FAALT. De snelle tak heeft een eigen COMMIT en een eigen
   publicatie. Faalt die COMMIT, dan hoort de fout door te gaan (ook naar de
   duurzame wikkel), hoort er niets gepubliceerd te zijn, en hoort de cache niet
   voor te lopen op de schijf: anders slaat een latere save het record over. */
test('een COMMIT die faalt in de snelle tak: dezelfde fout, dezelfde schijf en dezelfde cache als het gewone pad', t => {
  for (const vastgelegd of [false, true]) for (const opties of [undefined, { duurzaam: true }]) {
    const naam = (vastgelegd ? 'na' : 'voor') + ' het vastleggen' + (opties ? ', duurzaam' : '');
    const tw = tweeling(t, {}, begin());
    beide(tw, 'nieuw record', w => { w.db.db.data.proef['BW-3'] = kloon(R1); });
    const voor = schijf(tw.snel, 'proef');
    let uit;
    const telling = geteld(tw, () => {
      uit = beide(tw, 'ververs met een COMMIT die faalt ' + naam, (w, rol) => {
        const kv = w.deps.verbinding(), echt = kv.exec;
        kv.exec = function (sql) {
          if (sql !== 'COMMIT') return echt.call(kv, sql);
          kv.exec = echt;
          if (vastgelegd) echt.call(kv, sql);
          throw new Error('schijf vol bij COMMIT');
        };
        try { return ververs('proef', opties)(w, rol); } finally { kv.exec = echt; }
      });
    });
    assert.deepEqual(telling, { genomen: 1 }, 'het snelpad was gekozen toen de COMMIT faalde: ' + naam);
    assert.match(uit.fout.bericht, /schijf vol bij COMMIT/, 'de fout gaat door, ook langs de duurzame wikkel: ' + naam);
    const na = schijf(tw.snel, 'proef');
    assert.deepEqual({ laatsteJson: na.laatsteJson, toegepast: na.toegepast }, { laatsteJson: voor.laatsteJson, toegepast: voor.toegepast },
      'er is niets gepubliceerd: de cache is die van voor de verversing (' + naam + ')');
    if (vastgelegd) {
      assert.deepEqual(Object.keys(JSON.parse(na.rij.tekst)), ['BW-1', 'BW-2', 'BW-3'], 'de echte COMMIT staat op schijf');
      assert.ok(na.rij.ver > voor.rij.ver);
      // de rij loopt nu voor op de cache: de volgende verversing bewijst niets en loopt het gewone pad
      verversMet(tw, 'andere-basis');
    } else {
      assert.deepEqual({ rij: na.rij, meta: na.meta }, { rij: voor.rij, meta: voor.meta }, 'teruggerold: rij en versieteller van voor de verversing');
      // de gewone save moet het record nog schrijven: een cache die voorloopt zou het overslaan
      beide(tw, 'save', w => w.db.save());
    }
    assert.deepEqual(Object.keys(JSON.parse(rijVan(tw).tekst)), ['BW-1', 'BW-2', 'BW-3'], 'het record staat daarna in de rij: ' + naam);
    verversMet(tw, 'genomen', opties);
    beide(tw, 'saveDuurzaam', w => w.db.saveDuurzaam());
    tw.sluit();
  }
});

/* IDENTITEIT. Wie een record vasthoudt (maak() geeft het terug aan de
   betaalketen) moet na de verversing nog hetzelfde object in handen hebben als
   db.data. Publiceert het snelpad een kloon, dan raakt die verwijzing los en
   bereikt een latere wijziging de schijf niet meer. */
test('identiteit: na het snelpad is de levende collectie hetzelfde object en bereikt een vastgehouden record de schijf', t => {
  for (const k of ['proef', 'betaalWaarheid']) {
    const tw = tweeling(t, {}, { [k]: JSON.stringify({ 'BW-1': R1, 'BW-2': R2 }) });
    tw.k = k;
    const ruw = {}, collectie = {}, bestaand = {};
    beide(tw, 'een record via een eigen verwijzing', (w, rol) => {
      ruw[rol] = { id: 'BW-R', centen: 5, status: 'AANGEMAAKT', gebeurtenissen: [{ nr: 1 }] };
      w.db.db.data[k]['BW-R'] = ruw[rol];
      collectie[rol] = w.db.db.data[k]; bestaand[rol] = w.db.db.data[k]['BW-1'];
    });
    verversMet(tw, 'genomen');
    for (const [w, rol] of [[tw.traag, 'traag'], [tw.snel, 'snel']]) {
      assert.equal(w.db.db.data[k], collectie[rol], 'dezelfde levende collectie na de verversing: ' + rol);
      assert.equal(w.db.db.data[k]['BW-1'], bestaand[rol], 'hetzelfde bestaande record: ' + rol);
    }
    beide(tw, 'wijziging langs de eigen verwijzing en langs het bestaande record', (w, rol) => {
      ruw[rol].status = 'BETAALD'; ruw[rol].gebeurtenissen.push({ nr: 2 });
      bestaand[rol].status = 'BEVESTIGD';
    });
    beide(tw, 'save', w => w.db.save());
    const rij = JSON.parse(rijVan(tw, k).tekst);
    assert.equal(rij['BW-R'].status, 'BETAALD', 'de wijziging langs de vastgehouden verwijzing staat in de rij (' + k + ')');
    assert.equal(rij['BW-R'].gebeurtenissen.length, 2); assert.equal(rij['BW-1'].status, 'BEVESTIGD');
    verversMet(tw, 'genomen');
    beide(tw, 'nog een wijziging langs de eigen verwijzing', (w, rol) => { ruw[rol].centen = 6; });
    verversMet(tw, 'genomen', { duurzaam: true });
    assert.equal(JSON.parse(rijVan(tw, k).tekst)['BW-R'].centen, 6, 'ook de verversing zelf schrijft wat langs de verwijzing veranderde');
    tw.sluit();
  }
});

/* KILL -9 OP DE COMMIT VAN HET SNELPAD. De bestaande crashproeven lopen nooit
   door een SCHRIJVENDE snelpad-commit (gemeten: geen enkele). Deze proef doet
   dat wel, in een eigen proces dat zichzelf doodt voor of na de echte COMMIT,
   gewoon en duurzaam, en vergelijkt de schijf na een herstart met die van het
   gewone pad. */
function killproef(pad, moment, duurzaam) {
  const { spawnSync } = require('node:child_process');
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-snelpad-kill-'));
  try {
    const K1 = { id: 'BW-1', actor: 'acc:1', centen: 1001, valuta: 'eur', status: 'AANGEMAAKT', gebeurtenissen: [{ nr: 1, soort: 'AANGEMAAKT', zegel: 'z1' }] };
    maakSjabloon(map, { betaalWaarheid: JSON.stringify({ 'BW-1': K1, 'BW-2': { ...K1, id: 'BW-2', centen: 1002 } }), betaalWaarheidMeldingen: '{}' });
    const env = { ...process.env, RTG_STORE: 'sqlite', RTG_DATA_DIR: map, NODE_ENV: 'test', NODE_NO_WARNINGS: '1', DATABASE_URL: '', PG_URL: '',
      RTG_ENC_KEY: '', RTG_ROL: '', KILL_UIT: path.join(map, 'kill.json') };
    const kind = spawnSync(process.execPath, [path.join(__dirname, 'lib', 'collectie-snelpad-killkind.js'), pad, moment, duurzaam],
      { env, encoding: 'utf8', timeout: 60000 });
    assert.equal(kind.signal, 'SIGKILL', 'het kind stierf op de COMMIT: ' + kind.status + ' ' + kind.stdout + kind.stderr);
    const melding = JSON.parse(fs.readFileSync(path.join(map, 'kill.json'), 'utf8'));
    // de herstart: een verse modulegraaf opent de opslag en laadt haar
    const w = laadWereld(map);
    try {
      const kv = w.deps.verbinding(), rij = kv.prepare("SELECT val, ver, deleted FROM kv WHERE key='betaalWaarheid'").get();
      return { melding, na: { rij: JSON.parse(w.deps.uitStore(rij.val)), ver: rij.ver, deleted: rij.deleted,
        meta: kv.prepare("SELECT v FROM meta WHERE k='ver'").get().v, ram: kloon(w.db.db.data.betaalWaarheid),
        integriteit: kv.prepare('PRAGMA integrity_check').get().integrity_check } };
    } finally { try { w.deps.verbinding().close(); } catch (e) { /* al dicht */ } }
  } finally { fs.rmSync(map, { recursive: true, force: true }); }
}

for (const moment of ['voor-commit', 'na-commit']) for (const duurzaam of ['nee', 'ja']) {
  test('kill -9 ' + moment + ', duurzaam ' + duurzaam + ': snelpad en gewoon pad laten dezelfde schijf achter', () => {
    const snel = killproef('snel', moment, duurzaam), traag = killproef('traag', moment, duurzaam);
    assert.deepEqual([snel.melding.genomen, snel.melding.geweigerd], [1, {}], 'het kind nam het snelpad, en het schreef');
    assert.deepEqual([traag.melding.genomen, traag.melding.geweigerd], [0, {}], 'het andere kind liep het gewone pad');
    assert.deepEqual(snel.na, traag.na, 'de schijf en de herladen wereld na de herstart');
    assert.equal(snel.melding.bijCommit, traag.melding.bijCommit, 'dezelfde synchronisatiestand op de COMMIT');
    assert.equal(snel.melding.staand, traag.melding.staand);
    /* FULL (2) alleen als de aanroeper duurzaamheid vroeg; anders de staande
       stand van de opslag. Het snelpad mag de duurzame commit niet verzwakken. */
    if (duurzaam === 'ja') assert.equal(snel.melding.bijCommit, 2, 'PRAGMA synchronous=FULL op de duurzame COMMIT');
    else assert.equal(snel.melding.bijCommit, snel.melding.staand, 'zonder duurzaamheidsvraag de staande stand');
    assert.ok(snel.melding.staand < 2, 'de staande stand is niet zelf al FULL: ' + snel.melding.staand);
    assert.equal(snel.na.integriteit, 'ok');
    assert.deepEqual(snel.na.ram, snel.na.rij, 'de herladen wereld is de rij');
    if (moment === 'voor-commit') {
      assert.deepEqual(Object.keys(snel.na.rij), ['BW-1', 'BW-2'], 'voor de COMMIT is niets vastgelegd');
      assert.equal(snel.na.rij['BW-1'].status, 'AANGEMAAKT');
      assert.deepEqual([snel.na.ver, snel.na.meta], [2, 3], 'ook rijversie en versieteller zijn die van voor de verversing');
    } else {
      assert.deepEqual(Object.keys(snel.na.rij), ['BW-1', 'BW-2', 'BW-3'], 'de commit overleeft kill -9');
      assert.equal(snel.na.rij['BW-1'].status, 'BEVESTIGD');
      assert.deepEqual([snel.na.ver, snel.na.meta], [4, 4], 'precies een nieuwe versie');
    }
  });
}
