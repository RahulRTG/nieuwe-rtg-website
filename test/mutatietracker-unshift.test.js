/* Unshift in een slag (server/db/mutatietracker-slag.js), differentieel.

   Twee tweelingen uit hetzelfde zaad in EEN bewaakte wortel (de tracker kent
   er maar een actieve). Kant A roept p.unshift(...) aan en krijgt dus de
   nieuwe weg. Kant B haalt de functie op zoals de oude get-val dat deed
   (oudeGet hieronder) en roept die op de proxy aan: dat is precies de oude
   weg langs de vallen, ook bij een eigen 'unshift', een subklasse, een
   gepatcht prototype of een vreemde Proxy als target.

   Na elke stap moeten gelijk zijn: de opslagtekst, de ruwe staat (diep en met
   gaten), op welke plekken in de ruwe staat een proxy staat, de uitkomst of
   foutklasse, de vuile collecties in snapshot(), en per collectie de eerste
   voorLengte en de laatste naLengte die een waarnemer zag. Daarnaast wordt de
   ROUTE vastgepind: waar de voorwaarden gelden meldt kant A precies een keer,
   en anders even vaak als kant B. Zonder die tweede eis zou een slag die nooit
   snel loopt hier ook slagen.

   Daarnaast vaste gevallen die de reeksen niet maken. Drie staan tegen
   dezelfde oude weg: een index-setter die zelf in de collectie schrijft, en
   een vreemde en een ingetrokken Proxy als element. Een pint dat een proxy
   van een eerdere bewaak() niets meldt bij de wereld van nu. En twee pinnen
   een open grens uit de kop van mutatietracker-slag.js: een spreiding van
   50.000 argumenten slaagt (waar de grens ligt, is hier niet getoetst), en
   de opgehaalde functie heeft length 0.

   Draai: node --test test/mutatietracker-unshift.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { isProxy } = require('node:util').types;

process.env.RTG_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-unshift-'));
const tracker = require('../server/db/mutatietracker');
const ORIG = Array.prototype.unshift;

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

/* Per kant een logboek: getters, gepatchte functies en vreemde vallen
   schrijven erin wie ze aanriep. Tijdens het vergelijken staat het uit. */
let kant = null;
const logboek = { A: [], B: [] };
const log = (...x) => { if (kant) logboek[kant].push(x.join(' ')); };
const kreegAccessor = new WeakSet();

const rij = r => {
  const s = geheel(r, 8);
  if (s === 0) return geheel(r, 100);
  if (s === 1) return 'tekst' + geheel(r, 9);
  if (s === 2) return null;
  return { id: 'r' + geheel(r, 1e6), bedrag: geheel(r, 1000), sub: { t: geheel(r, 9) } };
};
function lijst(r, gaten) {
  const a = Array.from({ length: geheel(r, 7) }, () => rij(r));
  if (gaten) for (let i = 0; i < a.length; i++) if (r() < 0.3) delete a[i];
  if (gaten && r() < 0.5) a.length += 1 + geheel(r, 2);
  return a;
}
class Sub extends Array {}
class SubMetGetter extends Array {}
Object.defineProperty(SubMetGetter.prototype, '1', {
  configurable: true,
  get() { log('protogetter', isProxy(this)); return isProxy(this) ? 'via-proxy' : 'ruw'; },
  set(v) { Object.defineProperty(this, '1', { value: v, writable: true, enumerable: true, configurable: true }); }
});
const eigenUnshift = function (...a) { log('eigen', isProxy(this)); return ORIG.apply(this, a); };
function vanKlasse(K, a) { const s = new K(); for (const k of Object.keys(a)) s[k] = a[k]; s.length = a.length; return s; }
const vreemd = a => new Proxy(a, {
  get(t, k, ontvanger) { log('vreemd-get', String(k), ontvanger === t ? 'doel' : isProxy(ontvanger)); return Reflect.get(t, k, ontvanger); },
  getOwnPropertyDescriptor(t, k) { log('vreemd-gopd', String(k)); return Reflect.getOwnPropertyDescriptor(t, k); }
});

