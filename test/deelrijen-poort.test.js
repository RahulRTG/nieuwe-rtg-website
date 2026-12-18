/* ============================================================================
   DE DEELRIJENMOTOR, DEEL 3: DE COLLECTIEPOORT EN DE RANDEN

   server/db/collectie-sqlite.js leest en schrijft een geregistreerde collectie
   door de codec (via server/db/sqlite-deelrijen.js), het snelpad weigert haar
   (server/db/collectie-snelpad.js, reden 'deelrijen'), de economische boeking
   gooit erop (server/db/economische-boeking-sqlite.js), en PostgreSQL raakt de
   motor nooit. Niets in productie is geregistreerd; hier de synthetische
   registratie uit test/lib/deelrijen-reeks.js, per wereld een verse
   modulegraaf (test/lib/deelrijen-wereld.js, de opzet van
   test/collectie-snelpad.test.js).

   Wat hier bewezen wordt:
   1. POORTREEKSEN, met en zonder RTG_ENC_KEY: string-, getypeerde en duurzame
      poort en de lege verversing, met open lokaal werk, saves en herstarts,
      op een omgezette collectie en tegelijk op een tweeling zonder
      registratie (het pad van de hele tekst). Na elke stap: dezelfde tekst
      op schijf, dezelfde levende waarde en dezelfde fout; laatsteJson houdt
      de kopregel, het memo is wat de rijen zeggen, en het aantal geschreven
      ledenrijen is het aantal gewijzigde leden. Het orakel in de motor
      (RTG_DEELRIJEN_ORAKEL=1) eist na elke poortcommit dat de schijf de
      committekst samenstelt.
   2. TWEE INSTANTIES OP EEN BESTAND via de poort: in het draaiboek hieronder
      (verschillende leden, hetzelfde lid met een botsing, wissen, de poll met
      open werk, een gewone save, de lege verversing en herstart) geeft de
      poort letterlijk wat het pad van de hele tekst geeft; een poort zonder
      poll leest de rijen van de ander en schrijft alleen het verschil. Niet
      in elke volgorde: draait A via de poort terug wat B met open werk al
      samenvoegde, dan houden de deelrijen de teruggedraaide waarde, waar het
      blobpad de oude terugzet (zijn bekende fout, zie de kop van
      test/deelrijen-sqlite.test.js).
   Ook: een JSON.rawJSON die de bewerker neerzet, staat letterlijk op schijf,
      zoals bij het pad van de hele tekst.
   3. De randen van de poort: een grafsteen herscheppen, een eerste schrijf
      zonder rij, een collectie die als blob bleef staan, een omzetting door
      een ander proces, het orakel, en de weigering van het snelpad.
   4. DE ECHTE TX-VEEGRONDE (test/lib/deelrijen-veegkind.js) kapt een omgezette
      orders en payBoekingen via de poort; voor deze tranche gooide die op
      JSON.parse van de kopregel.
   5. De economische boeking gooit op een geregistreerde of omgezette sleutel,
      in haar transactie.
   6. POSTGRESQL IS INERT: geen PG-module laadt de motor, de opslagingang stuurt
      PG nooit naar de SQLite-motor, en de PG-collectietransactie op een
      geregistreerde naam schrijft een hele blob en noemt kv_deel nergens.

   De reeksen komen uit een generator met een vast zaad: geen Math.random.
   Deze toets start geen server en laadt test/helper.js niet.

   Draai los: node --test test/deelrijen-poort.test.js
   ========================================================================== */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { DatabaseSync } = require('node:sqlite');
const { zaad, collectie, muteer, telGewijzigd } = require('./lib/deelrijen-reeks');
const { WORTEL, laadWereld, sluit, nieuweMap, oudeOpslag, opSchijf, zonderMax } = require('./lib/deelrijen-wereld');

