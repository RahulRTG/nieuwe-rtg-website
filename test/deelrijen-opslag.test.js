/* ============================================================================
   DE DEELRIJENMOTOR (server/db/deelrijen.js, deelrijen-plan.js, kv-lezer.js
   en de gebonden kluis), DEEL 1: HET HART

   Een geregistreerde collectie staat op schijf als een kopregel in kv plus een
   rij per lid in kv_deel. Wat hier bewezen wordt:
   1. DE CODEC. Op 10.000 collecties uit een generator met een vast zaad, met
      en zonder RTG_ENC_KEY: schrijven, teruglezen via kv-lezer en
      JSON.stringify(JSON.parse(tekst)) is letterlijk JSON.stringify(x), en de
      lengte uit het plan is de lengte van die tekst. In de generator: sleutels
      die een array-index zijn (en net niet), '__proto__' als eigen sleutel,
      unicode en losse surrogaten, -0 en 1e21, geneste en lege containers, en
      delen die ontbreken of het verkeerde type hebben.
   2. MUTATIEREEKSEN OP PLANNIVEAU. Toevoegen, wissen, opnieuw toevoegen,
      aanvullen, inkorten, vervangen, diep wijzigen en het skelet veranderen.
      Na elke commit stellen de rijen de levende tekst samen, en het aantal
      geschreven ledenrijen is het aantal gewijzigde leden. Een gewijzigd lid
      is hier: nieuw, met een andere tekst, of (een kaartsleutel die geen
      array-index is) niet meer na zijn voorganger uit de vorige commit, of
      achter zo'n lid of een nieuw lid; dat volgt uit de tekst van de vorige
      commit en niet uit het memo. Een tussendoor teruggedraaide transactie
      laat het memo staan.
   3. De gebonden kluis: een rij op een andere plek (sleutel, deel of id) of
      een verwisselde rij gaat niet open.
   4. De lader van server/db/sqlite.js:68-82 op 00471984 weigert een omgezette
      opslag (hij parseert de kopregel zonder vangnet).
   5. De trigger weigert een hele blob op een omgezette sleutel, ook via een
      hernoeming, rechtstreeks met node:sqlite. Hij bestaat alleen zolang er
      een merk is: zonder omgezette collectie kost een kv-schrijf niets extra.
   6. kv-lezer zonder registratie (een los script, de terugrol): de soort van
      een deel komt uit het skelet, de kluis gaat mee als argument, een skelet
      dat niet past faalt gesloten. Via een pad leest hij uit een momentopname,
      ook als er tussendoor een commit landt (WAL); met een open verbinding
      buiten een transactie opent hij er zelf een.
   7. DE POORT (toets 8 van tranche 7): in server/, scripts/ en test/ leest
      niemand val uit kv voor trustEvidence, een bij deelrijen geregistreerde
      naam of een sleutel uit een variabele, behalve kv-lezer en de lijst
      UITZONDERINGEN met reden. Herkend zijn precies de vormen die de toets
      als geval draagt (de lijst `vangt`): SELECT ... FROM kv op een regel;
      de SELECT-lijst en FROM kv in twee letterlijken of op twee regels, of
      in een sjabloon over regels; FROM en kv zelf in twee letterlijken
      ('... FROM ' + 'kv ...', op een regel of over twee); main.kv, "kv",
      'kv', `kv` en [kv] (die laatste twee in een letterlijk met enkele
      aanhalingstekens); een alias.*; een kolom uit een variabele;
      FROM meta, kv en JOIN kv op een regel. Een registratie telt ook met dubbele
      aanhalingstekens of als gedestructureerde registreer. PostgreSQL valt
      erbuiten: SQL met $1 of :: (buiten SQL-commentaar, en op een regel ook
      buiten een SQL-tekstletterlijk), of een .query( of psql( op de regel
      of aan het eind van de regel ervoor. BLINDE VLEKKEN, met opzet genoemd
      en als geval vastgelegd (de lijst `blind`): de naam kv zelf over twee
      letterlijken ('FROM k' + 'v'), $1 of :: in een SQL-tekstletterlijk
      als de SQL over regels loopt, een JOIN met kv op de volgende regel,
      een SQLite-lezer achter psql( of .query( (ook een eigen helper, ook op
      de regel ervoor) of met $1 als parameter, en een tabelnaam uit een
      variabele. SQL met meer dan 300 tekens tussen SELECT en FROM ziet de
      herkenning over regels ook niet; daar staat geen geval van. Een nieuwe
      lezer in een herkende vorm laat deze toets zakken; een uitzondering die
      geen of twee regels dekt ook.
   En de gesloten kant van het samenstellen: elk ontbrekend of los stuk gooit.

   De reeksen komen uit een generator met een vast zaad: geen Math.random.
   Deze toets start geen server en laadt test/helper.js niet.

   Draai los: node --test test/deelrijen-opslag.test.js
   ========================================================================== */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const SLEUTEL = 'ab'.repeat(32);
const VERS = ['../server/kluis', '../server/db/deelrijen-plan', '../server/db/deelrijen', '../server/db/kv-lezer']
  .map(p => require.resolve(p));
const { DELEN, zaad, zet, collectie, muteer, telGewijzigd, aantalLeden, oudeLader } = require('./lib/deelrijen-reeks');

// De motor vers geladen, met of zonder sleutel: kluis leest RTG_ENC_KEY bij het laden.
function motor(sleutel, registreren = true) {
  const oud = process.env.RTG_ENC_KEY;
  if (sleutel) process.env.RTG_ENC_KEY = sleutel; else delete process.env.RTG_ENC_KEY;
  for (const p of VERS) delete require.cache[p];
  try {
    const m = { kluis: require('../server/kluis'), deelrijen: require('../server/db/deelrijen'),
      lezer: require('../server/db/kv-lezer'), codec: require('../server/db/deelrijen-plan') };
    if (registreren) for (const [naam, delen] of Object.entries(DELEN)) m.deelrijen.registreer(naam, delen);
    return m;
  } finally {
    if (oud === undefined) delete process.env.RTG_ENC_KEY; else process.env.RTG_ENC_KEY = oud;
  }
}

// Het kv-schema en de twee schrijvers letterlijk uit server/db/sqlite.js.
const KV = 'CREATE TABLE kv (key TEXT PRIMARY KEY, val TEXT, ver INTEGER NOT NULL DEFAULT 0, deleted INTEGER NOT NULL DEFAULT 0)';
const UP = 'INSERT INTO kv(key,val,ver,deleted) VALUES(?,?,?,0) ON CONFLICT(key) DO UPDATE SET val=excluded.val, ver=excluded.ver, deleted=0';
const WEG = 'INSERT INTO kv(key,val,ver,deleted) VALUES(?,NULL,?,1) ON CONFLICT(key) DO UPDATE SET val=NULL, ver=excluded.ver, deleted=1';
function opslag(m, bestand = ':memory:') {
  const db = new DatabaseSync(bestand);
  db.exec(KV);
  m.deelrijen.schema(db);
  return { db, up: db.prepare(UP), weg: db.prepare(WEG), ver: 0 };
}
// Rijen eerst, dan de kopregel met een verse versie, in een transactie.
function commit(m, o, naam, p) {
  o.db.exec('BEGIN IMMEDIATE');
  try {
    const n = m.deelrijen.schrijf(o.db, p);
    o.up.run(naam, m.deelrijen.maakKop(++o.ver, p.delen), o.ver);
    o.db.exec('COMMIT');
    return n;
  } catch (e) { o.db.exec('ROLLBACK'); throw e; }
}
function bewaar(m, o, naam, x) {
  const p = m.deelrijen.plan(naam, x, null);
  commit(m, o, naam, p);
  return p;
}
const rijen = (o, naam) => o.db.prepare('SELECT deel, id, volg, val FROM kv_deel WHERE sleutel = ? ORDER BY deel, volg').all(naam);

/* ---------- 1. de codec ---------- */
for (const sleutel of [null, SLEUTEL]) {
  test('codec ' + (sleutel ? 'met' : 'zonder') + ' sleutel: 10.000 geseede collecties zijn bytegelijk na schrijven en lezen', () => {
    const m = motor(sleutel), o = opslag(m), r = zaad(sleutel ? 2 : 1);
    let verschillen = 0, eerste = null, gesplitst = 0, nietGesplitst = 0, ledenrijen = 0;
    for (let i = 0; i < 10000; i++) {
      const [naam, x] = collectie(r);
      const want = JSON.stringify(x), p = bewaar(m, o, naam, x);
      const tekst = m.lezer.leesKvTekst(o.db, naam);
      if (tekst !== want || JSON.stringify(JSON.parse(tekst)) !== want || p.lengte !== want.length) {
        verschillen++;
        eerste = eerste || { i, naam, want, tekst, lengte: p.lengte };
      }
      gesplitst += p.delen.length;
      nietGesplitst += Object.keys(DELEN[naam]).length - p.delen.length;
      ledenrijen += p.zet.length;
    }
    assert.equal(verschillen, 0, JSON.stringify(eerste));
    // de generator raakt werkelijk beide kanten: gesplitst en blijven staan
    assert.ok(gesplitst > 15000 && nietGesplitst > 6000 && ledenrijen > 40000, gesplitst + '/' + nietGesplitst + '/' + ledenrijen);
    const vals = o.db.prepare('SELECT val FROM kv_deel').all().map(x => x.val);
    assert.ok(vals.length > 0);
    // met een sleutel staat er geen lid in de klare; zonder sleutel is het platte tekst
    assert.equal(vals.filter(v => v.startsWith('RTGENC3:')).length, sleutel ? vals.length : 0);
  });
}