/* De vormen. `bouw` maakt de ruwe collectie; `arr` wijst de array aan
   (direct, of de berichten in een kaart zoals rtmail); `opzet` draait als
   eerste stap op beide kanten door de proxy. */
const direct = { arr: c => c };
const VORMEN = [
  { naam: 'lijst', bouw: r => lijst(r, false), ...direct },
  { naam: 'kaart', bouw: r => ({ berichten: lijst(r, r() < 0.5), meta: { n: 1 } }), arr: c => c.berichten },
  { naam: 'gaten', bouw: r => lijst(r, true), ...direct },
  { naam: 'proxyrijen', bouw: r => lijst(r, false), ...direct, opzet: (s) => { s.zet(s.arr().slice()); } },
  { naam: 'bevroren', bouw: r => Object.freeze(lijst(r, r() < 0.5)), ...direct },
  { naam: 'verzegeld', bouw: r => Object.seal(lijst(r, false)), ...direct },
  { naam: 'onuitbreidbaar', bouw: r => Object.preventExtensions(lijst(r, r() < 0.5)), ...direct },
  { naam: 'lengteVast', bouw: r => Object.defineProperty(lijst(r, false), 'length', { writable: false }), ...direct },
  { naam: 'indexVast', bouw: r => { const a = lijst(r, false); a.push('x', 'y'); return a; }, ...direct,
    opzet: (s, r) => Object.defineProperty(s.arr(), String(geheel(r, 2)),
      { value: 'vast', writable: false, enumerable: true, configurable: r() < 0.5 }) },
  { naam: 'accessor', bouw: r => { const a = lijst(r, false); a.push('x', 'y'); return a; }, ...direct,
    opzet: (s, r) => {
      const k = String(geheel(r, 2));
      kreegAccessor.add(s.ruw());
      Object.defineProperty(s.arr(), k, { enumerable: true, configurable: true,
        get() { log('getter', isProxy(this)); return isProxy(this) ? 'via-proxy' : 'ruw'; },
        ...(r() < 0.7 && { set(v) { Object.defineProperty(this, k, { value: v, writable: true, enumerable: true, configurable: true }); } }) });
    } },
  { naam: 'subklasse', bouw: r => vanKlasse(Sub, lijst(r, r() < 0.5)), ...direct },
  { naam: 'subklasseGetter', bouw: r => { const a = lijst(r, false); a.length = Math.max(a.length, 3); delete a[1]; return vanKlasse(SubMetGetter, a); }, ...direct },
  { naam: 'eigenOrigineel', bouw: r => lijst(r, false), ...direct,
    opzet: s => Object.defineProperty(s.arr(), 'unshift', { value: ORIG }) },
  { naam: 'eigenFunctie', bouw: r => lijst(r, false), ...direct,
    opzet: s => { s.arr().unshift = eigenUnshift; } },
  { naam: 'gepatcht', bouw: r => lijst(r, r() < 0.5), ...direct, gepatcht: true,
    opzet: s => {
      s.voorafSnel = s.kant === 'A' && haalSnel(s.ruw(), s.arr()); s.voorafProxy = s.arr();
      s.vooraf = s.kant === 'A' ? s.arr().unshift : oudeGet(s.ruw(), s.arr());
    } },
  { naam: 'vreemdeTarget', bouw: r => vreemd(lijst(r, r() < 0.5)), ...direct },
  /* Een gewoon object dat via de proxy Array.prototype als prototype kreeg:
     unshift werkt er generiek op, maar het is geen array, en een index voorbij
     'length' mag er bestaan. Dat bewijst de array-eis. Alleen de proxy van
     voor de wissel blijft bewaakt (volg() wikkelt hem daarna niet meer), dus
     die houdt de kant vast. */
  { naam: 'objectAlsArray', bouw: r => {
    const a = lijst(r, false), o = Object.assign({}, a);
    if (r() < 0.7) o.length = a.length;
    if (r() < 0.5) Object.defineProperty(o, String(a.length), { value: 'buiten', writable: false, enumerable: true, configurable: true });
    return o;
  }, ...direct, opzet: s => { s.vast = s.arr(); Object.setPrototypeOf(s.vast, Array.prototype); } }
];