process.env.RTG_DEELRIJEN_ORAKEL = '1';
const SLEUTEL = 'ef'.repeat(32);
const kloon = x => JSON.parse(JSON.stringify(x));
const rauw = (w, k) => w.kv().prepare('SELECT val FROM kv WHERE key = ?').get(k)?.val;
const telRijen = (w, k) => w.geschreven.splice(0).filter(g => g.sleutel === k).reduce((s, g) => s + g.n, 0);
// omgezet op schijf, laatsteJson is precies de kopregel, het memo is wat de rijen zeggen
function omgezetKlopt(w, k, plek) {
  const s = opSchijf(w, k);
  assert.equal(s.vorm, 'rijen', plek);
  assert.equal(w.deps.laatsteJson.get(k), rauw(w, k), plek + ': laatsteJson houdt de kopregel');
  assert.deepEqual(zonderMax(w.deps.deelMemo.get(k)), zonderMax(w.deelrijen.lees(w.kv(), k).memo), plek + ': memo');
  return s;
}
// De poort kan de wortel niet vervangen: dan de inhoud, als het type gelijk blijft.
function vervang(c, na) {
  if (na === c || Array.isArray(c) !== Array.isArray(na) || !na || typeof na !== 'object') return;
  if (Array.isArray(c)) { c.length = 0; c.push(...na); return; }
  for (const k of Object.keys(c)) delete c[k];
  for (const k of Object.keys(na)) Object.defineProperty(c, k, { value: na[k], enumerable: true, writable: true, configurable: true });
}
const soortVan = naam => naam === 'proefLijst' ? 'lijst' : 'kaart';
function poging(f) {
  try { return { antwoord: JSON.stringify(f()) }; } catch (e) { return { fout: (e.code || '') + ' ' + e.message }; }
}

/* ---------- 1. poortreeksen tegen het pad van de hele tekst ---------- */
for (const sleutel of [null, SLEUTEL]) {
  test('poortreeksen ' + (sleutel ? 'met' : 'zonder') + ' sleutel: string, getypeerd, duurzaam en verversen geven letterlijk het pad van de hele tekst', t => {
    const mapA = nieuweMap(t), mapB = nieuweMap(t);
    let A = laadWereld(mapA, { sleutel }), B = laadWereld(mapB, { sleutel, kaal: true });
    t.after(() => { sluit(A); sluit(B); });
    const r = zaad(sleutel ? 913 : 419);
    const tel = { string: 0, getypeerd: 0, duurzaam: 0, ververs: 0, fout: 0, open: 0, upserts: 0, herstarts: 0, zonderWerk: 0 };
    for (let reeks = 0; reeks < 30; reeks++) {
      const [naam, begin] = collectie(r);
      for (const w of [A, B]) { w.d()[naam] = kloon(begin); w.db.save([naam]); }
      for (let stap = 0; stap < 10; stap++) {
        const plek = naam + ' reeks ' + reeks + ' stap ' + stap;
        const vorige = opSchijf(A, naam).tekst;
        // soms eerst open lokaal werk: de poort voegt het samen en schrijft het mee
        if (r() < 0.3) {
          const lokaal = JSON.stringify(muteer(r, naam, kloon(A.d()[naam])));
          for (const w of [A, B]) w.d()[naam] = JSON.parse(lokaal);
          tel.open++;
        }
        /* De bewerker van A muteert en legt de uitkomst vast; die van B eist
           dezelfde invoer en zet dezelfde uitkomst neer (de generator telt
           nieuwe sleutels globaal, dus twee keer muteren gaf andere namen). */
        const z = Math.floor(r() * 2 ** 31), x = r();
        let vast = null;
        const bewerker = w => w === A
          ? c => { const voor = JSON.stringify(c); vervang(c, muteer(zaad(z), naam, c)); vast = { voor, na: JSON.stringify(c) }; return c; }
          : c => { assert.equal(JSON.stringify(c), vast.voor, 'B krijgt wat A kreeg'); vervang(c, JSON.parse(vast.na)); return c; };
        const meting = A.snelpad.meting();
        A.geschreven.length = 0;
        const uit = [A, B].map(w => poging(() => {
          const f = bewerker(w);
          if (x < 0.3) return w.db.bewerkCollectie(naam, c => { f(c); return 'string'; });
          if (x < 0.55) return w.db.bewerkCollectie({ [naam]: soortVan(naam) }, (m, ctx) => {
            if (w === A) { const voor = JSON.stringify(m[naam]); m[naam] = muteer(zaad(z), naam, m[naam]); vast = { voor, na: JSON.stringify(m[naam]) }; }
            else { assert.equal(JSON.stringify(m[naam]), vast.voor, 'B krijgt wat A kreeg'); m[naam] = JSON.parse(vast.na); }
            return ctx.bestaat;
          });
          if (x < 0.8) return w.db.bewerkCollectie(naam, c => { f(c); }, { duurzaam: true });
          return w.db.bewerkCollectie({ [naam]: soortVan(naam) }, w.db.bewerkCollectie.alleenVerversen);
        }));
        tel[x < 0.3 ? 'string' : x < 0.55 ? 'getypeerd' : x < 0.8 ? 'duurzaam' : 'ververs']++;
        assert.deepEqual(uit[0], uit[1], plek + ': antwoord of fout');
        if (uit[0].fout) tel.fout++;
        if (x >= 0.8) {
          // de lege verversing van een omgezette collectie loopt nooit het snelpad
          const na = A.snelpad.meting();
          assert.equal(na.geweigerd.deelrijen, (meting.geweigerd.deelrijen || 0) + 1, plek + ': geweigerd');
          assert.equal(na.genomen, meting.genomen, plek + ': niet genomen');
        }
        const a = omgezetKlopt(A, naam, plek), b = opSchijf(B, naam);
        assert.equal(b.vorm, 'blob', plek);
        assert.equal(a.tekst, b.tekst, plek + ': dezelfde tekst op schijf');
        assert.equal(JSON.stringify(A.d()[naam]), JSON.stringify(B.d()[naam]), plek + ': dezelfde levende waarde');
        const n = telRijen(A, naam);
        assert.equal(n, telGewijzigd(naam, vorige, JSON.parse(a.tekst)), plek + ': upserts');
        tel.upserts += n; if (vorige === a.tekst) tel.zonderWerk++;
        if (r() < 0.15) {
          for (const w of [A, B]) w.db.save([naam]);
          assert.equal(omgezetKlopt(A, naam, plek + ' save').tekst, opSchijf(B, naam).tekst, plek + ': na de save');
        }
        if (r() < 0.03) {
          sluit(A); sluit(B);
          A = laadWereld(mapA, { sleutel }); B = laadWereld(mapB, { sleutel, kaal: true });
          assert.equal(JSON.stringify(A.d()[naam]), JSON.stringify(B.d()[naam]), plek + ': na herstart');
          tel.herstarts++;
        }
      }
    }
    // de reeksen raken werkelijk elke weg
    assert.ok(tel.string > 50 && tel.getypeerd > 50 && tel.duurzaam > 50 && tel.ververs > 30 && tel.fout > 10 &&
      tel.open > 50 && tel.upserts > 200 && tel.herstarts > 3 && tel.zonderWerk > 20, JSON.stringify(tel));
    const vals = A.kv().prepare('SELECT val FROM kv_deel').all().map(v => v.val);
    assert.equal(vals.filter(v => v.startsWith('RTGENC3:')).length, sleutel ? vals.length : 0);
  });
}