/* ---------- 2. mutatiereeksen ---------- */
test('mutatiereeksen: na elke commit stellen de rijen de levende tekst samen en upserts = gewijzigde leden', () => {
  for (const sleutel of [null, SLEUTEL]) {
    const m = motor(sleutel), o = opslag(m), r = zaad(sleutel ? 17 : 7);
    let commits = 0, upserts = 0, teruggedraaid = 0, nulUpserts = 0, verhuisd = 0, omslag = 0, gewist = 0;
    for (let reeks = 0; reeks < 250; reeks++) {
      let [naam, x] = collectie(r), memo = null, vorige = null;
      for (let stap = 0; stap < 16; stap++) {
        if (stap) x = muteer(r, naam, x);
        const want = JSON.stringify(x);
        let p = m.deelrijen.plan(naam, x, memo);
        if (stap && r() < 0.15) {
          // een teruggedraaide save: niets op schijf en niets in het memo verandert
          o.db.exec('BEGIN IMMEDIATE');
          m.deelrijen.schrijf(o.db, p);
          o.up.run(naam, m.deelrijen.maakKop(o.ver + 1, p.delen), o.ver + 1);
          o.db.exec('ROLLBACK');
          assert.equal(m.lezer.leesKvTekst(o.db, naam), vorige);
          teruggedraaid++;
          p = m.deelrijen.plan(naam, x, memo);
        }
        const verwacht = telGewijzigd(naam, vorige, x);
        verhuisd += p.zet.filter(([d, id, v]) => memo?.delen.get(d)?.rij.has(id) && memo.delen.get(d).rij.get(id).v !== v).length;
        omslag += p.wegDelen.length + (memo ? p.delen.filter(d => !memo.delen.has(d)).length : 0);
        gewist += p.weg.length;
        const n = commit(m, o, naam, p);
        memo = m.deelrijen.bevestig(memo, p);
        const plek = naam + ' reeks ' + reeks + ' stap ' + stap;
        assert.equal(m.lezer.leesKvTekst(o.db, naam), want, plek);
        assert.equal(p.lengte, want.length, plek);
        assert.equal(n, verwacht, plek + ': upserts');
        assert.equal(rijen(o, naam).length, 1 + aantalLeden(naam, x), plek + ': rijen');
        // het memo na de commit is wat samenstellen uit de rijen ook oplevert
        const terug = m.deelrijen.lees(o.db, naam).memo;
        assert.equal(terug.skelet, memo.skelet, plek);
        assert.deepEqual([...terug.delen.keys()].sort(), [...memo.delen.keys()].sort(), plek);
        for (const [d, { rij }] of terug.delen) assert.deepEqual(memo.delen.get(d).rij, rij, plek);
        vorige = want;
        commits++; upserts += n; if (stap && !n) nulUpserts++;
      }
    }
    // De reeksen raken werkelijk elke soort: terugdraaien, saves zonder ledenrij,
    // een nieuwe volg door een verplaatsing, een deel dat omslaat, wissen.
    const telling = [commits, teruggedraaid, upserts, nulUpserts, verhuisd, omslag, gewist];
    assert.ok(commits === 4000 && teruggedraaid > 400 && upserts > 4500 && nulUpserts > 1100 && verhuisd > 140 && omslag > 300 && gewist > 1100, telling.join('/'));
  }
});

test('plan: een herstart (memo uit de rijen) schrijft daarna alleen wat verandert', () => {
  const m = motor(SLEUTEL), o = opslag(m);
  const x = { kaart: { a: 1, b: { c: [1, 2] }, 5: 'vijf' }, lijst: [1, 2, 3], z: 'skelet' };
  commit(m, o, 'proefNest', m.deelrijen.plan('proefNest', x, null));
  const { memo } = m.deelrijen.lees(o.db, 'proefNest');
  const gelijk = m.deelrijen.plan('proefNest', x, memo);
  assert.deepEqual([gelijk.zet.length, gelijk.weg.length, gelijk.wegDelen.length, gelijk.skeletNieuw, gelijk.alles], [0, 0, 0, false, false]);
  x.kaart.b.c.push(3);
  delete x.kaart.a;
  x.lijst.length = 2;
  const p = m.deelrijen.plan('proefNest', x, memo);
  // volg: '5' (een index) kreeg 0, a 1 en b 2
  assert.deepEqual(p.zet.map(z => z.slice(0, 3)), [['kaart', 'b', 2]]);
  assert.deepEqual(p.weg, [['lijst', '2'], ['kaart', 'a']]);
  assert.equal(p.skeletNieuw, false);
  commit(m, o, 'proefNest', p);
  assert.equal(m.lezer.leesKvTekst(o.db, 'proefNest'), JSON.stringify(x));
  // een gesplitste maar lege kaart: na herladen krijgt het eerste lid volg 0
  const leeg = { kaart: {}, lijst: [] };
  commit(m, o, 'proefNest', m.deelrijen.plan('proefNest', leeg, null));
  const herladen = m.deelrijen.lees(o.db, 'proefNest').memo;
  assert.deepEqual(herladen.delen.get('kaart'), { rij: new Map(), max: -1 });
  leeg.kaart.x = 1;
  assert.deepEqual(m.deelrijen.plan('proefNest', leeg, herladen).zet.map(z => z.slice(0, 3)), [['kaart', 'x', 0]]);
  // een plan zonder memo wist alles op schijf; bevestig begint dan ook met een leeg memo
  const vers = m.deelrijen.plan('proefNest', { lijst: [7] }, null);
  const na = m.deelrijen.bevestig(memo, vers);
  assert.notEqual(na, memo);
  assert.deepEqual([...na.delen.keys()], ['lijst']);
  assert.deepEqual([...na.delen.get('lijst').rij], [['0', { t: '7', v: 0 }]]);
});

test('het formaat op schijf ligt vast: kopregel, het skelet met volg 0, leden met hun volg', () => {
  const m = motor(null), o = opslag(m), x = { b: 2, kaart: { z: 1, 3: [true] }, lijst: ['a', null] };
  bewaar(m, o, 'proefNest', x);
  assert.equal(o.db.prepare("SELECT val FROM kv WHERE key='proefNest'").get().val, 'RTGDEEL1:{"v":1,"delen":["lijst","kaart"]}');
  assert.deepEqual(rijen(o, 'proefNest').map(r => [r.deel, r.id, r.volg, r.val]), [
    ['#', '#', 0, '{"b":2,"kaart":{},"lijst":[]}'],
    ['kaart', '3', 0, '[true]'], ['kaart', 'z', 1, '1'],
    ['lijst', '0', 0, '"a"'], ['lijst', '1', 1, 'null']
  ]);
  assert.equal(m.lezer.leesKvTekst(o.db, 'proefNest'), JSON.stringify(x));
  // het schema: kv_deel zonder rowid op (sleutel, deel, id), de index op (sleutel, deel, volg) die de opdracht
  // vraagt, en het merk; de triggers alleen nu er een merk is
  const schema = o.db.prepare("SELECT type, name, tbl_name FROM sqlite_master WHERE name LIKE '%kv_deel%' ORDER BY name").all().map(r => [r.type, r.name, r.tbl_name]);
  assert.deepEqual(schema, [['index', 'idx_kv_deel_volg', 'kv_deel'], ['table', 'kv_deel', 'kv_deel'], ['trigger', 'kv_deel_kop_bij', 'kv'],
    ['trigger', 'kv_deel_kop_in', 'kv'], ['table', 'kv_deel_merk', 'kv_deel_merk'], ['index', 'sqlite_autoindex_kv_deel_merk_1', 'kv_deel_merk']]);
  assert.deepEqual(o.db.prepare("SELECT name FROM pragma_index_info('idx_kv_deel_volg') ORDER BY seqno").all().map(r => r.name), ['sleutel', 'deel', 'volg']);
  assert.deepEqual(o.db.prepare("SELECT name, pk FROM pragma_table_info('kv_deel') WHERE pk > 0 ORDER BY pk").all().map(r => r.name), ['sleutel', 'deel', 'id']);
  assert.match(o.db.prepare("SELECT sql FROM sqlite_master WHERE name='kv_deel'").get().sql, /WITHOUT ROWID/);
  // lees zelf: null zonder rij en bij een grafsteen, en een blob alleen ontsleuteld
  assert.equal(m.deelrijen.lees(o.db, 'nergens'), null);
  o.up.run('blob', '[1]', ++o.ver);
  assert.deepEqual(m.deelrijen.lees(o.db, 'blob'), { tekst: '[1]', memo: null });
  o.weg.run('proefNest', ++o.ver);
  assert.equal(m.deelrijen.lees(o.db, 'proefNest'), null);
});

test('de codec: index, vorm en plek', () => {
  const { isIndex, vormVan, plek, SKELET } = motor(null).codec;
  assert.equal(SKELET, '#');
  assert.deepEqual(['0', '7', '4294967294', '4294967295', '01', '-0', '1e3', '', ' 1'].map(isIndex),
    [true, true, true, false, false, false, false, false, false]);
  assert.deepEqual([[], {}, Object.create(null), 5, null, 'x', new Date(0), { toJSON() {} }, Object.create([])].map(vormVan),
    ['lijst', 'kaart', 'kaart', null, null, null, null, null, null]);
  const w = Object.create(null);
  w[''] = { a: { b: [1] }, c: 5 };
  assert.deepEqual(plek(w, ['a', 'b']), { h: w[''].a, k: 'b', c: [1] });
  assert.deepEqual(plek(w, []), { h: w, k: '', c: w[''] });
  assert.equal(plek(w, ['c', 'd']), null);
  assert.equal(plek(w, ['a', 'x']), null);
  assert.equal(plek(w, ['constructor', 'name']), null, 'alleen eigen sleutels');
});

test('bijzondere ids staan als eigen rij en komen letterlijk terug', () => {
  for (const sleutel of [null, SLEUTEL]) {
    const m = motor(sleutel), o = opslag(m), c = {};
    const ids = ['\u0000', '__proto__', '4294967294', '4294967295', '0', '01', '', '#', '日本', '\ud83d\ude00', 'a\u0000b', '"\\'];
    ids.forEach((k, i) => zet(c, k, i % 2 ? [i, -0, 1e21] : { [k]: '\ud800' }));
    const p = bewaar(m, o, 'proefKaart', c);
    assert.deepEqual(p.delen, ['']);
    assert.deepEqual(rijen(o, 'proefKaart').filter(r => r.deel === '').map(r => r.id).sort(), [...ids].sort());
    const tekst = m.lezer.leesKvTekst(o.db, 'proefKaart');
    assert.equal(tekst, JSON.stringify(c));
    assert.deepEqual(Object.keys(JSON.parse(tekst)), Object.keys(c));
    assert.equal(Object.getPrototypeOf(JSON.parse(tekst)), Object.prototype, '__proto__ bleef een eigen sleutel');
  }
});