/* Wat de oude get-val voor 'unshift' teruggaf: Reflect.get op de target met de
   proxy als ontvanger, en daarna de invariantcontrole van de taal op die target
   (bij een vreemde Proxy als target is ook die zichtbaar). */
const oudeGet = (doel, ontvanger) => Reflect.get(new Proxy(doel, { get: Reflect.get }), 'unshift', ontvanger);
/* Leest wat de implementatie zou moeten kiezen, onafhankelijk opgeschreven. */
function snelMag(a) {
  if (Object.getPrototypeOf(a) !== Array.prototype || !Object.isExtensible(a) || kreegAccessor.has(a)) return false;
  if (!Object.getOwnPropertyDescriptor(a, 'length').writable) return false;
  for (let i = 0; i < a.length; i++) if (isProxy(a[i])) return false;
  return true;
}
const haalSnel = (a, p) => !isProxy(a) && Array.isArray(a) && !Object.hasOwn(a, 'unshift') && Reflect.get(a, 'unshift', p) === ORIG;

function proxyPlekken(v, pad = '$', uit = [], diep = 0) {
  if (!v || typeof v !== 'object' || diep > 6) return uit;
  if (isProxy(v)) uit.push(pad);
  for (const k of Object.keys(v)) proxyPlekken(v[k], pad + '.' + k, uit, diep + 1);
  return uit;
}
const uitkomst = fn => { try { const w = fn(); return { w: typeof w === 'number' ? w : tracker.serialiseerVoorOpslag(w) }; } catch (e) { return { fout: e.constructor.name }; } };

function maakArgs(r, n) {
  return Array.from({ length: n }, () => {
    const s = geheel(r, 7);
    if (s === 0) return { soort: 'extra', j: geheel(r, 4) };
    if (s === 1) return { soort: 'extraSub', j: geheel(r, 4) };
    if (s === 2) return { soort: 'eigen', j: geheel(r, 6) };
    if (s === 3) return { soort: 'vers', v: { id: 'v' + geheel(r, 1e6), sub: { t: 1 } } };
    if (s === 4) return { soort: 'vers', v: [geheel(r, 9), { x: 1 }] };
    if (s === 5) return { soort: 'vers', v: undefined };
    return { soort: 'vers', v: rij(r) };
  });
}
function maakWaar(recept, s, p) {
  return recept.map(x => x.soort === 'extra' ? p.extra[x.j]
    : x.soort === 'extraSub' ? (p.extra[x.j] && p.extra[x.j].sub)
      : x.soort === 'eigen' ? s.arr()[x.j] : (x.v && typeof x.v === 'object' ? structuredClone(x.v) : x.v));
}

const feiten = [];
tracker.voegWaarnemerToe(f => feiten.push(f));
function feitenVan(prefix) {
  const uit = {};
  for (const f of feiten) {
    if (!f.collectie.startsWith(prefix)) continue;
    const k = f.collectie.slice(prefix.length), o = uit[k];
    if (o) { o.n++; o.naar = f.naLengte; } else uit[k] = { n: 1, van: f.voorLengte, naar: f.naLengte };
  }
  return uit;
}