/* ---------- 2. twee instanties op een bestand, via de poort ---------- */
/* Hetzelfde draaiboek tegen een geregistreerde sleutel (proefKaart) en een
   gewone (proefBlob): de samenvoeging in de poort, de poll en de save moet
   bytegelijk uitkomen, met dezelfde botsingen. */
function draaiboek(t, k, sleutel) {
  const map = nieuweMap(t);
  const A = laadWereld(map, { sleutel }), B = laadWereld(map, { sleutel });
  t.after(() => { sluit(A); sluit(B); });
  const log = [];
  const stand = wat => log.push([wat, opSchijf(A, k).tekst, JSON.stringify(A.d()[k]), JSON.stringify(B.d()[k])]);
  const poort = (w, f, opties) => w.db.bewerkCollectie(k, f, opties);
  const warn = console.warn;
  console.warn = () => {};
  try {
    poort(A, c => { Object.assign(c, { a: { n: 1 }, b: { n: 2 }, c: { n: 3 } }); });
    B.poll(); stand('begin');
    // verschillende leden; B pollt niet en leest in zijn poort de rijen van A
    poort(A, c => { c.a.n = 10; });
    telRijen(B, k); poort(B, c => { c.b.n = 20; }); const zonderPoll = telRijen(B, k);
    A.poll(); stand('twee leden');
    // wissen tegenover toevoegen, de tweede duurzaam
    poort(B, c => { delete c.c; }); poort(A, c => { c.d = { n: 4 }; }, { duurzaam: true }); B.poll(); stand('wissen');
    // hetzelfde lid, met open werk aan beide kanten: de samenvoeging in de poort botst
    A.d()[k].a.n = 100; B.d()[k].a.n = 200;
    poort(A, c => { c.e = { n: 5 }; }); poort(B, c => { c.f = { n: 6 }; }); A.poll(); B.poll(); stand('hetzelfde lid');
    // de poll met open werk; de poort daarna schrijft alleen wat verschilt
    A.d()[k].b.x = 1; poort(B, c => { c.g = { n: 7 }; }); A.poll(); stand('poll met open werk');
    telRijen(A, k); poort(A, c => { c.h = 8; }); const naPoll = telRijen(A, k); B.poll(); stand('poort na de poll');
    // een gewone save van B, dan de lege verversing van A met open werk
    B.d()[k].i = 9; B.db.save([k]);
    A.d()[k].j = 10; A.db.bewerkCollectie({ [k]: 'kaart' }, A.db.bewerkCollectie.alleenVerversen); B.poll(); stand('verversen');
    // de vorm van de veegronde: een lid weg via de stringpoort, zonder poll ertussen
    poort(B, c => { delete c.a; }); poort(A, c => { delete c.b; }); A.poll(); B.poll(); stand('vegen');
    const meting = A.snelpad.meting();
    sluit(A); sluit(B);
    const A2 = laadWereld(map, { sleutel }), B2 = laadWereld(map, { sleutel });
    t.after(() => { sluit(A2); sluit(B2); });
    log.push(['herstart', JSON.stringify(A2.d()[k]), JSON.stringify(B2.d()[k])]);
    return { log, zonderPoll, naPoll, meting, botsingen: [A.botsing.teller.aantal, B.botsing.teller.aantal], vorm: opSchijf(A2, k).vorm };
  } finally { console.warn = warn; }
}
for (const sleutel of [null, SLEUTEL]) {
  test('twee instanties ' + (sleutel ? 'met' : 'zonder') + ' sleutel: in het draaiboek voegt de poort samen zoals het pad van de hele tekst', t => {
    const deel = draaiboek(t, 'proefKaart', sleutel), heel = draaiboek(t, 'proefBlob', sleutel);
    assert.deepEqual(deel.log, heel.log);
    assert.deepEqual(deel.botsingen, heel.botsingen);
    assert.ok(deel.botsingen[1] > 0, 'het draaiboek botst werkelijk op hetzelfde lid: ' + deel.botsingen);
    assert.deepEqual([deel.vorm, heel.vorm], ['rijen', 'blob']);
    // zonder poll las B de rijen van A en schreef alleen lid b; na de poll schreef A b en h
    assert.deepEqual([deel.zonderPoll, deel.naPoll], [1, 2]);
    assert.deepEqual([deel.meting.geweigerd.deelrijen, heel.meting.geweigerd.deelrijen], [1, undefined]);
    const eind = JSON.parse(deel.log.at(-2)[1]);
    // de verversing voegde A's open j samen met B's opgeslagen i: eerst wij, dan zij
    assert.deepEqual(Object.keys(eind), ['d', 'e', 'f', 'g', 'h', 'j', 'i']);
  });
}