test('plan: vreemde vormen blijven bytegelijk en worden niet gesplitst', () => {
  const m = motor(null), o = opslag(m);
  const proef = (naam, x, delen) => {
    const p = bewaar(m, o, naam, x);
    assert.deepEqual(p.delen, delen, naam);
    assert.equal(m.lezer.leesKvTekst(o.db, naam), JSON.stringify(x), naam);
    assert.equal(p.lengte, JSON.stringify(x).length, naam);
  };
  // een gedeelde houder komt twee keer in de tekst: dat deel blijft in het skelet
  const h = { kaart: { a: 1 }, lijst: [1] };
  proef('proefNest', { diep: h, ook: h, kaart: { b: 2 } }, ['kaart']);
  // dezelfde container op twee plekken is wel veilig: de houders verschillen
  const c = { a: 1 };
  proef('proefNest', { kaart: c, diep: { kaart: c } }, ['kaart', 'diep.kaart']);
  // undefined, een functie en een symbool vallen weg uit een kaart en worden null in een lijst
  proef('proefNest', { kaart: { a: undefined, b: 1, f() {}, s: Symbol('s') }, lijst: [undefined, () => 1, 2] }, ['lijst', 'kaart']);
  // een eigen toJSON, een niet-gewoon prototype of een Date: niet splitsen
  proef('proefNest', { kaart: { a: 1, toJSON() { return 'x'; } }, lijst: Object.assign(Object.create(Array.prototype), {}) }, []);
  proef('proefNest', { kaart: new Date(0), lijst: Object.create({ erf: 1 }) }, []);
  proef('proefKaart', Object.assign(Object.create(null), { a: 1, b: [2] }), ['']);
  proef('proefLijst', [1, , 3], ['']);
  // een lid met toJSON: JSON.stringify geeft hem zijn eigen sleutel, los zou het '' zijn
  class Stempel { constructor(n) { this.n = n; } toJSON(k) { return { n: this.n, onder: k }; } }
  proef('proefKaart', { a: new Stempel(1), b: { gewoon: true } }, []);
  proef('proefLijst', [1, new Stempel(2)], []);
  proef('proefNest', { kaart: { a: 1, b: new Stempel(3) }, lijst: [1], diep: { kaart: { c: new Date(0) }, lijst: [Object.create({ toJSON: k => k })] } }, ['lijst']);
  assert.deepEqual(bewaar(m, o, 'proefKaart', { a: 1 }).delen, ['']);
  // daarna toch een toJSON: het deel gaat terug in het skelet en zijn rijen weg
  const terug = m.deelrijen.plan('proefKaart', { a: new Stempel(4), b: 2 }, m.deelrijen.lees(o.db, 'proefKaart').memo);
  assert.deepEqual([terug.delen, terug.wegDelen, terug.zet.length], [[], [''], 0]);
  commit(m, o, 'proefKaart', terug);
  assert.equal(m.lezer.leesKvTekst(o.db, 'proefKaart'), '{"a":{"n":4,"onder":"a"},"b":2}');
  assert.equal(rijen(o, 'proefKaart').length, 1);
  // een BigInt met toJSON ook
  Object.defineProperty(BigInt.prototype, 'toJSON', { value(k) { return 'b' + k; }, configurable: true, writable: true });
  try { proef('proefLijst', [1, 2n], []); proef('proefKaart', { a: 1n }, []); } finally { delete BigInt.prototype.toJSON; }
  // een toJSON op Object.prototype: geen enkel deel gesplitst, de tekst blijft exact
  Object.defineProperty(Object.prototype, 'toJSON', { value() { return { omgezet: Object.keys(this).length }; }, configurable: true, writable: true });
  try {
    proef('proefNest', { kaart: { a: 1, b: 2 }, lijst: [1] }, []);
    proef('proefKaart', { a: 1 }, []);
  } finally { delete Object.prototype.toJSON; }
  /* JSON.rawJSON: JSON.stringify zet de ruwe tekst letterlijk neer, en samenstellen ontleedt
     en serialiseert opnieuw. In de gevallen hieronder ('1.0', een escape, 1e400, 1E2, 2.50)
     komt die tekst dan niet letterlijk terug en splitst het plan niet: een lid gaat met zijn
     deel terug in het skelet, en een skelet dat zo niet canoniek is, houdt de hele collectie.
     Een canonieke ('1', 'true') mag gewoon. Een rawJSON is geen container. */
  const R = JSON.rawJSON;
  proef('proefKaart', { a: R('1.0'), b: 2 }, []);
  proef('proefKaart', { a: { x: R('"\\u0041"') }, b: 2 }, []);
  proef('proefKaart', { a: R('1e400') }, []);
  proef('proefKaart', { a: R('1'), b: [R('true')] }, ['']);
  proef('proefLijst', [1, R('1E2')], []);
  proef('proefNest', { kaart: { a: { n: 1 } }, z: R('1.0') }, []);
  proef('proefNest', { kaart: { a: 1 }, lijst: [R('2.50')] }, []);
  proef('proefNest', { kaart: R('1'), lijst: [1] }, ['lijst']);
  // met een memo: alleen een nieuwe of gewijzigde tekst telt, en dan gaat het deel terug in het skelet
  bewaar(m, o, 'proefKaart', { a: 1, b: 2 });
  const memo = () => m.deelrijen.lees(o.db, 'proefKaart').memo;
  const rauw = m.deelrijen.plan('proefKaart', { a: 1, b: R('2.0') }, memo());
  assert.deepEqual([rauw.delen, rauw.wegDelen, rauw.zet.length, rauw.skelet], [[], [''], 0, '{"a":1,"b":2.0}']);
  commit(m, o, 'proefKaart', rauw);
  assert.equal(m.lezer.leesKvTekst(o.db, 'proefKaart'), '{"a":1,"b":2.0}');
  // het skelet in het memo is dan niet canoniek; de volgende save rekent zijn eigen skelet uit ('{}') en splitst weer
  const weer = m.deelrijen.plan('proefKaart', { a: 1, b: 3 }, memo());
  assert.deepEqual([weer.delen, weer.skelet, weer.skeletNieuw, weer.zet.length], [[''], '{}', true, 2]);
  /* Het skelet wordt bij elk plan dat splitst getoetst, ook als het letterlijk dat uit het memo
     is: de commit zonder gesplitst deel hieronder schreef de hele tekst ongetoetst als skelet. */
  bewaar(m, o, 'proefNest', { kaart: {}, z: R('1.0') });
  const nestMemo = m.deelrijen.lees(o.db, 'proefNest').memo;
  assert.equal(nestMemo.skelet, '{"kaart":{},"z":1.0}');
  const zelfde = m.deelrijen.plan('proefNest', { kaart: { a: 1 }, z: R('1.0') }, nestMemo);
  assert.deepEqual([zelfde.delen, zelfde.skelet, zelfde.zet.length], [[], '{"kaart":{"a":1},"z":1.0}', 0]);
});

/* De save geeft het plan per lid serialiseerLid mee (server/db/mutatietracker.js). Die moet voor
   elk lid de tekst geven die JSON.stringify er in de hele tekst voor neerzet; de hele tekst
   pelt alleen de wortel, een lid blijft dus zoals het in de container staat. */
test('serialiseerLid geeft de tekst van JSON.stringify: voor een ruw lid, een bevroren fragment, een lid dat een trackerproxy is en een proxy dieper in een lid, ook onder de naam trustEvidence', () => {
  const tracker = require('../server/db/mutatietracker'), { certifieer } = require('../server/lib/immutable-json');
  const { isProxy } = require('node:util').types;
  const vast = Object.freeze({ id: 'f', in: Object.freeze([1, 'a', null]) });
  assert.equal(certifieer(vast), true);
  const data = tracker.bewaak({ c: { a: { x: JSON.rawJSON('1.0') }, b: vast, d: { t: new Date(0) } } });
  const ref = data.c.a;   // een gelezen verwijzing
  assert.equal(isProxy(ref), true);
  const leden = [{ x: JSON.rawJSON('1.0') }, ref, { in: ref }, [ref, 1], vast, data.c.b, { v: vast, w: [vast] }, data.c.d,
    [1, undefined, () => 1], 'tekst', -0, null, undefined];
  for (const naam of ['trustEvidence', 'andere']) for (const lid of leden) assert.equal(tracker.serialiseerLid(lid, naam), JSON.stringify(lid), naam);
  // waar het om gaat: achter de proxy is de JSON.rawJSON een gewoon object, en zo staat hij ook in de hele tekst
  for (const naam of ['trustEvidence', 'andere'])
    assert.deepEqual([{ x: JSON.rawJSON('1.0') }, ref, { in: ref }].map(lid => tracker.serialiseerLid(lid, naam)),
      ['{"x":1.0}', '{"x":{"rawJSON":"1.0"}}', '{"in":{"x":{"rawJSON":"1.0"}}}']);
  assert.equal(tracker.serialiseerVoorOpslag(data.c, 'andere'), '{"a":{"x":1.0},"b":' + JSON.stringify(vast) + ',"d":{"t":"1970-01-01T00:00:00.000Z"}}');
});

/* ---------- 3. de gebonden kluis ---------- */
test('kluis: gebonden versleuteling opent alleen op dezelfde plek; zonder sleutel platte tekst', () => {
  const met = motor(SLEUTEL), zonder = motor(null), D = met.deelrijen;
  const plek = D.aad('s', 'd', '1');
  assert.equal(plek, 'kv_deel\u0000s\u0000d\u00001');
  const x = met.kluis.versleutelGebonden('{"a":1}', plek);
  assert.match(x, /^RTGENC3:/);
  assert.notEqual(met.kluis.versleutelGebonden('{"a":1}', plek), x, 'een verse iv per waarde');
  assert.equal(met.kluis.ontsleutelGebonden(x, plek), '{"a":1}');
  for (const ander of [D.aad('t', 'd', '1'), D.aad('s', 'e', '1'), D.aad('s', 'd', '2'), D.aad('s', 'd', '1 '), 'kv_deel']) {
    assert.throws(() => met.kluis.ontsleutelGebonden(x, ander), /auth|Unsupported state/i, JSON.stringify(ander));
  }
  // de oude, ongebonden vorm gaat op een gebonden plek niet door
  assert.throws(() => met.kluis.ontsleutelGebonden(met.kluis.versleutel('{"a":1}'), plek), /Ongebonden/);
  // ongebonden lezen laat hem als tekst staan, en die is geen JSON: hard, niet stil
  assert.equal(met.kluis.ontsleutel(x), x);
  assert.throws(() => JSON.parse(met.kluis.ontsleutel(x)), SyntaxError);
  assert.equal(met.kluis.ontsleutelGebonden('{"a":1}', plek), '{"a":1}');
  assert.equal(zonder.kluis.versleutelGebonden('{"a":1}', plek), '{"a":1}');
  assert.throws(() => zonder.kluis.ontsleutelGebonden(x, plek), /RTG_ENC_KEY/);
  // de bestaande vorm is onveranderd, en een kopregel gaat er ongemoeid doorheen
  assert.equal(met.kluis.ontsleutel(met.kluis.versleutel('t')), 't');
  assert.match(met.kluis.versleutel('t'), /^RTGENC1:/);
  assert.equal(zonder.kluis.versleutel('t'), 't');
  const kop = D.maakKop(3, ['kaart']);
  assert.equal(met.kluis.ontsleutel(kop), kop);
  assert.equal(D.maakKop(42, ['a', '"\u2028', '']), 'RTGDEEL1:' + JSON.stringify({ v: 42, delen: ['a', '"\u2028', ''] }));
  assert.deepEqual(D.leesKop(D.maakKop(7, [])), { v: 7, delen: [] });
});