const dekking = {};
function reeks(nr) {
  const vorm = VORMEN[nr % VORMEN.length];
  const r = rng(0x5eed + nr * 7919);
  const zaad = geheel(r, 2 ** 31);
  const extra = Array.from({ length: 4 }, (_, i) => ({ id: 'x' + i, sub: { t: i } }));
  const ruw = { n: vorm.bouw(rng(zaad)), o: vorm.bouw(rng(zaad)), n2: lijst(rng(zaad + 1), false), o2: lijst(rng(zaad + 1), false), extra };
  const p = tracker.bewaak(ruw);
  const kanten = ['A', 'B'].map(k => {
    const c = k === 'A' ? 'n' : 'o';
    const s = { kant: k, c, vast: null, ruw: () => vorm.arr(ruw[c]), ander: () => p[c + '2'],
      zet: v => { s.vast = null; if (vorm.arr === direct.arr) p[c] = v; else p[c].berichten = v; } };
    s.arr = () => s.vast || vorm.arr(p[c]);
    return s;
  });
  const oorspronkelijk = kanten[0].ruw();
  const stappen = 4 + geheel(r, 6);
  for (let st = 0; st < stappen; st++) {
    const keuze = st === 0 && vorm.opzet ? 'opzet' : ['unshift', 'unshift', 'unshift', 'vreemd', 'push', 'splice', 'lengte', 'gat', 'herpubliceer'][geheel(r, 9)];
    const zr = geheel(r, 2 ** 31);
    const recept = maakArgs(rng(zr), geheel(rng(zr + 1), 6));
    const getal = geheel(r, 8), getal2 = geheel(r, 3);
    const gepatcht = vorm.gepatcht && keuze === 'unshift' && r() < 0.7;
    const vooraf = vorm.gepatcht && keuze === 'unshift' && r() < 0.5;
    tracker.bevestig(tracker.snapshot());
    feiten.length = 0; logboek.A.length = 0; logboek.B.length = 0;
    const uit = {}, verwacht = {};
    for (const s of kanten) {
      kant = null;
      verwacht[s.kant] = keuze !== 'unshift' ? false : vooraf
        ? s.voorafSnel && s.arr() === s.voorafProxy && snelMag(s.ruw())
        : !gepatcht && haalSnel(s.ruw(), s.arr()) && snelMag(s.ruw());
      kant = s.kant;
      const args = maakWaar(recept, s, p);
      const voor = feiten.length;
      if (gepatcht) Array.prototype.unshift = function (...a) { log('gepatcht', isProxy(this)); return ORIG.apply(this, a); };
      try {
        uit[s.kant] = uitkomst(() => {
          const a = s.arr();
          switch (keuze) {
            case 'opzet': return vorm.opzet(s, rng(zr));
            case 'unshift':
              if (vooraf) return s.vooraf.apply(a, args);
              return s.kant === 'A' ? a.unshift(...args) : Reflect.apply(oudeGet(s.ruw(), a), a, args);
            case 'vreemd':
              return Reflect.apply(s.kant === 'A' ? a.unshift : oudeGet(s.ruw(), a), s.ander(), args);
            case 'push': return a.push(...args.slice(0, 3));
            case 'splice': return a.splice(getal % Math.max(1, a.length + 1), getal2, ...args.slice(0, 3));
            case 'lengte': a.length = Math.max(0, a.length + getal2 - 1); return a.length;
            case 'gat': return delete a[getal % Math.max(1, a.length)];
            case 'herpubliceer': s.zet(getal % 2 ? a.slice() : a.filter(() => true)); return 0;
          }
        });
      } finally { Array.prototype.unshift = ORIG; }
      s.feiten = feiten.slice(voor);
    }
    kant = null;
    const wat = `reeks ${nr} (${vorm.naam}) stap ${st} ${keuze}`;
    assert.deepEqual(uit.A, uit.B, wat + ': uitkomst');
    assert.deepEqual(logboek.A, logboek.B, wat + ': logboek');
    assert.equal(tracker.serialiseerVoorOpslag(p.n, 'n'), tracker.serialiseerVoorOpslag(p.o, 'o'), wat + ': opslagtekst');
    assert.equal(tracker.serialiseerVoorOpslag(p.n2), tracker.serialiseerVoorOpslag(p.o2), wat + ': opslagtekst ontvanger');
    assert.deepStrictEqual(ruw.n, ruw.o, wat + ': ruwe staat');
    assert.deepStrictEqual(ruw.n2, ruw.o2, wat + ': ruwe staat ontvanger');
    assert.deepEqual(proxyPlekken(ruw.n), proxyPlekken(ruw.o), wat + ': proxies in de ruwe staat');
    assert.deepEqual(proxyPlekken(ruw.n2), proxyPlekken(ruw.o2), wat + ': proxies in de ontvanger');
    const vuil = tracker.snapshot().map(x => x.collectie);
    assert.deepEqual(vuil.filter(c => c[0] === 'n').map(c => c.slice(1)).sort(),
      vuil.filter(c => c[0] === 'o').map(c => c.slice(1)).sort(), wat + ': vuile collecties');
    const fa = feitenVan('n'), fb = feitenVan('o');
    for (const k of new Set([...Object.keys(fa), ...Object.keys(fb)])) {
      assert.ok(fa[k] && fb[k], wat + ': melding voor ' + k + ' aan een kant');
      assert.deepEqual([fa[k].van, fa[k].naar], [fb[k].van, fb[k].naar], wat + ': eerste voor, laatste na ' + k);
    }
    if (keuze === 'unshift') {
      const d = dekking[vorm.naam] || (dekking[vorm.naam] = { snel: 0, oud: 0, snelFout: 0, oudFout: 0, snelOorspronkelijk: 0 });
      d[(verwacht.A ? 'snel' : 'oud') + (uit.A.fout ? 'Fout' : '')]++;
      if (verwacht.A && kanten[0].ruw() === oorspronkelijk) d.snelOorspronkelijk++;
    }
    if (verwacht.A) assert.equal(kanten[0].feiten.filter(f => f.collectie === 'n').length, 1, wat + ': de slag meldt precies een keer');
    else for (const k of Object.keys(fa)) assert.equal(fa[k].n, fb[k].n, wat + ': zonder slag dezelfde weg voor ' + k);
  }
}