test('twee instanties via de poort: draait A terug wat B met open werk al samenvoegde, dan houden de deelrijen de teruggedraaide waarde', t => {
  const map = nieuweMap(t), A = laadWereld(map), B = laadWereld(map);
  t.after(() => { sluit(A); sluit(B); });
  const poort = (w, f) => w.db.bewerkCollectie('proefKaart', f);
  const warn = console.warn;
  console.warn = () => {};
  try {
    poort(A, c => { Object.assign(c, { a: { n: 1 }, b: { n: 1 } }); }); B.poll();
    poort(A, c => { c.a.n = 2; });
    B.d().proefKaart.b.n = 5;        // open werk in B
    B.poll();                        // B voegt samen: a=2, b=5
    poort(A, c => { c.a.n = 1; });   // A draait a terug
    poort(B, c => { c.c = { n: 7 }; });   // B schrijft via de poort, tegen de rijen van A
    A.poll();
  } finally { console.warn = warn; }
  // het blobpad (proefBlob) zou hier a=2 terugzetten: zijn basis bleef van voor de poll
  const want = '{"a":{"n":1},"b":{"n":5},"c":{"n":7}}';
  assert.deepEqual([omgezetKlopt(A, 'proefKaart', 'eind').tekst, JSON.stringify(A.d().proefKaart), JSON.stringify(B.d().proefKaart)], [want, want, want]);
});