test('rijen: een verplaatste of verwisselde rij gaat niet open', () => {
  const m = motor(SLEUTEL), o = opslag(m);
  bewaar(m, o, 'proefNest', { kaart: { a: 1, b: 2 }, lijst: [1, 2] });
  bewaar(m, o, 'proefKaart', { a: 1, b: 2 });
  const val = (s, d, id) => o.db.prepare('SELECT val FROM kv_deel WHERE sleutel=? AND deel=? AND id=?').get(s, d, id).val;
  const zetVal = (s, d, id, v) => o.db.prepare('UPDATE kv_deel SET val=? WHERE sleutel=? AND deel=? AND id=?').run(v, s, d, id);
  const goed = JSON.stringify({ kaart: { a: 1, b: 2 }, lijst: [1, 2] });
  assert.equal(m.lezer.leesKvTekst(o.db, 'proefNest'), goed);
  const gevallen = [
    ['kaart a <-> kaart b', ['proefNest', 'kaart', 'a'], ['proefNest', 'kaart', 'b']],
    ['lijst 0 <-> kaart a', ['proefNest', 'lijst', '0'], ['proefNest', 'kaart', 'a']],
    ['skelet <-> lid', ['proefNest', '#', '#'], ['proefNest', 'lijst', '1']],
    ['andere sleutel', ['proefNest', 'kaart', 'a'], ['proefKaart', '', 'a']]
  ];
  for (const [wat, a, b] of gevallen) {
    const va = val(...a), vb = val(...b);
    zetVal(...a, vb); zetVal(...b, va);
    assert.throws(() => m.lezer.leesKvTekst(o.db, 'proefNest'), /auth|Unsupported state/i, wat);
    zetVal(...a, va); zetVal(...b, vb);
    assert.equal(m.lezer.leesKvTekst(o.db, 'proefNest'), goed, wat + ' teruggezet');
  }
});

/* ---------- 4. de oudere lader ---------- */
// oudeLader: server/db/sqlite.js:68-82 op 00471984, zie test/lib/deelrijen-reeks.js
test('de lader van 00471984 weigert een omgezette opslag, met en zonder sleutel', () => {
  for (const sleutel of [null, SLEUTEL]) {
    const m = motor(sleutel), o = opslag(m);
    o.up.run('gewoon', m.kluis.versleutel('{"a":1}'), ++o.ver);
    assert.deepEqual(oudeLader(o.db, m.kluis), { gewoon: { a: 1 } }, 'zonder omzetting laadt hij');
    bewaar(m, o, 'proefNest', { kaart: {}, lijst: [] });
    assert.throws(() => oudeLader(o.db, m.kluis), SyntaxError);
    assert.ok(m.deelrijen.isKop(o.db.prepare("SELECT val FROM kv WHERE key='proefNest'").get().val));
    // ook een collectie zonder gesplitst deel staat als kopregel: nooit stil leeg
    const o2 = opslag(m);
    const p = bewaar(m, o2, 'proefNest', { kaart: 5 });
    assert.deepEqual(p.delen, []);
    assert.throws(() => oudeLader(o2.db, m.kluis), SyntaxError);
    assert.equal(m.lezer.leesKvTekst(o2.db, 'proefNest'), '{"kaart":5}');
  }
});

/* ---------- 5. de trigger ---------- */
test('de trigger weigert een hele blob op een omgezette sleutel', () => {
  const m = motor(null), o = opslag(m), D = m.deelrijen;
  const gemerkt = () => o.db.prepare('SELECT sleutel FROM kv_deel_merk ORDER BY sleutel').all().map(r => r.sleutel);
  const triggers = () => o.db.prepare("SELECT name FROM sqlite_master WHERE type='trigger' ORDER BY name").all().map(t => t.name);
  // zonder merk geen trigger: hun WHEN kopieert NEW.val, ook als er niets omgezet is
  assert.deepEqual(triggers(), []);
  o.up.run('proefNest', '{"x":1}', ++o.ver);
  // een plan zonder memo zet om, en merkt de sleutel en zet de triggers aan in dezelfde transactie
  o.db.exec('BEGIN IMMEDIATE');
  D.schrijf(o.db, D.plan('proefNest', { kaart: {}, lijst: [] }, null));
  o.db.exec('ROLLBACK');
  assert.deepEqual([triggers(), gemerkt()], [[], []], 'een ROLLBACK neemt merk en triggers mee terug');
  bewaar(m, o, 'proefNest', { kaart: { a: 1 }, lijst: [2] });
  assert.deepEqual(gemerkt(), ['proefNest']);
  assert.deepEqual(triggers(), ['kv_deel_kop_bij', 'kv_deel_kop_in']);
  // een plan met memo merkt niet opnieuw (en hoeft dat niet)
  const p = D.plan('proefNest', { kaart: { a: 1 }, lijst: [2, 3] }, D.lees(o.db, 'proefNest').memo);
  assert.equal(p.alles, false);
  commit(m, o, 'proefNest', p);
  // nog niet gemerkt: een blob mag
  o.up.run('proefKaart', '{"a":1}', ++o.ver);
  o.db.prepare('INSERT INTO kv_deel_merk(sleutel) VALUES(?)').run('proefLijst');
  assert.deepEqual(gemerkt(), ['proefLijst', 'proefNest']);
  const goed = JSON.stringify({ kaart: { a: 1 }, lijst: [2, 3] });
  for (const blob of ['{"kaart":{}}', '[]', 'RTGENC1:abc', 'rtgdeel1:{"v":1,"delen":[]}', 'RTGDEEL1', ' RTGDEEL1:{}', '']) {
    assert.throws(() => o.up.run('proefNest', blob, 99), /hele blob op een omgezette collectie/, 'up ' + JSON.stringify(blob));
    assert.throws(() => o.db.prepare('UPDATE kv SET val=? WHERE key=?').run(blob, 'proefNest'), /hele blob/, 'update');
    assert.throws(() => o.db.prepare('INSERT INTO kv(key,val,ver) VALUES(?,?,?)').run('proefLijst', blob, 99), /hele blob/, 'insert');
  }
  // in een transactie valt de schrijver hard om; de opslag blijft wat hij was
  o.db.exec('BEGIN IMMEDIATE');
  assert.throws(() => o.up.run('proefNest', '{}', 100), /hele blob/);
  o.db.exec('ROLLBACK');
  assert.equal(m.lezer.leesKvTekst(o.db, 'proefNest'), goed);
  assert.equal(o.db.prepare("SELECT count(*) AS n FROM kv WHERE key='proefLijst'").get().n, 0);
  // wel: een kopregel, een grafsteen (val NULL), een ander veld, en een blob op een andere sleutel
  o.up.run('proefNest', D.maakKop(101, ['kaart', 'lijst']), 101);
  o.db.prepare('UPDATE kv SET ver=? WHERE key=?').run(102, 'proefNest');
  assert.equal(m.lezer.leesKvTekst(o.db, 'proefNest'), goed);
  o.up.run('proefKaart', '{"b":2}', 103);
  // een hernoeming naar een omgezette sleutel is ook een hele blob op die sleutel
  assert.throws(() => o.db.prepare("UPDATE kv SET key='proefLijst' WHERE key='proefKaart'").run(), /hele blob/);
  o.db.prepare("UPDATE kv SET key='proefAnders' WHERE key='proefKaart'").run();
  o.weg.run('proefNest', 104);
  assert.equal(m.lezer.leesKvTekst(o.db, 'proefNest'), null);
  // het schema opnieuw: met een merk blijven de triggers, zonder merk gaan ze weg
  D.schema(o.db);
  assert.deepEqual(triggers(), ['kv_deel_kop_bij', 'kv_deel_kop_in']);
  o.db.exec('DELETE FROM kv_deel_merk');
  D.schema(o.db);
  assert.deepEqual(triggers(), []);
  o.up.run('proefNest', '{"x":2}', 105);
});