test('unshift in een slag is niet te onderscheiden van de oude weg, over 10.000 reeksen', () => {
  for (let nr = 0; nr < 10000; nr++) reeks(nr);
  /* De reeksen raken echt beide wegen, en ook de gevallen waar het om gaat:
     een slag die halverwege faalt, en de oude weg die faalt voor hij meldt. */
  const tel = (namen, veld) => namen.reduce((n, v) => n + ((dekking[v] || {})[veld] || 0), 0);
  for (const v of VORMEN) assert.ok(dekking[v.naam] && dekking[v.naam].oud + dekking[v.naam].oudFout > 0, v.naam + ' kreeg geen oude weg');
  for (const v of ['lijst', 'kaart', 'gaten', 'proxyrijen', 'indexVast', 'accessor', 'gepatcht'])
    assert.ok(dekking[v].snel > 20, v + ' kreeg te weinig slagen');
  assert.ok(dekking.indexVast.snelFout > 20, 'een slag die halverwege faalt');
  assert.ok(tel(['bevroren', 'onuitbreidbaar', 'lengteVast', 'verzegeld'], 'oudFout') > 100, 'een oude weg die faalt');
  assert.equal(tel(['bevroren', 'verzegeld', 'onuitbreidbaar', 'lengteVast', 'subklasse', 'subklasseGetter',
    'eigenOrigineel', 'eigenFunctie', 'vreemdeTarget', 'objectAlsArray'], 'snelOorspronkelijk'), 0);
  assert.equal(Array.prototype.unshift, ORIG, 'het prototype staat weer zoals het was');
});

test('de slag liep echt: een gewone lijst meldt een keer en bewaart ruwe rijen', () => {
  const ruw = { lijst: [{ id: 1 }, { id: 2 }, 3], kaart: { berichten: [{ id: 'b' }] }, extra: [{ id: 'x' }] };
  const p = tracker.bewaak(ruw);
  tracker.bevestig(tracker.snapshot());
  feiten.length = 0;
  assert.equal(p.lijst.unshift(p.extra[0], p.kaart.berichten[0], { id: 0 }), 6);
  assert.deepEqual(feiten, [{ collectie: 'lijst', voorLengte: 3, naLengte: 6 }]);
  assert.equal(ruw.lijst[0], ruw.extra[0], 'een proxy van een andere rij landt ruw');
  assert.equal(ruw.lijst[1], ruw.kaart.berichten[0]);
  assert.deepEqual(proxyPlekken(ruw), []);
  feiten.length = 0;
  p.kaart.berichten.unshift({ id: 'c' });
  assert.deepEqual(feiten, [{ collectie: 'kaart', voorLengte: 1, naLengte: 1 }]);
  assert.deepEqual(tracker.snapshot().map(x => x.collectie).sort(), ['kaart', 'lijst']);
  assert.equal(tracker.serialiseerVoorOpslag(p.lijst), '[{"id":"x"},{"id":"b"},{"id":0},{"id":1},{"id":2},3]');
  assert.equal(p.lijst.unshift, p.lijst.unshift, 'een vervanger per proxy');
  assert.notEqual(p.lijst.unshift, ORIG);
  assert.deepEqual([p.lijst.unshift.length, ORIG.length], [0, 1], 'open grens (d): length 0, het origineel heeft 1');
  assert.equal(p.lijst.push, Array.prototype.push, 'andere methoden blijven wat ze waren');
});