/* ---------- 3. de randen van de poort ---------- */
test('poort: een JSON.rawJSON van de bewerker staat letterlijk op schijf, zoals bij het pad van de hele tekst', t => {
  const R = JSON.rawJSON, uit = {};
  for (const k of ['proefKaart', 'proefBlob']) {
    const map = nieuweMap(t), w = laadWereld(map);
    t.after(() => sluit(w));
    w.db.bewerkCollectie(k, c => { c.a = { n: 1 }; c.b = 2; });
    // het orakel (RTG_DEELRIJEN_ORAKEL=1) eist na elke poortcommit dat de schijf de committekst samenstelt
    w.db.bewerkCollectie(k, c => { c.a.x = R('1.0'); c.c = R('"\\u0041"'); c.d = R('5'); });
    const eerst = opSchijf(w, k).tekst;
    // de volgende bewerking voegt de levende waarde samen met merge3, en die maakt van een rawJSON
    // in RAM een gewoon object: in beide paden gelijk, en niet van deze motor
    w.db.bewerkCollectie({ [k]: 'kaart' }, m => { m[k].e = R('1E2'); });
    uit[k] = [opSchijf(w, k).vorm, eerst, opSchijf(w, k).tekst];
  }
  assert.equal(uit.proefKaart[1], '{"a":{"n":1,"x":1.0},"b":2,"c":"\\u0041","d":5}');
  assert.deepEqual([uit.proefKaart[0], uit.proefBlob[0]], ['rijen', 'blob']);
  assert.deepEqual(uit.proefKaart.slice(1), uit.proefBlob.slice(1));
  assert.match(uit.proefKaart[2], /"e":1E2}$/);
});

test('poort: een grafsteen (zonder merk) herscheppen en een eerste schrijf zonder rij gaan als rijen, met merk', t => {
  const map = nieuweMap(t), w = laadWereld(map, { sleutel: SLEUTEL });
  t.after(() => sluit(w));
  w.d().proefKaart = { a: 1 };
  w.db.save(['proefKaart']);
  delete w.d().proefKaart;
  w.db.save();
  // de grafsteen nam het merk mee
  assert.deepEqual([opSchijf(w, 'proefKaart').vorm, opSchijf(w, 'proefKaart').merk], ['grafsteen', 0]);
  // de getypeerde poort weigert de grafsteen; de stringpoort mag vanaf leeg herscheppen
  assert.throws(() => w.db.bewerkCollectie({ proefKaart: 'kaart' }, m => { m.proefKaart.b = 2; }));
  w.geschreven.length = 0;
  w.db.bewerkCollectie('proefKaart', c => { c.b = 2; c.c = [3]; });
  assert.equal(omgezetKlopt(w, 'proefKaart', 'herschept').tekst, '{"b":2,"c":[3]}');
  assert.equal(telRijen(w, 'proefKaart'), 2);
  assert.deepEqual(w.d().proefKaart, { b: 2, c: [3] });
  // een no-op boven een grafsteen schept niets
  delete w.d().proefKaart;
  w.db.save();
  w.db.bewerkCollectie('proefKaart', () => {});
  assert.deepEqual([opSchijf(w, 'proefKaart').vorm, Object.hasOwn(w.d(), 'proefKaart')], ['grafsteen', false]);
  // zonder rij: de eerste schrijf zet de collectie om, met merk
  w.db.bewerkCollectie({ proefLijst: 'lijst' }, (m, ctx) => {
    assert.deepEqual({ ...ctx.bestaat }, { proefLijst: false });
    m.proefLijst.push(1, { a: 2 });
  });
  assert.equal(omgezetKlopt(w, 'proefLijst', 'eerste').tekst, '[1,{"a":2}]');
  assert.equal(telRijen(w, 'proefLijst'), 2);
  // proefKaart staat weer als grafsteen, zonder merk
  assert.deepEqual(['proefKaart', 'proefLijst'].map(k => opSchijf(w, k).merk), [0, 1]);
  // een no-op op een omgezette collectie schrijft niets en houdt versie en kopregel
  const voor = rauw(w, 'proefLijst');
  w.db.bewerkCollectie('proefLijst', () => 'niets');
  assert.deepEqual([rauw(w, 'proefLijst'), telRijen(w, 'proefLijst'), w.deps.laatsteJson.get('proefLijst')], [voor, 0, voor]);
});