/* ---------- samenstellen faalt gesloten ---------- */
test('samenstellen faalt gesloten op elk ontbrekend of los stuk', () => {
  const m = motor(null), D = m.deelrijen;
  const o = opslag(m);
  bewaar(m, o, 'proefNest', { kaart: { a: 1, b: 2 }, lijst: [1, 2], diep: { kaart: {} } });
  const kop = o.db.prepare("SELECT val FROM kv WHERE key='proefNest'").get().val;
  const basis = rijen(o, 'proefNest');
  const goed = D.samenstel('proefNest', kop, basis.map(r => ({ ...r })));
  assert.equal(goed.tekst, JSON.stringify({ kaart: { a: 1, b: 2 }, lijst: [1, 2], diep: { kaart: {} } }));
  const met = f => { const rs = basis.map(r => ({ ...r })); f(rs); return rs; };
  const zonder = (deel, id) => met(rs => rs.splice(rs.findIndex(r => r.deel === deel && r.id === id), 1));
  const r = (deel, id) => rs => rs.find(x => x.deel === deel && x.id === id);
  const gevallen = [
    ['geen skelet', kop, zonder('#', '#'), /geen skelet/],
    ['twee skeletten', kop, met(rs => rs.push({ deel: '#', id: '#2', volg: 0, val: '{}' })), /geen skelet/],
    ['los deel', kop, met(rs => rs.push({ deel: 'onbekend', id: 'x', volg: 0, val: '1' })), /buiten de kopregel/],
    ['rij van een niet gesplitst deel', D.maakKop(1, ['kaart']), basis, /buiten de kopregel/],
    ['gat in de lijst', kop, zonder('lijst', '0'), /kloppen niet/],
    ['lijst-volg is geen index', kop, met(rs => { r('lijst', '1')(rs).volg = 5; }), /kloppen niet/],
    ['dubbele volg in een kaart', kop, met(rs => { r('kaart', 'b')(rs).volg = r('kaart', 'a')(rs).volg; }), /kloppen niet/],
    ['niet-geheel volg', kop, met(rs => { r('kaart', 'b')(rs).volg = 1.5; }), /kloppen niet/],
    ['negatieve volg', kop, met(rs => { r('kaart', 'a')(rs).volg = -1; }), /kloppen niet/],
    ['dubbel id', kop, met(rs => rs.push({ ...r('kaart', 'a')(rs), volg: 9 })), /kloppen niet/],
    ['een rij die twee leden smokkelt', kop, met(rs => { r('kaart', 'a')(rs).val = '1,"x":3'; }), /geen lid/],
    ['een lijstrij die twee leden smokkelt', kop, met(rs => { r('lijst', '0')(rs).val = '1,7'; }), /geen lid/],
    // evenveel leden als rijen: de rij van a zet b nog eens, met een andere waarde
    ['een kaartrij die een ander bestaand lid overschrijft', kop, met(rs => { r('kaart', 'a')(rs).val = '1,"b":9'; }), /geen lid/],
    ['een lijstrij die de lijst sluit en heropent', kop, met(rs => { r('lijst', '0')(rs).val = '1],"kaart":[2'; }), /geen lid/],
    ['een rij die geen JSON is', kop, met(rs => { r('kaart', 'b')(rs).val = '{'; }), /geen lid/],
    ['een lege rij', kop, met(rs => { r('lijst', '1')(rs).val = ''; }), /geen lid/],
    ['kop noemt een onbekend deel', D.maakKop(1, ['kaart', 'lijst', 'diep.kaart', 'nergens']), basis, /past niet/],
    ['skeletcontainer niet leeg', kop, met(rs => { r('#', '#')(rs).val = '{"kaart":{"a":0},"lijst":[],"diep":{"kaart":{}}}'; }), /past niet/],
    ['skeletcontainer van het verkeerde type', kop, met(rs => { r('#', '#')(rs).val = '{"kaart":[],"lijst":[],"diep":{"kaart":{}}}'; }), /past niet/],
    ['skeletcontainer ontbreekt', kop, met(rs => { r('#', '#')(rs).val = '{"lijst":[],"diep":{"kaart":{}}}'; }), /past niet/],
    ['kopregel zonder versie', 'RTGDEEL1:{"delen":[]}', basis, /ongeldige kopregel/],
    ['kopregel met dubbel deel', D.maakKop(1, ['kaart', 'kaart']), basis, /ongeldige kopregel/],
    ['geen kopregel', '{"v":1,"delen":[]}', basis, /ongeldige kopregel/]
  ];
  for (const [wat, k, rs, fout] of gevallen) assert.throws(() => D.samenstel('proefNest', k, rs), fout, wat);
  assert.throws(() => D.samenstel('nietGeregistreerd', kop, basis), /niet geregistreerd/);
  assert.throws(() => D.plan('nietGeregistreerd', {}, null), /niet geregistreerd/);
  // de volgorde van binnenkomst doet er niet toe; de volg wel
  assert.equal(D.samenstel('proefNest', kop, basis.map(r => ({ ...r })).reverse()).tekst, goed.tekst);
  /* Een toJSON die NA de commit op een prototype komt: het blobpad geeft de opgeslagen bytes
     terug, samenstellen serialiseert opnieuw en zou hem toepassen. Dan gooit het. Een kaart met
     lijsten als leden (Array.prototype) en een met gewone objecten (Object.prototype). */
  bewaar(m, o, 'proefKaart', { x: [1, 2], y: { z: [3] } });
  const tekst = '{"x":[1,2],"y":{"z":[3]}}', lees = () => D.lees(o.db, 'proefKaart').tekst;
  assert.equal(lees(), tekst);
  for (const proto of [Array.prototype, Object.prototype]) {
    Object.defineProperty(proto, 'toJSON', { value() { return 'ANDERS'; }, configurable: true, writable: true });
    try {
      assert.throws(lees, proto === Array.prototype ? /toJSON op een prototype/ : /toJSON op een prototype|past niet/);
      assert.throws(() => m.lezer.leesKvTekst(o.db, 'proefKaart'), /deelrijen: proefKaart/);
    } finally { delete proto.toJSON; }
  }
  // een skelet zonder delen geeft zijn eigen bytes terug: daar is niets opnieuw geserialiseerd
  const heel = D.plan('proefKaart', { a: new Date(0) }, null);
  commit(m, o, 'proefKaart', heel);
  Object.defineProperty(Array.prototype, 'toJSON', { value() { return 'ANDERS'; }, configurable: true, writable: true });
  try { assert.equal(lees(), '{"a":"1970-01-01T00:00:00.000Z"}'); } finally { delete Array.prototype.toJSON; }
});

test('kv-lezer: via een pad alleen-lezen, grafsteen en ontbrekende sleutel geven null, een blob wordt ontsleuteld', () => {
  const m = motor(SLEUTEL);
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'deelrijen-'));
  try {
    const bestand = path.join(map, 'store.db'), o = opslag(m, bestand);
    const x = { kaart: { '\ud800': [1e21, -0], __proto__: null }, lijst: [{}] };
    zet(x.kaart, '__proto__', { eigen: true });
    // de losse surrogaat als sleutel: die kaart blijft in het skelet, de lijst niet
    assert.deepEqual(bewaar(m, o, 'proefNest', x).delen, ['lijst']);
    o.up.run('blob', m.kluis.versleutel('{"b":1}'), ++o.ver);
    o.up.run('weg', m.kluis.versleutel('{}'), ++o.ver);
    o.weg.run('weg', ++o.ver);
    o.db.close();
    assert.equal(m.lezer.leesKvTekst(bestand, 'proefNest'), JSON.stringify(x));
    assert.ok(Object.hasOwn(JSON.parse(m.lezer.leesKvTekst(bestand, 'proefNest')).kaart, '__proto__'));
    assert.equal(m.lezer.leesKvTekst(bestand, 'blob'), '{"b":1}');
    assert.equal(m.lezer.leesKvTekst(bestand, 'weg'), null);
    assert.equal(m.lezer.leesKvTekst(bestand, 'nergens'), null);
    const elders = path.join(map, 'bestaat-niet.db');
    assert.throws(() => m.lezer.leesKvTekst(elders, 'proefNest'), /unable to open/);
    assert.equal(fs.existsSync(elders), false, 'alleen-lezen maakt geen bestand aan');
    const db = new DatabaseSync(bestand, { readOnly: true });
    try {
      const rij = db.prepare("SELECT val FROM kv WHERE key='proefNest'").get();
      assert.equal(m.lezer.kvTekst(db, 'proefNest', rij.val), JSON.stringify(x));
      assert.equal(m.lezer.kvTekst(db, 'blob', m.kluis.versleutel('[2]')), '[2]');
      assert.equal(m.lezer.kvTekst(db, 'proefNest', null), null);
    } finally { db.close(); }
  } finally { fs.rmSync(map, { recursive: true, force: true }); }
});

test('kv-lezer zonder registratie: de soort komt uit het skelet, de kluis gaat mee als argument', () => {
  const m = motor(SLEUTEL), o = opslag(m), kaal = motor(null, false);
  const kaart = { z: [1], '': 'leeg' };
  zet(kaart, '__proto__', { eigen: true });
  const x = {
    proefNest: { kaart: { b: 1, a: [2] }, lijst: ['x', { y: 1 }], diep: { kaart: { c: { d: 4 } }, lijst: [null, 'n'] } },
    proefKaart: kaart, proefLijst: [[1], 'twee', 3]
  };
  const delen = Object.fromEntries(Object.entries(x).map(([naam, w]) => [naam, bewaar(m, o, naam, w).delen.length]));
  assert.deepEqual(delen, { proefNest: 4, proefKaart: 1, proefLijst: 1 });
  assert.equal(kaal.deelrijen.geregistreerd('proefNest'), false);
  for (const [naam, w] of Object.entries(x)) assert.equal(kaal.lezer.leesKvTekst(o.db, naam, m.kluis), JSON.stringify(w), naam);
  assert.ok(Object.hasOwn(JSON.parse(kaal.lezer.leesKvTekst(o.db, 'proefKaart', m.kluis)), '__proto__'));
  // zonder de sleutel gaat een gebonden rij niet open: de eigen kluis van kaal heeft er geen
  assert.throws(() => kaal.lezer.leesKvTekst(o.db, 'proefLijst'), /RTG_ENC_KEY ontbreekt/);
  // alle rijen: grafsteen en een gewiste rij met een val geven null, de val zelf gaat nooit mee
  o.up.run('blob', m.kluis.versleutel('{"b":1}'), ++o.ver);
  o.up.run('weg', m.kluis.versleutel('{}'), ++o.ver);
  o.weg.run('weg', ++o.ver);
  o.db.prepare('INSERT INTO kv(key,val,ver,deleted) VALUES(?,?,?,1)').run('half', m.kluis.versleutel('[1]'), ++o.ver);
  const alles = kaal.lezer.kvTeksten(o.db, m.kluis);
  const ver = Object.fromEntries(o.db.prepare('SELECT key, ver FROM kv').all().map(r => [r.key, r.ver]));
  assert.deepEqual(alles.map(r => Object.keys(r).join()), alles.map(() => 'key,ver,deleted,tekst'));
  assert.deepEqual(alles.map(r => [r.key, r.ver, r.deleted, r.tekst]), [
    ['blob', ver.blob, 0, '{"b":1}'], ['half', ver.half, 1, null],
    ...['proefKaart', 'proefLijst', 'proefNest'].map(n => [n, ver[n], 0, JSON.stringify(x[n])]), ['weg', ver.weg, 1, null]]);
  // kvTekst met een kopregel leest de rij opnieuw: weg, een grafsteen of intussen een blob
  const kop = o.db.prepare("SELECT val FROM kv WHERE key='proefLijst'").get().val;
  assert.equal(kaal.lezer.kvTekst(o.db, 'nergens', kop, m.kluis), null);
  assert.equal(kaal.lezer.kvTekst(o.db, 'blob', kop, m.kluis), '{"b":1}');
  o.weg.run('proefLijst', ++o.ver);
  assert.equal(kaal.lezer.kvTekst(o.db, 'proefLijst', kop, m.kluis), null);
  assert.equal(kaal.lezer.leesKvTekst(o.db, 'proefLijst', m.kluis), null);
});

test('kv-lezer zonder registratie faalt gesloten op een skelet dat niet past', () => {
  const m = motor(null), kaal = motor(null, false);
  const met = (naam, w, skelet) => {
    const o = opslag(m);
    bewaar(m, o, naam, w);
    if (skelet === undefined) o.db.prepare("DELETE FROM kv_deel WHERE deel = '#'").run();
    else o.db.prepare("UPDATE kv_deel SET val = ? WHERE deel = '#'").run(skelet);
    return () => kaal.lezer.leesKvTekst(o.db, naam);
  };
  const nest = { kaart: { a: 1 }, lijst: [1], diep: { kaart: { b: 2 }, lijst: [3] } };
  const gevallen = [
    ['een getal op de plek van een deel', met('proefNest', nest, '{"kaart":5,"lijst":[],"diep":{"kaart":{},"lijst":[]}}'), /past niet/],
    ['null op de plek van een deel', met('proefNest', nest, '{"kaart":null,"lijst":[],"diep":{"kaart":{},"lijst":[]}}'), /past niet/],
    ['het pad ontbreekt', met('proefNest', nest, '{"lijst":[],"diep":{"kaart":{},"lijst":[]}}'), /past niet/],
    ['het pad loopt door een getal', met('proefNest', nest, '{"kaart":{},"lijst":[],"diep":7}'), /past niet/],
    ['een tekst als hele collectie', met('proefKaart', { a: 1 }, '"ab"'), /past niet/],
    ['een lijst waar de kaart stond', met('proefKaart', { a: 1, b: 2 }, '[]'), /kloppen niet/],
    ['geen skelet', met('proefKaart', { a: 1 }), /geen skelet/]
  ];
  for (const [wat, lees, fout] of gevallen) assert.throws(lees, fout, wat);
  // een gave omgezette collectie leest dezelfde lezer gewoon
  assert.equal(met('proefNest', nest, '{"kaart":{},"lijst":[],"diep":{"kaart":{},"lijst":[]}}')(), JSON.stringify(nest));
  // ook zonder registratie is een rij precies een lid: de rij van a kan b niet overschrijven
  const o = opslag(m);
  bewaar(m, o, 'proefKaart', { a: 1, b: 2 });
  o.db.prepare("UPDATE kv_deel SET val = ? WHERE sleutel = 'proefKaart' AND id = 'a'").run('1,"b":9');
  assert.throws(() => kaal.lezer.leesKvTekst(o.db, 'proefKaart'), /geen lid/);
});