/* Vaste tweeling: unshift('n') op ruw.n langs de nieuwe weg (kant A) en op
   ruw.o langs de oude weg (kant B, via oudeGet), in een wortel. Geeft per
   kant de uitkomst, het logboek en de feiten (aantal, eerste voorLengte,
   laatste naLengte), en de vuile collecties. */
function vast(ruw, opzet) {
  const p = tracker.bewaak(ruw);
  if (opzet) for (const c of ['n', 'o']) opzet(p, c);
  tracker.bevestig(tracker.snapshot());
  feiten.length = 0; logboek.A.length = 0; logboek.B.length = 0;
  const uit = {};
  for (const [k, c] of [['A', 'n'], ['B', 'o']]) {
    kant = k;
    try { uit[k] = uitkomst(() => k === 'A' ? p[c].unshift('n') : Reflect.apply(oudeGet(ruw[c], p[c]), p[c], ['n'])); }
    finally { kant = null; }
  }
  return { A: { uit: uit.A, log: logboek.A.slice(), feiten: feitenVan('n')[''] },
    B: { uit: uit.B, log: logboek.B.slice(), feiten: feitenVan('o')[''] },
    vuil: tracker.snapshot().map(x => x.collectie).sort() };
}

test('een index-setter die zelf in de collectie schrijft, loopt de oude weg: evenveel feiten, eerste voorLengte 3, laatste naLengte 4', () => {
  const ruw = { n: ['a', 'b', 'c'], o: ['a', 'b', 'c'] };
  const r = vast(ruw, (p, c) => {
    let eens = false;
    Object.defineProperty(p[c], '1', { configurable: true, enumerable: true,
      set(v) {
        Object.defineProperty(this, '1', { value: v, writable: true, enumerable: true, configurable: true });
        if (!eens) { eens = true; p[c].push('z'); }
      } });
  });
  assert.deepEqual(r.A, r.B);
  /* Zonder de markering liep kant A in een slag en meldde de push van de
     setter eerst: drie feiten, eerste voorLengte 4. */
  assert.deepEqual(r.A, { uit: { w: 4 }, log: [], feiten: { n: 7, van: 3, naar: 4 } });
  assert.deepEqual(r.vuil, ['n', 'o']);
  assert.deepStrictEqual(ruw.n, ruw.o);
  assert.deepStrictEqual(ruw.n, ['n', 'a', undefined, 'c']);
});

test('een vreemde of een ingetrokken Proxy als element loopt de oude weg: dezelfde vallen, dezelfde fout', () => {
  const vreemdElement = () => new Proxy({ id: 7 }, {
    get(t, k, o) { log('element-get', String(k)); return Reflect.get(t, k, o); },
    getPrototypeOf(t) { log('element-proto'); return Reflect.getPrototypeOf(t); } });
  const ruw = { n: [vreemdElement()], o: [vreemdElement()] }, eerst = [ruw.n[0], ruw.o[0]];
  const r = vast(ruw);
  assert.deepEqual(r.A, r.B);
  /* De get-val van de tracker vraagt het prototype twee keer en leest het
     merk NIET_VOLGEN; in een slag liep er geen val en was er een feit. */
  assert.deepEqual(r.A, { uit: { w: 2 }, feiten: { n: 3, van: 1, naar: 2 },
    log: ['element-proto', 'element-proto', 'element-get Symbol(rtg.db.nietVolgen)'] });
  assert.deepEqual([ruw.n[0], ruw.o[0], ruw.n[1] === eerst[0], ruw.o[1] === eerst[1]], ['n', 'n', true, true]);

  const dood = () => { const { proxy, revoke } = Proxy.revocable({ id: 9 }, {}); revoke(); return proxy; };
  const ruw2 = { n: [dood()], o: [dood()] };
  const r2 = vast(ruw2);
  assert.deepEqual(r2.A, r2.B);
  /* De get-val gooit bij het eerste element; in een slag slaagde de unshift. */
  assert.deepEqual(r2.A, { uit: { fout: 'TypeError' }, log: [], feiten: undefined });
  assert.deepEqual(r2.vuil, []);
  assert.deepEqual([ruw2.n.length, ruw2.o.length], [1, 1]);
});