test('poort: een collectie die als blob bleef staan blijft een blob; een omzetting door een ander proces wordt gevolgd', t => {
  const map = nieuweMap(t);
  oudeOpslag(map, { proefKaart: '{"a":1, "b":2}' });   // niet exact: de migratie laat hem staan
  const A = laadWereld(map);
  t.after(() => sluit(A));
  assert.deepEqual(A.teller, { omgezet: 0, mislukt: 1 });
  A.geschreven.length = 0;   // de teruggedraaide migratie schreef ook rijen
  A.db.bewerkCollectie('proefKaart', c => { c.c = 3; });
  assert.deepEqual([opSchijf(A, 'proefKaart').vorm, opSchijf(A, 'proefKaart').tekst], ['blob', '{"a":1,"b":2,"c":3}']);
  assert.deepEqual([A.deps.laatsteJson.get('proefKaart'), A.deps.deelMemo.has('proefKaart'), A.geschreven.length],
    ['{"a":1,"b":2,"c":3}', false, 0]);
  // nu exact: een tweede proces zet hem bij zijn opstart om, A kent nog de blob
  const B = laadWereld(map);
  t.after(() => sluit(B));
  assert.deepEqual(B.teller, { omgezet: 1, mislukt: 0 });
  // A's lege verversing: de kopregel is niet wat A kent, dus weigert het snelpad al bij de basis
  const m0 = A.snelpad.meting();
  A.d().proefKaart.d = 4;
  A.db.bewerkCollectie({ proefKaart: 'kaart' }, A.db.bewerkCollectie.alleenVerversen);
  const m1 = A.snelpad.meting();
  assert.deepEqual([m1.geweigerd['andere-basis'] - (m0.geweigerd['andere-basis'] || 0), m1.geweigerd.deelrijen], [1, undefined]);
  // de gewone weg las de rijen en schreef alleen lid d; A kent nu de kopregel
  assert.equal(omgezetKlopt(A, 'proefKaart', 'gevolgd').tekst, '{"a":1,"b":2,"c":3,"d":4}');
  assert.equal(telRijen(A, 'proefKaart'), 1);
  A.db.bewerkCollectie({ proefKaart: 'kaart' }, A.db.bewerkCollectie.alleenVerversen);
  assert.equal(A.snelpad.meting().geweigerd.deelrijen, 1);
  // een gewone getypeerde bewerker telt niet als geweigerde verversing
  A.db.bewerkCollectie({ proefKaart: 'kaart' }, m => { m.proefKaart.e = 5; });
  assert.equal(A.snelpad.meting().geweigerd.deelrijen, 1);
  B.poll();
  assert.equal(JSON.stringify(B.d().proefKaart), '{"a":1,"b":2,"c":3,"d":4,"e":5}');
  assert.deepEqual(zonderMax(B.deps.deelMemo.get('proefKaart')), zonderMax(A.deps.deelMemo.get('proefKaart')));
});

test('poort: het orakel eist dat de schijf de committekst samenstelt, en is stil zonder de vlag', t => {
  const map = nieuweMap(t), w = laadWereld(map);
  t.after(() => sluit(w));
  w.d().proefNest = { kaart: { a: 1 }, lijst: [1] };
  w.db.save(['proefNest']);
  const echtPlan = w.deelrijen.plan;
  w.deelrijen.plan = (...a) => { const p = echtPlan(...a); p.zet = p.zet.slice(1); return p; };
  try {
    assert.throws(() => w.db.bewerkCollectie('proefNest', c => { c.kaart.b = 2; c.kaart.c = 3; }), /deelrijen-orakel: proefNest wijkt af/);
    process.env.RTG_DEELRIJEN_ORAKEL = '';
    assert.doesNotThrow(() => w.db.bewerkCollectie('proefNest', c => { c.kaart.d = 4; c.kaart.e = 5; }));
  } finally { w.deelrijen.plan = echtPlan; process.env.RTG_DEELRIJEN_ORAKEL = '1'; }
});