test('kv-lezer leest kop en rijen uit een momentopname (via een pad of een open verbinding), ook als er tussendoor een commit landt', () => {
  const m = motor(null), map = fs.mkdtempSync(path.join(os.tmpdir(), 'deelrijen-'));
  try {
    const bestand = path.join(map, 'store.db'), o = opslag(m, bestand);
    o.db.exec('PRAGMA journal_mode=WAL');
    const oud = { a: 1, b: [2] }, nieuw = { a: 9, c: 3 };
    bewaar(m, o, 'proefKaart', oud);
    o.up.run('a-blob', '{"x":1}', ++o.ver);
    // de eerste rij (op sleutel) is de blob: tijdens het openen ervan landt een nieuwe commit
    let tussendoor = 0;
    const k = { ...m.kluis, ontsleutel: v => { if (!tussendoor++) bewaar(m, o, 'proefKaart', nieuw); return m.kluis.ontsleutel(v); } };
    const alles = m.lezer.kvTeksten(bestand, k);
    assert.equal(tussendoor > 0, true);
    assert.deepEqual(alles.map(r => [r.key, r.tekst]), [['a-blob', '{"x":1}'], ['proefKaart', JSON.stringify(oud)]]);
    assert.equal(m.lezer.leesKvTekst(bestand, 'proefKaart'), JSON.stringify(nieuw));
    // met een open verbinding buiten een transactie net zo: kvTeksten opent er zelf een
    const lezer = new DatabaseSync(bestand), terug = { a: 5 };
    tussendoor = 0;
    const k2 = { ...m.kluis, ontsleutel: v => { if (!tussendoor++) bewaar(m, o, 'proefKaart', terug); return m.kluis.ontsleutel(v); } };
    assert.deepEqual(m.lezer.kvTeksten(lezer, k2).map(r => [r.key, r.tekst]), [['a-blob', '{"x":1}'], ['proefKaart', JSON.stringify(nieuw)]]);
    assert.equal(lezer.isTransaction, false);
    // en in een transactie van de aanroeper geen tweede BEGIN; die blijft van hem
    lezer.exec('BEGIN');
    assert.equal(m.lezer.leesKvTekst(lezer, 'proefKaart'), JSON.stringify(terug));
    assert.equal(lezer.isTransaction, true);
    lezer.exec('COMMIT');
    lezer.close();
    o.db.close();
  } finally { fs.rmSync(map, { recursive: true, force: true }); }
});

/* kvTeksten leest alles of niets. Twee gereedschappen die er de hele opslag mee lezen, op een
   omgezette collectie: scripts/positieproef.js (leesOpslag) en scripts/doorbelasting.js (euros).
   Ze laden kv-lezer zelf: dat is hier de sleutelloze van de laatste motor(null). */
test('kvTeksten is alles of niets: positieproef en de doorbelastingsmeter lezen een omgezette collectie zoals dezelfde tekst als blob, en niets zodra een rij niet opent of niet samen te stellen is', () => {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'deelrijen-'));
  try {
    const KAART = { a: { prijs: 100 }, b: { prijs: 250, in: { totaal: 7 } } };
    const maak = (naam, sleutel, omgezet) => {
      const m = motor(sleutel), dir = path.join(map, naam), bestand = path.join(dir, 'store.db');
      fs.mkdirSync(dir);
      const o = opslag(m, bestand);
      if (omgezet) bewaar(m, o, 'proefKaart', KAART); else o.up.run('proefKaart', m.kluis.versleutel(JSON.stringify(KAART)), ++o.ver);
      o.up.run('gewoon', m.kluis.versleutel('{"totaal":300}'), ++o.ver);
      o.up.run('kapot', m.kluis.versleutel('geen json'), ++o.ver);
      return { o, dir, bestand };
    };
    const rijen = maak('rijen', null, true), blob = maak('blob', null, false), dicht = maak('dicht', SLEUTEL, true);
    for (const x of [rijen, blob, dicht]) x.o.db.close();
    const m = motor(null);
    const { leesOpslag } = require('../scripts/positieproef'), { euros } = require('../scripts/doorbelasting');
    // de omgezette collectie staat er, onder haar sleutel, zoals de blob
    assert.equal(m.lezer.kvTeksten(rijen.bestand).find(r => r.key === 'proefKaart').tekst, JSON.stringify(KAART));
    const uit = leesOpslag(rijen.dir);
    assert.deepEqual([uit.collecties.proefKaart, uit.collecties.gewoon, uit.onleesbaar], [KAART, { totaal: 300 }, ['kapot']]);
    assert.deepEqual(leesOpslag(blob.dir), uit);
    const geld = euros(rijen.bestand);
    assert.deepEqual([geld.rijen, geld.noemerCenten, geld.waaromGeen], [4, 657, null]);
    assert.deepEqual(euros(blob.bestand), geld);
    // versleuteld en hier geen sleutel: geen enkele rij, ook niet een deel van de lijst
    assert.throws(() => m.lezer.kvTeksten(dicht.bestand), /RTG_ENC_KEY ontbreekt/);
    assert.throws(() => leesOpslag(dicht.dir), /RTG_ENC_KEY ontbreekt/);
    const zonder = euros(dicht.bestand);
    assert.deepEqual([zonder.rijen, zonder.noemerCenten, zonder.perKlasse], [0, 0, null]);
    assert.match(zonder.waaromGeen, /de opslag was niet te lezen: .*RTG_ENC_KEY ontbreekt/);
    // een omgezette collectie zonder skelet: ook de gave blob ernaast telt dan niet meer
    const kv = new DatabaseSync(rijen.bestand);
    kv.prepare("DELETE FROM kv_deel WHERE sleutel = 'proefKaart' AND deel = '#'").run();
    kv.close();
    assert.throws(() => m.lezer.kvTeksten(rijen.bestand), /deelrijen: proefKaart: geen skelet/);
    assert.throws(() => leesOpslag(rijen.dir), /geen skelet/);
    const stuk = euros(rijen.bestand);
    assert.deepEqual([stuk.rijen, stuk.noemerCenten], [0, 0]);
    assert.match(stuk.waaromGeen, /de opslag was niet te lezen: deelrijen: proefKaart: geen skelet/);
  } finally { fs.rmSync(map, { recursive: true, force: true }); }
});

/* Het pad dat de meter ZELF leest (meet() roept euros() zonder argument aan). De toets hierboven geeft
   altijd een eigen bestand mee; hier krijgt fs.existsSync de vraag en antwoordt "bestaat niet", zodat de
   echte opslag ongelezen blijft. Dat het bestand daarna ook met dat pad wordt geopend, volgt uit de code
   (dezelfde `bron`), niet uit deze toets. */
test('de doorbelastingsmeter zonder argument: euros() vraagt precies naar server/data/store.db van deze repository, en zegt dat die er niet is', () => {
  const { euros } = require('../scripts/doorbelasting');
  const gevraagd = [], echt = fs.existsSync;
  fs.existsSync = p => { gevraagd.push(p); return false; };
  let leeg;
  try { leeg = euros(); } finally { fs.existsSync = echt; }
  assert.deepEqual(gevraagd, [path.join(__dirname, '..', 'server', 'data', 'store.db')]);
  assert.deepEqual([leeg.rijen, leeg.noemerCenten, leeg.perKlasse], [0, 0, null]);
  assert.match(leeg.waaromGeen, /^er is geen server\/data\/store\.db/);
});

test('registreer: alleen een geldige, niet geneste indeling; dezelfde nog eens mag, een andere niet', () => {
  const D = motor(null).deelrijen;
  const fout = [
    ['', { a: 'kaart' }], ['x\u0000', { a: 'kaart' }], [5, { a: 'kaart' }], ['x', {}], ['x', null],
    ['x', { '#': 'kaart' }], ['x', { a: 'boom' }], ['x', { 'a..b': 'kaart' }], ['x', { 'a.__proto__': 'kaart' }],
    ['x', { 'a\u0000': 'lijst' }], ['x', { a: 'kaart', 'a.b': 'lijst' }], ['x', { '': 'kaart', b: 'lijst' }],
    ['proefNest', { kaart: 'kaart' }], ['x\ud800', { a: 'kaart' }], ['x', { 'a.\udfff': 'kaart' }]
  ];
  for (const [naam, delen] of fout) assert.throws(() => D.registreer(naam, delen), Error, JSON.stringify([naam, delen]));
  assert.equal(D.geregistreerd('x'), false);
  D.registreer('proefNest', DELEN.proefNest);
  D.registreer('ab', { a: 'kaart', 'b.a': 'lijst', 'ab.c': 'kaart' });
  assert.equal(D.geregistreerd('ab'), true);
  assert.deepEqual(D.namen(), ['proefNest', 'proefKaart', 'proefLijst', 'ab']);
});