test('een proxy van een eerdere bewaak() die pas daarna unshift leest, meldt niets en maakt niets vuil', () => {
  const r1 = { c: [1, 2] }, oud = tracker.bewaak(r1).c;
  tracker.bewaak({ c: [3] });
  feiten.length = 0;
  assert.equal(oud.unshift(0), 3);
  assert.deepEqual(r1.c, [0, 1, 2], 'de oude wereld zelf verandert wel');
  assert.deepEqual(feiten, []);
  assert.deepEqual(tracker.snapshot(), []);
});

test('een spreiding van 50.000 argumenten slaagt op de snelle weg en op de terugval', () => {
  const args = Array.from({ length: 50000 }, (_, i) => i);
  const ruw = { snel: [{ id: 1 }], terug: [{ id: 1 }] };
  const p = tracker.bewaak(ruw);
  ruw.terug.push(p.terug[0]);   // een trackerproxy als element: de terugval
  tracker.bevestig(tracker.snapshot());
  feiten.length = 0;
  assert.equal(p.snel.unshift(...args), 50001);
  assert.deepEqual(feiten, [{ collectie: 'snel', voorLengte: 1, naLengte: 50001 }]);
  feiten.length = 0;
  assert.equal(p.terug.unshift(...args), 50002);
  assert.equal(feiten.length, 50003, 'de terugval meldt per stap');
  assert.deepEqual([ruw.snel[0], ruw.snel[49999], ruw.terug[0], ruw.terug[49999]], [0, 49999, 0, 49999]);
});

test('txVoegToe houdt in byRef, byKlant en byZaak dezelfde proxy als db.data.orders[0]', () => {
  const { db } = require('../server/db');
  const { orderMetRef, ordersVanKlant, ordersVanZaak, ordersVoegToe } = require('../server/db/tx');
  db.data = { orders: [{ ref: 'O-0', customerKey: 'k', supplierCode: 'Z' }], boekingen: [] };
  const eigen = [];
  const los = tracker.voegWaarnemerToe(f => { if (f.collectie === 'orders') eigen.push(f); });
  try {
    for (let i = 1; i <= 3; i++) {
      eigen.length = 0;
      ordersVoegToe({ ref: 'O-' + i, customerKey: 'k', supplierCode: 'Z' });
      assert.equal(eigen.length, 1, 'de toevoeging liep door de slag');
      const nieuw = db.data.orders[0];
      assert.equal(isProxy(nieuw), true);
      assert.equal(orderMetRef('O-' + i), nieuw);
      assert.equal(ordersVanKlant('k')[0], nieuw);
      assert.equal(ordersVanZaak('Z')[0], nieuw);
    }
  } finally { los(); }
  assert.deepEqual(db.data.orders.map(o => o.ref), ['O-3', 'O-2', 'O-1', 'O-0']);
});

test('geen servercode vergelijkt een unshift op identiteit', () => {
  const wortel = path.join(__dirname, '..', 'server');
  const raak = [];
  (function loop(map) {
    for (const e of fs.readdirSync(map, { withFileTypes: true })) {
      const vol = path.join(map, e.name);
      if (e.isDirectory()) { if (e.name !== 'data') loop(vol); continue; }
      if (e.name.endsWith('.js') && /\.unshift\s*[!=]==|[!=]==\s*[\w.]*\.unshift\b/.test(fs.readFileSync(vol, 'utf8'))) raak.push(vol);
    }
  })(wortel);
  assert.deepEqual(raak, []);
});