/* ---------- 4. de echte tx-veegronde ---------- */
for (const sleutel of [null, SLEUTEL]) {
  test('veegronde ' + (sleutel ? 'met' : 'zonder') + ' sleutel: kapt een omgezette orders en payBoekingen via de poort', t => {
    const map = nieuweMap(t, 'rtg-deelrijen-veeg-');
    const kind = spawnSync(process.execPath, [path.join(__dirname, 'lib', 'deelrijen-veegkind.js')], { encoding: 'utf8', timeout: 120000,
      env: { ...process.env, RTG_STORE: 'sqlite', RTG_DATA_DIR: map, DATABASE_URL: '', PG_URL: '', RTG_ENC_KEY: sleutel || '',
        RTG_SQLITE_VOLLEDIG_MS: '0', RTG_ROL: '', RTG_DEELRIJEN_ORAKEL: '1', NODE_NO_WARNINGS: '1' } });
    assert.equal(kind.status, 0, kind.stdout + kind.stderr);
    const uit = JSON.parse(kind.stdout.trim().split('\n').pop());
    assert.equal(uit.actief, true);
    assert.deepEqual(uit.voor, { orders: { kop: true, rijen: 31 }, payBoekingen: { kop: true, rijen: 41 } });
    assert.deepEqual(uit.waarschuwingen, [], 'de veegronde mislukte niet');
    assert.deepEqual(uit.orders, { ram: 10, na: { kop: true, rijen: 11 }, grootboek: 30, gelijk: true, eerste: 'RTG-O-DR29' });
    assert.deepEqual(uit.payBoekingen, { ram: 12, na: { kop: true, rijen: 13 }, grootboek: 40, gelijk: true, eerste: 'PB-DR39' });
  });
}

/* ---------- 5. de economische boeking ---------- */
test('economische boeking: gooit op een geregistreerde of omgezette sleutel, binnen haar transactie', async t => {
  const map = nieuweMap(t);
  oudeOpslag(map, { proefNest: '{"kaart":{"a":1}, "z":1}', proefBlob: '{"a":1}' });   // proefNest blijft een blob
  const w = laadWereld(map);
  t.after(() => sluit(w));
  w.d().proefKaart = { a: 1 };
  w.db.save(['proefKaart']);
  // een kopregel op een sleutel die dit proces niet registreerde (een nieuwere schrijver)
  w.kv().prepare("UPDATE kv SET val = 'RTGDEEL1:{\"v\":9,\"delen\":[]}' WHERE key = 'proefBlob'").run();
  const identiteit = { domein: 'pay', van: 'extern', naar: 'lid', centen: 10, soort: 'terug', ref: 'R-1' };
  const boek = (k, i) => w.db.economischeBoekingEenmaal({ sleutel: 'payout-terug:' + String(i).repeat(64),
    afdruk: 'b'.repeat(64), identiteit, collecties: [k] }, () => ({ ok: false, status: 418 }));
  const geteld = () => w.kv().prepare('SELECT count(*) AS n FROM economische_boekingen').get().n;
  const voor = ['proefKaart', 'proefNest', 'proefBlob'].map(k => rauw(w, k));
  for (const [k, i] of [['proefKaart', 1], ['proefNest', 2], ['proefBlob', 3]])
    await assert.rejects(boek(k, i), e => e.code === 'ECONOMISCHE_DEELRIJEN' && e.message.includes(k), k);
  assert.deepEqual(['proefKaart', 'proefNest', 'proefBlob'].map(k => rauw(w, k)), voor);
  // een gewone sleutel gaat gewoon door (hier weigert de bewerker zelf)
  w.d().gewoon = { a: 1 };
  w.db.save(['gewoon']);
  assert.deepEqual(await boek('gewoon', 4), { ok: false, status: 418 });
  assert.equal(geteld(), 0);
});