/* ---------- 7. de poort (toets 8): wie kv leest, leest via kv-lezer ---------- */
// Elke SELECT ... FROM kv in server/, scripts/ en test/ die val leest. Registreerbaar is
// trustEvidence plus elke naam die server/ bij deelrijen registreert; een sleutel uit een
// variabele (of alle sleutels) is willekeurig. Beide horen in kv-lezer. PG valt erbuiten.
const UITZONDERINGEN = [
  ['server/db/audit-sqlite.js', "bron: kv.prepare('SELECT val", 'keten, niet te wijzigen: vorm.eis laat alleen handelingLog, securityLog en apiSpoor door'],
  ['server/db/deelrijen.js', 'const LEES =', 'de motor zelf: kop en rijen in een statement'],
  ['server/db/sqlite.js', 'const rows = kvdb.prepare(', 'de lader van de opslag; stelt samen via deelrijen'],
  ['server/db/sqlite.js', 'lees: kvdb.prepare(', 'de leesvraag van de opslag; stelt samen via deelrijen of faalt luid op een kopregel (JSON.parse in de niet-geregistreerde tak)'],
  ['scripts/deelrijen-terug.js', 'const rij = db.prepare(', 'de terugrol: geeft de kopregel aan kvTekst'],
  ['scripts/deelrijen-terug.js', 'substr(val, 1, ?)', 'zoekt de kopregels, leest geen inhoud'],
  ['scripts/droogloop.js', 'length(val)', 'activiteitsbeeld: alleen versie en lengte'],
  ['scripts/droogloop.js', "for (const r of db.prepare('SELECT key, val", 'inhoudsbeeld: elke val gaat door kvTekst van kv-lezer; alleen een onleesbare rij telt ruw'],
  ['scripts/lib/voltooiwereld.js', 'val LIKE ?1', 'zoekt bewust in de ruwe bytes van kv en kv_deel'],
  ['test/audit-sqlite-weerbaar.test.js', 'p.codec.decode(', 'handelingLog door de auditcodec'],
  ['test/collectie-meervoudig-sqlite.test.js', 'lees: kv.prepare(', 'tweeling van de opslag op een eigen kv zonder kv_deel'],
  ['test/collectie-meervoudig-sqlite.test.js', 'rows: () =>', 'tweeling van de opslag: de ruwe rijen'],
  ['test/collectie-snelpad.test.js', '.map(r => ({ key: r.key, ver: r.ver,', 'het snelpad weigert een omgezette sleutel: de ruwe rij'],
  ['test/collectie-snelpad.test.js', 'const r = w.deps.verbinding()', 'idem, via uitStore van de wereld'],
  ['test/collectie-snelpad.test.js', 'lees: kv.prepare(', 'tweeling van de opslag op een eigen kv zonder kv_deel'],
  ['test/collectie-snelpad.test.js', 'zie: () => ({ rijen: kv.prepare(', 'tweeling van de opslag: de ruwe rijen'],
  ['test/collectie-snelpad.test.js', 'r = kv.prepare(', 'de ruwe rij op schijf naast de meta'],
  ['test/deelrijen-poort.test.js', 'const rauw =', 'bewust de ruwe kopregel'],
  ['test/deelrijen-sqlite.test.js', 'assert.equal(lj, w.kv()', 'bewust de ruwe kopregel'],
  ['test/sqlite-profile-phases.test.js', "get('trustEvidence')", 'een eigen :memory:-kv zonder kv_deel; meet de schrijfmeter'],
  ['test/sqlite-save-versie.test.js', 'const lees = key =>', 'de eigen sleutels groot, gedeeld en nieuw'],
  ['test/txledger-sqlite-rit.js', 'r ? r.val', 'de ruwe omvang van orders'],
  ['test/lib/deelrijen-reeks.js', 'const rows = db.prepare(', 'de lader van 00471984 zoals hij was'],
  ['test/lib/deelrijen-veegkind.js', 'const r = kv.prepare(', 'kijkt of orders en payBoekingen een kopregel dragen'],
  ['test/lib/deelrijen-wereld.js', 'const rij = kv.prepare(', 'de ruwe rij van de proefwereld']
];
// FROM kv, ook als main.kv, "kv", 'kv', `kv` of [kv], achter een komma (FROM meta, kv), als JOIN kv,
// of met de naad van twee letterlijken tussen FROM en kv ('... FROM ' + 'kv ...'); nooit kv_deel
// of kv_deel_merk.
const VAN_KV = String.raw`\b(?:FROM(?:\s+|\s*['"\`]\s*\+\s*['"\`]\s*)(?:[^\s,;()'"\`]+(?:\s+(?:AS\s+)?\w+)?\s*,\s*)*|JOIN\s+)(?:main\s*\.\s*)?(?:\\?["'\`\[])?kv\b`;
const IN_KV = new RegExp(VAN_KV, 'i');
// PostgreSQL ($1, ::cast) herkennen we aan de SQL zonder commentaar; een kolom die weg heet is gewoon SQL.
const PG = sql => /\$\d|::/.test(sql.replace(/\/\*[\s\S]*?\*\/|--[^\n]*/g, ''));
// Op een regel telt $1 of :: binnen een SQL-tekstletterlijk (LIKE '%::%') niet mee.
const zonderTekst = sql => sql.replace(/\\?'[^'\n]*?\\?'/g, "''");
const LETTERLIJK = new RegExp(String.raw`(['"\`])((?:(?!\1)[^\\]|\\.)*?\bSELECT\b(?:(?!\1)[^\\]|\\.)*?` + VAN_KV +
  String.raw`(?:(?!\1)[^\\]|\\.)*)\1`, 'gi');