/* ---------- 6. PostgreSQL is inert ---------- */
test('PostgreSQL: geen PG-module laadt de motor, en de opslagingang stuurt PG nooit naar SQLite', async t => {
  const kind = spawnSync(process.execPath, ['-e', `
    for (const p of ['./server/db/postgres', './server/pg', './server/db/collectie-postgres', './server/db/economische-boeking-postgres'])
      require(p);
    console.log(JSON.stringify(Object.keys(require.cache).filter(p => /deelrijen|kv-lezer|sqlite/.test(p))));`],
  { cwd: WORTEL, encoding: 'utf8', timeout: 60000,
    env: { ...process.env, RTG_STORE: 'postgres', RTG_DATA_DIR: nieuweMap(t), DATABASE_URL: '', NODE_NO_WARNINGS: '1' } });
  assert.equal(kind.status, 0, kind.stderr);
  assert.deepEqual(JSON.parse(kind.stdout.trim().split('\n').pop()), []);
  // met een registratie in deze modulegraaf: de ingangen raken de SQLite-motor niet aan
  const w = laadWereld(nieuweMap(t));
  t.after(() => sluit(w));
  assert.ok(w.deelrijen.geregistreerd('proefKaart'));
  const verboden = new Proxy({}, { get: (_, p) => { throw new Error('PG raakte de SQLite-motor: ' + String(p)); } });
  const geroepen = [];
  const bewerk = require(path.join(WORTEL, 'server/db/collectie-bewerken'))({ store: 'postgres', sqlite: verboden, db: { writable: true },
    postgres: { bewerkCollectiePostgres: (k, werk, o) => { geroepen.push(['collectie', k, o]); return 'pg'; } }, save() {}, saveDuurzaam() {} });
  assert.equal(bewerk('proefKaart', () => {}), 'pg');
  assert.equal(bewerk({ proefKaart: 'kaart' }, () => {}, { duurzaam: true }), 'pg');
  const econ = require(path.join(WORTEL, 'server/db/economische-boeking'))({ store: 'postgres', sqlite: verboden, db: { writable: true },
    bijeen: fn => fn(), save() {},
    postgres: { economischeBoekingPostgres: invoer => { geroepen.push(['econ', invoer.collecties]); return { ok: 'pg' }; } } });
  assert.deepEqual(await econ({ sleutel: 'payout-terug:' + 'c'.repeat(64), collecties: ['proefKaart'] }, () => {}), { ok: 'pg' });
  assert.deepEqual(geroepen.map(g => g[0]), ['collectie', 'collectie', 'econ']);
});

test('PostgreSQL: de collectietransactie op een geregistreerde naam schrijft een hele blob en noemt kv_deel nergens', async t => {
  const w = laadWereld(nieuweMap(t), { sleutel: SLEUTEL });
  t.after(() => sluit(w));
  assert.ok(w.deelrijen.geregistreerd('proefKaart'));
  const { kluis } = w, sql = [], rijen = new Map([['proefKaart', { val: kluis.versleutel('{"a":1}'), ver: 4, weg: false }]]);
  let versie = 10;
  const client = {
    async query(q, p = []) {
      sql.push([String(q), ...p.map(String)]);
      if (/SELECT val, ver, weg FROM kv/.test(q)) return { rows: rijen.has(p[0]) ? [rijen.get(p[0])] : [] };
      if (/nextval/.test(q)) return { rows: [{ v: ++versie }] };
      if (/INSERT INTO kv/.test(q)) rijen.set(p[0], { val: p[1], ver: p[2], weg: false });
      return { rows: [] };
    },
    release() {}
  };
  const ctx = { pool: { connect: async () => client }, uitStore: kluis.ontsleutel, naarStore: kluis.versleutel,
    toegepast: new Map([['proefKaart', 4]]), laatsteJson: new Map([['proefKaart', '{"a":1}']]),
    laatsteGrootte: new Map(), laatsteLengte: new Map(), laatsteCheck: new Map() };
  const { bewerkCollectie } = require(path.join(WORTEL, 'server/pg/collectietransactie'))(ctx, null);
  const data = { proefKaart: { a: 1 } };
  assert.equal(await bewerkCollectie('proefKaart', data, c => { c.b = { n: 2 }; return 'ok'; }, null, { duurzaam: false }, []), 'ok');
  await bewerkCollectie({ proefKaart: 'kaart', proefLijst: 'lijst' }, data, m => { m.proefLijst.push(1); }, null, undefined, []);
  assert.equal(kluis.ontsleutel(rijen.get('proefKaart').val), '{"a":1,"b":{"n":2}}');
  assert.equal(kluis.ontsleutel(rijen.get('proefLijst').val), '[1]');
  assert.equal(ctx.laatsteJson.get('proefKaart'), '{"a":1,"b":{"n":2}}');
  const alles = sql.flat().join('\n');
  assert.ok(sql.some(([q]) => /INSERT INTO kv/.test(q)));
  assert.doesNotMatch(alles, /kv_deel|RTGDEEL1:/);
});