const LOS = new RegExp(String.raw`(?:^|[^/^])\bSELECT\b[^'"\`]*` + VAN_KV, 'i');
// Leest deze SELECT val? Ook via *, een alias.* of een kolom uit een variabele (${...} of ' + x).
const LEEST_VAL = /\bval\b|(?:\bSELECT|,|\.)\s*\*|\$\{|['"`]\s*\+\s*[\w$(]/i;
// De SQL-letterlijken met SELECT ... FROM kv op een regel; een letterlijk in een letterlijk
// (een kindscript als tekst) wordt uitgepakt. `na`: wat erachter staat, voor de sleutel.
function lezingen(tekst) {
  const uit = [];
  for (const m of tekst.matchAll(LETTERLIJK)) {
    if (/['"`]/.test(m[2].slice(0, m[2].search(/\bSELECT\b/i)))) uit.push(...lezingen(m[2]));
    else uit.push({ sql: m[2], na: tekst.slice(m.index + m[0].length) });
  }
  const los = LOS.exec(tekst);
  if (!uit.length && los) uit.push({ sql: tekst.slice(los.index), na: '' });
  return uit;
}
// Een sleutel uit een sjabloon (${...}) ligt niet vast.
const vast = ks => ks.map(k => k.includes('${') ? '*' : k);
// Per lezing van val: de sleutels, of '*' als ze niet letterlijk vastliggen. `voor`: de regel
// ervoor, waar de .query( van een PG-aanroep over twee regels staat.
function kvLezingen(regel, voor = '') {
  if (/^\s*(\/\/|\*|\/\*)/.test(regel) || !IN_KV.test(regel)) return [];
  const uit = [];
  for (const { sql, na } of lezingen(regel)) {
    if (PG(zonderTekst(sql)) || /\.query\(\s*$|psql\(\s*$/.test(voor) || /\.query\(|psql\(/.test(regel) || !LEEST_VAL.test(sql)) continue;
    const lit = /\bkey\s*=\s*'([^']*)'/i.exec(sql), lijst = /\bkey\s+IN\s*\(\s*('[^']*'(?:\s*,\s*'[^']*')*)\s*\)/i.exec(sql);
    const arg = /\bkey\s*=\s*\?/i.test(sql) && /^\s*\)?\s*(?:\.(?:get|all|iterate)\(\s*|,\s*)(['"])([^'"]*)\1\s*[,)]/.exec(na);
    uit.push(vast(lit ? [lit[1]] : lijst ? lijst[1].split(',').map(s => s.trim().slice(1, -1)) : arg ? [arg[2]] : ['*']));
  }
  return uit;
}
/* Een SELECT ... FROM kv die de regel-voor-regelherkenning niet ziet: over regels
   heen ('...' +, een sjabloon over meerdere regels) of over letterlijken heen op een
   regel. Zonder letterlijke sleutel direct erachter is de sleutel '*'. */
const OVER = new RegExp(String.raw`\bSELECT\b((?:(?!\b(?:SELECT|FROM)\b)[\s\S]){0,300}?)` + VAN_KV, 'gi');
function gesplitst(src) {
  const uit = [];
  for (const m of src.matchAll(OVER)) {
    const voor = src.slice(0, m.index), eind = m.index + m[0].length;
    const inSjabloon = (voor.match(/`/g) || []).length % 2 === 1, eenRegel = !m[0].includes('\n');
    const naad = m[0].slice(6 + m[1].length).includes('+');
    if (!/['"`]/.test(m[1]) && !naad && (eenRegel || !inSjabloon)) continue;
    const van = voor.lastIndexOf('\n') + 1, tot = src.indexOf('\n', eind), regel = src.slice(van, tot < 0 ? src.length : tot);
    const ervoor = src.slice(voor.lastIndexOf('\n', van - 2) + 1, van), na = src.slice(eind, eind + 300).replace(/(['"`])\s*\+\s*(['"`])/g, '');
    if (eenRegel && kvLezingen(regel).length) continue;
    // proza: een commentaarteken voor SELECT of voor FROM kv op zijn regel
    const opmerking = i => /^\s*(\*|\/\*)|\/\//.test(src.slice(src.lastIndexOf('\n', i - 1) + 1, i));
    if (opmerking(m.index) || opmerking(m.index + m[0].search(/\bFROM\b/i)) || /\.query\(|psql\(/.test(ervoor + regel) || PG(na.split(';')[0]) || !LEEST_VAL.test('SELECT' + m[1])) continue;
    const lit = /^\s*(?:\w+\s+)?WHERE\s+(?:\w+\.)?key\s*=\s*'([^']*)'/i.exec(na);
    const arg = /^\s*(?:\w+\s+)?WHERE\s+(?:\w+\.)?key\s*=\s*\?\s*['"`]\s*\)\s*\.(?:get|all|iterate)\(\s*(['"])([^'"]*)\1\s*[,)]/i.exec(na);
    uit.push({ nr: voor.split('\n').length, regel, sleutels: vast(lit ? [lit[1]] : arg ? [arg[2]] : ['*']) });
  }
  return uit;
}
// Registreerbaar: trustEvidence plus elke registreer('naam') in een bestand onder server/ dat deelrijen kent.
const REGISTREER = /\bregistreer\(\s*(['"`])((?:(?!\1)[^\\$])+)\1/g;
function poort(bronnen) {
  const reg = new Set(['trustEvidence']);
  for (const [rel, src] of bronnen)
    if (rel.startsWith('server/') && /\bdeelrijen\w*\.registreer\(|require\([^)]*\bdeelrijen['"`]\s*\)/.test(src)) for (const m of src.matchAll(REGISTREER)) reg.add(m[2]);
  const direct = [];
  for (const [rel, src] of bronnen) {
    if (rel === 'server/db/kv-lezer.js' || !IN_KV.test(src)) continue;
    const zet = (nr, regel, sleutels) => { if (sleutels.some(k => k === '*' || reg.has(k))) direct.push({ plek: rel + ':' + nr, rel, regel, sleutels }); };
    src.split('\n').forEach((regel, i, regels) => { for (const sleutels of kvLezingen(regel, regels[i - 1])) zet(i + 1, regel, sleutels); });
    for (const g of gesplitst(src)) zet(g.nr, g.regel, g.sleutels);
  }
  const telling = UITZONDERINGEN.map(([rel, stuk]) => direct.filter(d => d.rel === rel && d.regel.includes(stuk)).length);
  return {
    onverklaard: direct.filter(d => !UITZONDERINGEN.some(([rel, stuk]) => d.rel === rel && d.regel.includes(stuk))).map(d => d.plek + ' [' + d.sleutels + ']'),
    // een uitzondering dekt precies een regel: verdwenen of verdubbeld valt op
    scheef: UITZONDERINGEN.filter((u, i) => telling[i] !== 1).map(([rel, stuk]) => rel + ' ' + stuk),
    reg
  };
}
function bronnen() {
  const uit = new Map(), wortel = path.join(__dirname, '..');
  for (const map of ['server', 'scripts', 'test'])
    for (const f of fs.readdirSync(path.join(wortel, map), { recursive: true })) {
      const rel = path.join(map, f).split(path.sep).join('/');
      if (/\.[cm]?js$/.test(rel) && !rel.split('/').includes('node_modules')) uit.set(rel, fs.readFileSync(path.join(wortel, rel), 'utf8'));
    }
  return uit;
}

test('de poort: geen directe kv-lezing van een registreerbare of willekeurige sleutel buiten kv-lezer', () => {
  const echt = bronnen(), uitslag = poort(echt);
  assert.deepEqual(uitslag.onverklaard, []);
  assert.deepEqual(uitslag.scheef, []);
  assert.ok(uitslag.reg.has('trustEvidence'));
  for (const [rel, , reden] of UITZONDERINGEN) assert.ok(echt.has(rel) && reden.length > 10, rel);
  // de herkenning zelf, op regels die hier niet als echte lezer in de bron staan ($ = FROM kv)
  const kv = r => kvLezingen(r.replace('$', 'FROM kv'));
  assert.deepEqual(kv("db.prepare('SELECT val $ WHERE key = ?').get(naam)"), [['*']]);
  assert.deepEqual(kv("db.prepare('SELECT val $ WHERE key = ?').get('orders')"), [['orders']]);
  assert.deepEqual(kv("db.prepare(\"SELECT val $ WHERE key='trustEvidence'\").get()"), [['trustEvidence']]);
  assert.deepEqual(kv("db.prepare(\"SELECT * $ WHERE key IN ('a', 'trustEvidence')\").all()"), [['a', 'trustEvidence']]);
  assert.deepEqual(kv('const rijen = db.prepare(`SELECT key, val $`).all();'), [['*']]);
  assert.deepEqual(kv("const s = \"x(d.prepare('SELECT val $ WHERE key=?').get(k))\";"), [['*']]);
  assert.deepEqual(kv('    SELECT val $ WHERE key = ?'), [['*']]);
  assert.deepEqual(kv("db.prepare('SELECT key $').all()"), []);
  assert.deepEqual(kv("await pool.query('SELECT val $ WHERE key = $1', [k])"), []);
  assert.deepEqual(kv("// SELECT val $ WHERE key = ?"), []);
  // een nieuwe lezer valt op: in een nieuw bestand, als tweede regel in een uitgezonderd
  // bestand, en een uitgezonderde regel die verdubbelt; een registratie maakt een naam registreerbaar
  const met = (rel, regel) => new Map([...echt, [rel, (echt.get(rel) || '') + '\n' + regel.replace('$', 'FROM kv')]]);
  assert.deepEqual(poort(met('scripts/nieuw.js', "x.prepare('SELECT val $ WHERE key = ?').get(k);")).onverklaard, ['scripts/nieuw.js:2 [*]']);
  assert.equal(poort(met('server/db/sqlite.js', "const t = kvdb.prepare('SELECT val $ WHERE key = ?').get(k);")).onverklaard.length, 1);
  const dubbel = 'test/deelrijen-poort.test.js', regel = echt.get(dubbel).split('\n').find(r => r.includes('const rauw ='));
  assert.deepEqual(poort(new Map([...echt, [dubbel, echt.get(dubbel) + '\n' + regel]])).scheef, [dubbel + ' const rauw =']);
  const reg = met('server/db/nieuw.js', "deelrijen.registreer('orders', { lijst: 'lijst' });\nx.prepare('SELECT val $ WHERE key = ?').get('orders');");
  assert.equal(poort(reg).reg.has('orders'), true);
  assert.deepEqual(poort(reg).onverklaard, ['server/db/nieuw.js:3 [orders]']);
  // over regels en letterlijken heen, en elke schrijfwijze van de tabel (@KV, @MAIN, @Q, @JOIN, @KOMMA, @NAAD1-3, @ENKEL, @BLOK, @TIK)
  const plaats = tekst => tekst.replace(/@(KV|MAIN|Q|JOIN|KOMMA|NAAD1|NAAD2|NAAD3|ENKEL|BLOK|TIK)/g, (x, v) =>
    ({ KV: 'FROM kv', MAIN: 'FROM main.kv', Q: 'FROM "kv"', JOIN: 'JOIN kv', KOMMA: 'FROM meta m, kv',
      NAAD1: "FROM ' + 'k" + 'v', NAAD2: "FROM' + ' k" + 'v', NAAD3: "FROM ' +\n  'k" + 'v', ENKEL: "FROM 'k" + "v'",
      BLOK: 'FROM [k' + 'v]', TIK: 'FROM `k' + 'v`' })[v]);
  const nieuw = (tekst, rel = 'scripts/nieuw.js') => poort(new Map([...echt, [rel, plaats(tekst)]])).onverklaard;
  const vangt = [
    ["const rijen = db.prepare('SELECT key, val ' +\n  '@KV WHERE deleted = 0').all();", 1],
    ["db.prepare('SELECT key, val ' + '@KV').all();", 1],
    ['const rijen = db.prepare(`\n  SELECT key, val\n  @KV\n  WHERE deleted = 0`).all();', 2],
    ['db.prepare(`SELECT ${kol} @KV WHERE key = ?`).get(naam);', 1],
    ["db.prepare('SELECT ' + kol + ' @KV WHERE key = ?').get(naam);", 1],
    ["db.prepare(`SELECT val @KV WHERE key = '${naam}'`).get();", 1],
    ["db.prepare('SELECT val @MAIN WHERE key = ?').get(k);", 1],
    ["db.prepare('SELECT val @Q WHERE key = ?').get(k);", 1],
    ["db.prepare('SELECT k.* @KV k WHERE k.key = ?').get(k);", 1],
    ["db.prepare('SELECT val ' +\n  \"@KV WHERE key = 'trustEvidence'\").get();", 1],
    // de gaten van ronde 2: een kolom die weg heet, een JOIN, een komma-join en :: in een SQL-commentaar
    ["db.prepare('SELECT val, deleted AS weg @KV WHERE key = ?').get(k);", 1],
    ["db.prepare('SELECT kv.val FROM kv_deel_merk m @JOIN ON kv.key = m.sleutel').all();", 1],
    ["db.prepare('SELECT val @KOMMA WHERE kv.key = ?').get(k);", 1],
    ["db.prepare('SELECT val @KV WHERE key = ? /* a::b */').get(k);", 1],
    // de gaten van ronde 3: FROM en kv in twee letterlijken (op een regel en over twee), 'kv' tussen
    // enkele aanhalingstekens, en :: of $1 binnen een SQL-tekstletterlijk op een regel
    ["db.prepare('SELECT val @NAAD1 WHERE key = ?').get(k);", 1],
    ["db.prepare('SELECT val @NAAD2 WHERE key = ?').get(k);", 1],
    ["db.prepare('SELECT val @NAAD3 WHERE key = ?').get(k);", 1],
    ["db.prepare(\"SELECT val @ENKEL WHERE key = ?\").get(k);", 1],
    // slotkeuring: de twee schrijfwijzen die het commentaar bij VAN_KV ook noemt, [kv] en kv tussen backticks
    ["db.prepare('SELECT val @BLOK WHERE key = ?').get(k);", 1],
    ["db.prepare('SELECT val @TIK WHERE key = ?').get(k);", 1],
    ["db.prepare(\"SELECT val @KV WHERE key = ? AND val LIKE '%::%'\").get(k);", 1],
    ["db.prepare(\"SELECT val @KV WHERE key = ? AND val NOT LIKE '%$1%'\").get(k);", 1]
  ];
  for (const [tekst, nr] of vangt) assert.deepEqual(nieuw(tekst), ['scripts/nieuw.js:' + nr + ' [*]'].map(x => tekst.includes('trustEvidence') ? x.replace('*', 'trustEvidence') : x), tekst);
  const laat = ["db.prepare('SELECT key ' +\n  '@KV').all();", "db.prepare('SELECT val @KV_deel WHERE sleutel = ?').get(k);", '// SELECT key, val\n// @KV',
    'await pool.query(`SELECT val\n  @KV WHERE key = $1`, [k]);', "db.prepare('SELECT val ' +\n '@KV WHERE key = ?').get('gewoon');",
    'const ruw = async keys => (await a.pool.query(\n  `SELECT key,val,ver,weg @KV WHERE key IN (${keys})`, keys)).rows;'];
  for (const tekst of laat) assert.deepEqual(nieuw(tekst), [], tekst);
  // de blinde vlekken uit de kop, vastgelegd zoals ze nu zijn: deze lezers ziet de poort NIET
  const blind = ["db.prepare('SELECT val FROM k' + 'v WHERE key = ?').get(k);",
    "db.prepare(\"SELECT val \" +\n  \"@KV WHERE key = ? AND val LIKE '%::%'\").get(k);",
    "db.prepare('SELECT a.val FROM kv_deel_merk m CROSS JOIN\n  kv a').all();",
    "const rij = psql(\n  'SELECT val @KV WHERE key = ?', k);",
    "const rij = helper.query('SELECT val @KV WHERE key = ?', k);",
    "db.prepare('SELECT val @KV WHERE key = $1').get(k);",
    "const tabel = 'kv';\ndb.prepare('SELECT val FROM ' + tabel + ' WHERE key = ?').get(k);"];
  for (const tekst of blind) assert.deepEqual(nieuw(tekst), [], 'blinde vlek: ' + tekst);
  // een registratie met dubbele aanhalingstekens of via een gedestructureerde registreer
  for (const r of ["deelrijen.registreer(\"orders\", { lijst: 'lijst' });", "const { registreer } = require('./deelrijen');\nregistreer('orders', {});"]) {
    const uit = poort(new Map([...echt, ['server/db/nieuw.js', plaats(r + "\nx.prepare('SELECT val @KV WHERE key = ?').get('orders');")]]));
    assert.deepEqual([uit.reg.has('orders'), uit.onverklaard], [true, ['server/db/nieuw.js:' + (r.split('\n').length + 1) + ' [orders]']], r);
  }
});
