/* ============================================================================
   DE DEELRIJENMOTOR, DEEL 2: BEDRAAD IN DE ECHTE SQLITE-OPSLAG

   server/db/sqlite.js, sqlite-save.js, sqlite-saveplan.js, sqlite-poll.js,
   sqlite-deelrijen.js, deelrijen-migratie.js en scripts/deelrijen-terug.js,
   met de synthetische registratie uit test/lib/deelrijen-reeks.js. Niets in
   productie is geregistreerd; hier wel, per wereld (een verse modulegraaf op
   een eigen of gedeelde datamap, zoals test/collectie-snelpad.test.js).

   Wat hier bewezen wordt:
   1. MUTATIEREEKSEN DOOR DE ECHTE OPSLAG, met en zonder RTG_ENC_KEY: gewone,
      gerichte en duurzame saves, teruggedraaide saves en herstarts. Na elke
      commit stellen de rijen de levende tekst samen, is het aantal geschreven
      ledenrijen het aantal gewijzigde leden (orakel uit de tekst van de vorige
      commit), houdt laatsteJson alleen de kopregel en is het memo wat de rijen
      zeggen. Het orakel in de motor (RTG_DEELRIJEN_ORAKEL=1) kijkt mee.
   2. DE OPSTARTMIGRATIE: een blob wordt kopregel plus rijen met een verse
      versie; een blob die de codec niet letterlijk terugkrijgt blijft staan,
      met een waarschuwing en een tel, en blijft in dat proces een blob; een
      volgende opstart zet hem alsnog om. Een standby migreert niet.
   3. De trigger weigert een hele blob via de echte schrijfregel, een grafsteen
      wist de rijen, en de lader van 00471984 weigert de omgezette opslag.
   4. TWEE INSTANTIES OP EEN BESTAND: wijzigingen in verschillende leden, in
      hetzelfde lid en wissen, met de samenvoeging in de save en in de poll,
      geven letterlijk wat het pad van de hele tekst geeft.
   5. DE TERUGROL (scripts/deelrijen-terug.js): daarna laadt de oudere lader,
      en bij een fout is er niets veranderd.
   6. KILL -9 op zes punten (test/lib/deelrijen-crashkind.js): voor en na de
      COMMIT van de migratie, tussen de ledenrijen en de kopregel van een save,
      na de COMMIT van een save, midden in de poll van een tweede proces, en in
      de terugrol (voor en na zijn COMMIT). Na de herstart staat er de oude blob
      of de volledige rijenset, nooit een mengsel, en bytegelijk aan de laatste
      commit.

   De reeksen komen uit een generator met een vast zaad: geen Math.random.
   Deze toets start geen server en laadt test/helper.js niet.

   Draai los: node --test test/deelrijen-sqlite.test.js
   ========================================================================== */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { spawnSync } = require('node:child_process');
const { DatabaseSync } = require('node:sqlite');
const { DELEN, zaad, collectie, muteer, telGewijzigd, oudeLader } = require('./lib/deelrijen-reeks');

process.env.RTG_DEELRIJEN_ORAKEL = '1';
const WORTEL = path.join(__dirname, '..'), SERVER = path.join(WORTEL, 'server') + path.sep;
const SLEUTEL = 'cd'.repeat(32);

/* ---------- een echte opslag, per wereld een eigen modulegraaf ---------- */
const OMGEVING = ['RTG_STORE', 'RTG_DATA_DIR', 'DATABASE_URL', 'PG_URL', 'RTG_ENC_KEY', 'RTG_SQLITE_VOLLEDIG_MS', 'RTG_ROL'];
function laadWereld(map, { sleutel = null, rol = '' } = {}) {
  const oud = Object.fromEntries(OMGEVING.map(n => [n, process.env[n]]));
  Object.assign(process.env, { RTG_STORE: 'sqlite', RTG_DATA_DIR: map, DATABASE_URL: '', PG_URL: '',
    RTG_ENC_KEY: sleutel || '', RTG_SQLITE_VOLLEDIG_MS: '0', RTG_ROL: rol });
  try {
    for (const id of Object.keys(require.cache)) if (id.startsWith(SERVER)) delete require.cache[id];
    const deelrijen = require('../server/db/deelrijen');
    for (const [naam, delen] of Object.entries(DELEN)) deelrijen.registreer(naam, delen);
    /* laatsteJson, toegepast en het memo zijn privé in sqlite.js; de save en
       de poll krijgen ze aangereikt, en die ene overdracht kijkt deze toets af. */
    const savePad = require.resolve('../server/db/sqlite-save'), pollPad = require.resolve('../server/db/sqlite-poll');
    const echteSave = require(savePad), echtePoll = require(pollPad);
    let deps = null, poll = null;
    require.cache[savePad].exports = d => { deps = d; return echteSave(d); };
    const pollWikkel = d => (poll = echtePoll(d));
    Object.assign(pollWikkel, echtePoll);
    require.cache[pollPad].exports = pollWikkel;
    const db = require('../server/db');
    require.cache[savePad].exports = echteSave; require.cache[pollPad].exports = echtePoll;
    // elke geschreven rijenset, en op verzoek een afbreuk tussen rijen en kopregel
    const echtSchrijf = deelrijen.schrijf, w = { geschreven: [], breekAf: false };
    deelrijen.schrijf = (kv, p) => {
      const n = echtSchrijf(kv, p);
      if (w.breekAf) { w.breekAf = false; throw new Error('proef: afgebroken na de rijen'); }
      w.geschreven.push({ sleutel: p.sleutel, n });
      return n;
    };
    const waarschuwingen = [], warn = console.warn;
    console.warn = (...a) => waarschuwingen.push(a.join(' '));
    try { db.load(); } finally { console.warn = warn; }
    return Object.assign(w, { map, db, deps, deelrijen, waarschuwingen, poll: () => poll(),
      kv: () => deps.verbinding(), d: () => db.db.data,
      lezer: require('../server/db/kv-lezer'), kluis: require('../server/kluis'), botsing: require('../server/db/botsing'),
      teller: require('../server/db/deelrijen-migratie').teller });
  } finally {
    for (const n of OMGEVING) { if (oud[n] === undefined) delete process.env[n]; else process.env[n] = oud[n]; }
  }
}
const sluit = w => { try { w.kv().close(); } catch (e) { /* al dicht */ } };
function nieuweMap(t, naam = 'rtg-deelrijen-') {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), naam));
  t.after(() => fs.rmSync(map, { recursive: true, force: true }));
  return map;
}

/* Een opslag zoals de vorige software hem achterliet: alleen kv en meta, en
   elke collectie als hele blob. Een ankerrij voorkomt de seedwereld. */
function oudeOpslag(map, rijen, versleutel = t => t) {
  fs.mkdirSync(map, { recursive: true });
  const kv = new DatabaseSync(path.join(map, 'store.db'));
  kv.exec('PRAGMA journal_mode=WAL; CREATE TABLE kv (key TEXT PRIMARY KEY, val TEXT, ver INTEGER NOT NULL DEFAULT 0, ' +
    'deleted INTEGER NOT NULL DEFAULT 0); CREATE INDEX idx_kv_ver ON kv(ver); ' +
    "CREATE TABLE meta (k TEXT PRIMARY KEY, v INTEGER); INSERT INTO meta VALUES('ver',0)");
  let v = 0;
  for (const [k, tekst] of Object.entries({ anker: '{"n":1}', ...rijen }))
    kv.prepare('INSERT INTO kv(key,val,ver,deleted) VALUES(?,?,?,0)').run(k, versleutel(tekst), ++v);
  kv.prepare("UPDATE meta SET v=? WHERE k='ver'").run(v);
  kv.close();
}

/* Wat er op schijf staat, gelezen zonder de wereld: de vorm (blob of rijen,
   nooit een mengsel) en de leesbare tekst. */
function opSchijf(w, naam) {
  const kv = new DatabaseSync(path.join(w.map, 'store.db'), { readOnly: true });
  try {
    const rij = kv.prepare('SELECT val, ver, deleted FROM kv WHERE key = ?').get(naam);
    const rijen = kv.prepare('SELECT count(*) AS n FROM kv_deel WHERE sleutel = ?').get(naam).n;
    const merk = kv.prepare('SELECT count(*) AS n FROM kv_deel_merk WHERE sleutel = ?').get(naam).n;
    const vorm = !rij ? 'geen' : rij.deleted ? 'grafsteen' : w.deelrijen.isKop(rij.val) ? 'rijen' : 'blob';
    if (vorm === 'blob') assert.deepEqual([rijen, merk], [0, 0], naam + ': een blob zonder rijen en zonder merk');
    if (vorm === 'rijen') assert.ok(rijen >= 1 && merk === 1, naam + ': een kopregel met skelet en merk');
    return { vorm, ver: rij && rij.ver, rijen, merk, tekst: w.lezer.leesKvTekst(kv, naam),
      meta: kv.prepare("SELECT v FROM meta WHERE k='ver'").get().v };
  } finally { kv.close(); }
}
const zonderMax = memo => memo && { skelet: memo.skelet, delen: [...memo.delen].map(([d, { rij }]) => [d, [...rij].sort()]).sort() };

/* ---------- 1. mutatiereeksen door de echte opslag ---------- */
for (const sleutel of [null, SLEUTEL]) {
  test('mutatiereeksen ' + (sleutel ? 'met' : 'zonder') + ' sleutel: de schijf is na elke commit de levende tekst, upserts = gewijzigde leden', t => {
    const map = nieuweMap(t);
    let w = laadWereld(map, { sleutel });
    t.after(() => sluit(w));
    const r = zaad(sleutel ? 71 : 37);
    const tel = { commits: 0, upserts: 0, afgebroken: 0, herstarts: 0, duurzaam: 0, gericht: 0, vol: 0, zonderWerk: 0 };
    for (let reeks = 0; reeks < 45; reeks++) {
      const [naam, begin] = collectie(r);
      w.d()[naam] = begin;
      for (let stap = 0; stap < 12; stap++) {
        if (stap) {
          const nu = w.d()[naam], na = muteer(r, naam, nu);
          if (na !== nu) w.d()[naam] = na;
        }
        const plek = naam + ' reeks ' + reeks + ' stap ' + stap;
        const vorige = w.lezer.leesKvTekst(w.kv(), naam), want = JSON.stringify(w.d()[naam]);
        const memoVoor = zonderMax(w.deps.deelMemo.get(naam));
        if (vorige !== want && r() < 0.1) {
          // een save die tussen de rijen en de kopregel afbreekt: niets op schijf, niets in het memo
          w.breekAf = true;
          assert.throws(() => w.db.save([naam]), /afgebroken na de rijen/, plek);
          assert.equal(w.breekAf, false, plek);
          assert.equal(w.lezer.leesKvTekst(w.kv(), naam), vorige, plek + ': teruggedraaid');
          assert.deepEqual(zonderMax(w.deps.deelMemo.get(naam)), memoVoor, plek + ': memo onaangeroerd');
          tel.afgebroken++;
        }
        w.geschreven.length = 0;
        const x = r();
        if (x < 0.25) { w.db.saveDuurzaam([naam]); tel.duurzaam++; }
        else if (x < 0.65) { w.db.save([naam]); tel.gericht++; }
        else { w.db.save(); tel.vol++; }
        const n = w.geschreven.filter(g => g.sleutel === naam).reduce((s, g) => s + g.n, 0);
        assert.equal(w.lezer.leesKvTekst(w.kv(), naam), want, plek);
        assert.equal(n, telGewijzigd(naam, vorige, JSON.parse(want)), plek + ': upserts');
        const lj = w.deps.laatsteJson.get(naam);
        assert.ok(w.deelrijen.isKop(lj), plek + ': laatsteJson houdt de kopregel');
        assert.equal(lj, w.kv().prepare('SELECT val FROM kv WHERE key = ?').get(naam).val, plek);
        assert.deepEqual(zonderMax(w.deps.deelMemo.get(naam)), zonderMax(w.deelrijen.lees(w.kv(), naam).memo), plek + ': memo');
        tel.commits++; tel.upserts += n; if (vorige === want) tel.zonderWerk++;
        if (r() < 0.04) {
          // een herstart: dezelfde bytes in een verse wereld
          sluit(w);
          w = laadWereld(map, { sleutel });
          assert.equal(JSON.stringify(w.d()[naam]), want, plek + ': na herstart');
          assert.deepEqual(w.teller, { omgezet: 0, mislukt: 0 }, 'niets om te zetten');
          tel.herstarts++;
        }
      }
    }
    // de reeksen raken werkelijk elke weg
    assert.ok(tel.afgebroken > 25 && tel.herstarts > 10 && tel.duurzaam > 80 && tel.gericht > 150 && tel.vol > 120 &&
      tel.upserts > 600 && tel.zonderWerk > 5, JSON.stringify(tel));
    // met een sleutel staat er geen lid in de klare
    const vals = w.kv().prepare('SELECT val FROM kv_deel').all().map(x => x.val);
    assert.equal(vals.filter(v => v.startsWith('RTGENC3:')).length, sleutel ? vals.length : 0);
  });
}

test('het orakel in de motor slaat aan als de schijf niet de bedoelde tekst samenstelt', t => {
  const map = nieuweMap(t), w = laadWereld(map);
  t.after(() => sluit(w));
  w.d().proefNest = { kaart: { a: 1 }, lijst: [1] };
  w.db.save(['proefNest']);
  // een plan dat een rij vergeet: de commit gaat door, het orakel gooit erna
  const echtPlan = w.deelrijen.plan;
  w.deelrijen.plan = (...a) => { const p = echtPlan(...a); p.zet = p.zet.slice(1); return p; };
  w.d().proefNest.kaart.b = 2;
  w.d().proefNest.kaart.c = 3;
  try { assert.throws(() => w.db.save(['proefNest']), /deelrijen-orakel: proefNest wijkt af/); }
  finally { w.deelrijen.plan = echtPlan; }
  // zonder orakel is hij stil (en de beproeving zet hem nooit)
  process.env.RTG_DEELRIJEN_ORAKEL = '';
  try { assert.doesNotThrow(() => w.deelrijen.orakel(w.kv(), 'proefNest', () => 'iets anders', 1)); }
  finally { process.env.RTG_DEELRIJEN_ORAKEL = '1'; }
  assert.throws(() => w.deelrijen.orakel(null, 'proefNest', () => '{}', 3), /wijkt af/, 'de lengte alleen');
});

/* ---------- 2. de opstartmigratie ---------- */
for (const sleutel of [null, SLEUTEL]) {
  test('migratie ' + (sleutel ? 'met' : 'zonder') + ' sleutel: blob wordt rijen, een niet-exacte blob blijft en wordt later alsnog omgezet', t => {
    const map = nieuweMap(t);
    process.env.RTG_ENC_KEY = sleutel || '';
    delete require.cache[require.resolve('../server/kluis')];
    const kluis = require('../server/kluis');
    delete process.env.RTG_ENC_KEY;
    const nest = JSON.stringify({ z: 1, kaart: { a: [1, 2], b: { c: 'd' }, 3: null }, lijst: ['x', { y: 1 }], diep: { kaart: {} } });
    const kaart = JSON.stringify({ __proto__: null, a: 1 });
    oudeOpslag(map, { proefNest: nest, proefKaart: kaart, proefLijst: '[1, 2]' }, kluis.versleutel);
    const w = laadWereld(map, { sleutel });
    t.after(() => sluit(w));
    assert.deepEqual(w.teller, { omgezet: 2, mislukt: 1 });
    assert.equal(w.waarschuwingen.length, 1);
    assert.match(w.waarschuwingen[0], /deelrijen: proefLijst blijft een blob, migratie teruggedraaid: teruggelezen tekst wijkt af/);
    const n = opSchijf(w, 'proefNest'), k = opSchijf(w, 'proefKaart'), l = opSchijf(w, 'proefLijst');
    assert.deepEqual([n.vorm, n.tekst, k.vorm, k.tekst, l.vorm, l.tekst], ['rijen', nest, 'rijen', kaart, 'blob', '[1, 2]']);
    // elke omzetting is een eigen commit met een verse versie, ook in de kopregel
    assert.deepEqual([n.ver, k.ver, n.meta], [5, 6, 6]);
    assert.equal(w.kv().prepare("SELECT val FROM kv WHERE key='proefNest'").get().val, 'RTGDEEL1:{"v":5,"delen":["lijst","kaart","diep.kaart"]}');
    assert.equal(JSON.stringify(w.d().proefNest), nest);
    assert.ok(w.deelrijen.isKop(w.deps.laatsteJson.get('proefNest')) && w.deps.deelMemo.has('proefNest'));
    assert.equal(w.deps.laatsteJson.get('proefLijst'), '[1, 2]');
    assert.equal(w.deps.deelMemo.has('proefLijst'), false);
    // de oudere lader weigert de omgezette opslag
    assert.throws(() => oudeLader(w.kv(), kluis), SyntaxError);
    // proefLijst blijft in dit proces een blob, ook na een wijziging
    w.d().proefLijst.push(3);
    w.db.save(['proefLijst']);
    assert.deepEqual([opSchijf(w, 'proefLijst').vorm, opSchijf(w, 'proefLijst').tekst], ['blob', '[1,2,3]']);
    // de volgende opstart zet hem alsnog om; een tweede proces erna vindt niets meer
    sluit(w);
    const w2 = laadWereld(map, { sleutel });
    t.after(() => sluit(w2));
    assert.deepEqual(w2.teller, { omgezet: 1, mislukt: 0 });
    assert.deepEqual([opSchijf(w2, 'proefLijst').vorm, opSchijf(w2, 'proefLijst').tekst], ['rijen', '[1,2,3]']);
    const w3 = laadWereld(map, { sleutel });
    t.after(() => sluit(w3));
    assert.deepEqual(w3.teller, { omgezet: 0, mislukt: 0 });
    assert.equal(JSON.stringify(w3.d().proefLijst), '[1,2,3]');
  });
}

test('migratie: een standby zet niets om, en een grafsteen of ontbrekende collectie blijft wat hij is', t => {
  const map = nieuweMap(t);
  oudeOpslag(map, { proefNest: '{"kaart":{"a":1}}', proefKaart: '{"a":1}' });
  const kv = new DatabaseSync(path.join(map, 'store.db'));
  kv.prepare("UPDATE kv SET val=NULL, deleted=1 WHERE key='proefKaart'").run();
  kv.close();
  const s = laadWereld(map, { rol: 'standby' });
  t.after(() => sluit(s));
  assert.deepEqual(s.teller, { omgezet: 0, mislukt: 0 });
  assert.equal(opSchijf(s, 'proefNest').vorm, 'blob');
  assert.equal(JSON.stringify(s.d().proefNest), '{"kaart":{"a":1}}');
  const w = laadWereld(map);
  t.after(() => sluit(w));
  assert.deepEqual(w.teller, { omgezet: 1, mislukt: 0 });
  assert.deepEqual([opSchijf(w, 'proefNest').vorm, opSchijf(w, 'proefKaart').vorm, opSchijf(w, 'proefLijst').vorm], ['rijen', 'grafsteen', 'geen']);
  // een nieuwe geregistreerde collectie wordt meteen als rijen geschreven, en gemerkt
  w.d().proefLijst = [1, { a: 2 }];
  w.db.save(['proefLijst']);
  assert.deepEqual([opSchijf(w, 'proefLijst').vorm, opSchijf(w, 'proefLijst').tekst], ['rijen', '[1,{"a":2}]']);
});

/* ---------- 3. trigger, grafsteen en de oudere lader ---------- */
test('de trigger weigert een hele blob via de echte schrijfregel; een grafsteen wist de rijen in dezelfde commit', t => {
  const map = nieuweMap(t), w = laadWereld(map, { sleutel: SLEUTEL });
  t.after(() => sluit(w));
  w.d().proefNest = { kaart: { a: 1, b: 2 }, lijst: [1, 2, 3], z: 'skelet' };
  w.d().proefBlob = { gewoon: true };
  w.db.save();
  assert.equal(opSchijf(w, 'proefBlob').vorm, 'blob', 'zonder registratie de hele tekst');
  const { up } = w.deps.statements();
  assert.throws(() => up.run('proefNest', w.kluis.versleutel('{}'), 999), /hele blob op een omgezette collectie/);
  assert.throws(() => up.run('proefNest', '{"kaart":{}}', 999), /hele blob/);
  assert.equal(opSchijf(w, 'proefNest').tekst, '{"kaart":{"a":1,"b":2},"lijst":[1,2,3],"z":"skelet"}');
  // de grafsteen: kv-rij weg, alle rijen weg, het merk blijft (een blob blijft geweigerd)
  delete w.d().proefNest;
  w.db.save();
  const g = opSchijf(w, 'proefNest');
  assert.deepEqual([g.vorm, g.rijen, g.merk, g.tekst], ['grafsteen', 0, 1, null]);
  assert.equal(w.deps.deelMemo.has('proefNest'), false);
  assert.equal(w.deps.laatsteJson.has('proefNest'), false);
  assert.throws(() => up.run('proefNest', '{}', 1000), /hele blob/);
  // delete-wins: een gewone save herschept haar niet
  w.d().proefNest = { kaart: {} };
  w.db.save(['proefNest']);
  assert.equal(opSchijf(w, 'proefNest').vorm, 'grafsteen');
  assert.equal(Object.hasOwn(w.d(), 'proefNest'), false);
  sluit(w);
  const w2 = laadWereld(map, { sleutel: SLEUTEL });
  t.after(() => sluit(w2));
  assert.equal(Object.hasOwn(w2.d(), 'proefNest'), false);
  assert.deepEqual(w2.d().proefBlob, { gewoon: true });
});

test('zonder kv-rij is kv_deel onbekend: de save schrijft dan alles opnieuw', t => {
  const map = nieuweMap(t), w = laadWereld(map);
  t.after(() => sluit(w));
  w.d().proefKaart = { a: 1, b: 2, c: 3 };
  w.db.save(['proefKaart']);
  // met de hand gewist, rij en ledenrijen: geen spoor
  w.kv().exec("DELETE FROM kv WHERE key='proefKaart'; DELETE FROM kv_deel WHERE sleutel='proefKaart'");
  w.d().proefKaart.d = 4;
  w.geschreven.length = 0;
  w.db.save(['proefKaart']);
  assert.deepEqual(w.geschreven, [{ sleutel: 'proefKaart', n: 4 }]);
  assert.equal(opSchijf(w, 'proefKaart').tekst, '{"a":1,"b":2,"c":3,"d":4}');
});

/* ---------- 4. twee instanties op een bestand ---------- */
/* Hetzelfde draaiboek tegen een geregistreerde sleutel (proefKaart) en een
   gewone (proefBlob): de samenvoeging in save en poll moet bytegelijk
   uitkomen, met dezelfde botsingen. */
function draaiboek(t, k, sleutel) {
  const map = nieuweMap(t);
  const A = laadWereld(map, { sleutel }), B = laadWereld(map, { sleutel });
  t.after(() => { sluit(A); sluit(B); });
  const log = [];
  const stand = wat => log.push([wat, opSchijf(A, k).tekst, JSON.stringify(A.d()[k]), JSON.stringify(B.d()[k])]);
  const tel = w => w.geschreven.splice(0).filter(g => g.sleutel === k).reduce((s, g) => s + g.n, 0);
  const warn = console.warn;
  console.warn = () => {};
  try {
    A.d()[k] = { a: { n: 1 }, b: { n: 2 }, c: { n: 3 } };
    A.db.save([k]); B.poll(); stand('begin');
    // verschillende leden; B ziet in zijn save dat A eerder schreef
    A.d()[k].a.n = 10; B.d()[k].b.n = 20;
    A.db.save([k]); B.db.save([k]); A.poll(); stand('twee leden');
    // wissen tegenover toevoegen, nu andersom
    delete A.d()[k].c; B.d()[k].d = { n: 4 };
    B.db.save([k]); A.db.save([k]); B.poll(); stand('wissen');
    // hetzelfde lid
    A.d()[k].a.n = 100; B.d()[k].a.n = 200;
    A.db.save([k]); B.db.save([k]); A.poll(); B.poll(); stand('hetzelfde lid');
    // de poll met openstaand lokaal werk; de save daarna schrijft alleen het verschil
    A.d()[k].b.x = 1; B.d()[k].e = { n: 5 };
    B.db.save([k]); tel(A); A.poll(); stand('poll met open werk');
    A.db.save([k]); const naPoll = tel(A); B.poll(); stand('save na de poll');
    // herstart van beide
    sluit(A); sluit(B);
    const A2 = laadWereld(map, { sleutel }), B2 = laadWereld(map, { sleutel });
    t.after(() => { sluit(A2); sluit(B2); });
    log.push(['herstart', JSON.stringify(A2.d()[k]), JSON.stringify(B2.d()[k])]);
    return { log, naPoll, botsingen: [A.botsing.teller.aantal, B.botsing.teller.aantal], vorm: opSchijf(A2, k).vorm };
  } finally { console.warn = warn; }
}
for (const sleutel of [null, SLEUTEL]) {
  test('twee instanties ' + (sleutel ? 'met' : 'zonder') + ' sleutel: samenvoegen in save en poll is gelijk aan het pad van de hele tekst', t => {
    const deel = draaiboek(t, 'proefKaart', sleutel), heel = draaiboek(t, 'proefBlob', sleutel);
    assert.deepEqual(deel.log, heel.log);
    assert.deepEqual(deel.botsingen, heel.botsingen);
    assert.ok(deel.botsingen[1] > 0, 'het draaiboek botst werkelijk op hetzelfde lid: ' + deel.botsingen);
    assert.deepEqual([deel.vorm, heel.vorm], ['rijen', 'blob']);
    // na de poll met open werk rekent de save tegen de rijen van B: alleen lid b
    assert.equal(deel.naPoll, 1);
    const eind = JSON.parse(deel.log.at(-2)[1]);
    assert.deepEqual(Object.keys(eind), ['a', 'b', 'd', 'e']);
    assert.equal(eind.b.n, 20);
    assert.equal(eind.b.x, 1);
  });
}

test('poll: een omzetting door een ander proces wordt gevolgd, ook als wij de collectie als blob kenden', t => {
  const map = nieuweMap(t);
  oudeOpslag(map, { proefKaart: '{"a":1, "b":2}' });
  const A = laadWereld(map);   // migratie mislukt: niet exact, A kent een blob
  t.after(() => sluit(A));
  assert.deepEqual(A.teller, { omgezet: 0, mislukt: 1 });
  const kv = new DatabaseSync(path.join(map, 'store.db'));
  kv.prepare("UPDATE kv SET val='{\"a\":1,\"b\":2}' WHERE key='proefKaart'").run();
  kv.close();
  const B = laadWereld(map);   // B vindt nu een exacte blob en zet om
  t.after(() => sluit(B));
  assert.deepEqual(B.teller, { omgezet: 1, mislukt: 0 });
  // A wijzigt zonder te pollen: zijn save ziet de kopregel en volgt (een blob zou de trigger weigeren)
  A.d().proefKaart.c = 3;
  A.db.save(['proefKaart']);
  assert.deepEqual([opSchijf(A, 'proefKaart').vorm, opSchijf(A, 'proefKaart').tekst], ['rijen', '{"a":1,"b":2,"c":3}']);
  assert.ok(A.deelrijen.isKop(A.deps.laatsteJson.get('proefKaart')));
  B.poll();
  assert.equal(JSON.stringify(B.d().proefKaart), '{"a":1,"b":2,"c":3}');
  assert.deepEqual(zonderMax(B.deps.deelMemo.get('proefKaart')), zonderMax(A.deps.deelMemo.get('proefKaart')));
  // een grafsteen van A komt via de poll bij B aan, en wist B's memo
  delete A.d().proefKaart;
  A.db.save();
  B.poll();
  assert.deepEqual([Object.hasOwn(B.d(), 'proefKaart'), B.deps.deelMemo.has('proefKaart'), B.deps.laatsteJson.has('proefKaart')], [false, false, false]);
});

test('samenvoegen: een collectie die als blob bleef staan, blijft in beide processen een blob tot de volgende opstart', t => {
  const map = nieuweMap(t);
  oudeOpslag(map, { proefKaart: '{"a":1, "b":2}' });   // niet exact: de migratie laat hem staan
  const A = laadWereld(map), B = laadWereld(map);
  t.after(() => { sluit(A); sluit(B); });
  assert.deepEqual([A.teller.mislukt, B.teller.mislukt], [1, 1]);
  A.d().proefKaart.c = 3; B.d().proefKaart.d = 4;
  A.db.save(['proefKaart']);
  // B ziet in zijn save dat A eerder schreef: samenvoegen zoals bij elke blob (merge3: eerst wij,
  // dan wat zij toevoegden), en geen omzetting halverwege
  B.geschreven.length = 0;
  B.db.save(['proefKaart']);
  assert.deepEqual(B.geschreven, []);
  assert.deepEqual([opSchijf(B, 'proefKaart').vorm, opSchijf(B, 'proefKaart').tekst], ['blob', '{"a":1,"b":2,"d":4,"c":3}']);
  assert.equal(B.deps.laatsteJson.get('proefKaart'), '{"a":1,"b":2,"d":4,"c":3}');
  assert.equal(B.deps.deelMemo.has('proefKaart'), false);
  A.poll();
  assert.equal(JSON.stringify(A.d().proefKaart), '{"a":1,"b":2,"d":4,"c":3}');
  // nu is de blob exact: de volgende opstart zet hem om
  sluit(A); sluit(B);
  const C = laadWereld(map);
  t.after(() => sluit(C));
  assert.deepEqual([C.teller.omgezet, opSchijf(C, 'proefKaart').vorm], [1, 'rijen']);
});

/* ---------- 5. de terugrol ---------- */
const { terug } = require('../scripts/deelrijen-terug');
for (const sleutel of [null, SLEUTEL]) {
  test('terugrol ' + (sleutel ? 'met' : 'zonder') + ' sleutel: daarna laadt de oudere lader, en een nieuwe opstart zet weer om', t => {
    const map = nieuweMap(t), w = laadWereld(map, { sleutel });
    w.d().proefNest = { kaart: { b: 1, a: [2], 7: null }, lijst: [1, 2], diep: { kaart: { x: 1 }, lijst: [] }, z: 'z' };
    // een lid met id '#' staat in kv_deel voor het skelet ('' < '#'): de terugrol kiest toch het skelet
    w.d().proefKaart = { '#': [1], a: { __proto__: null, b: 1 } };
    w.d().proefLijst = [1];
    w.d().proefBlob = { gewoon: true };
    w.db.save();
    w.d().proefNest.kaart.c = 3; delete w.d().proefNest.kaart.b; w.d().proefNest.lijst.pop();
    delete w.d().proefLijst;
    w.db.save();
    const nest = JSON.stringify(w.d().proefNest), kaart = JSON.stringify(w.d().proefKaart), ver = opSchijf(w, 'proefNest').meta;
    // een los merk op een blob verdwijnt; de blob blijft wat hij is
    w.kv().prepare("INSERT INTO kv_deel_merk(sleutel) VALUES('proefBlob')").run();
    sluit(w);
    const env = process.env.RTG_ENC_KEY;
    process.env.RTG_ENC_KEY = sleutel || '';
    for (const p of ['../server/kluis', '../server/db/deelrijen', '../server/db/deelrijen-plan', '../scripts/deelrijen-terug'])
      delete require.cache[require.resolve(p)];
    let uit, kluis;
    try { uit = require('../scripts/deelrijen-terug').terug(map); kluis = require('../server/kluis'); }
    finally { if (env === undefined) delete process.env.RTG_ENC_KEY; else process.env.RTG_ENC_KEY = env; }
    assert.deepEqual([uit.teruggezet.sort(), uit.opgeruimd.sort()], [['proefKaart', 'proefNest'], ['proefBlob', 'proefLijst']]);
    const kv = new DatabaseSync(path.join(map, 'store.db'));
    try {
      const data = oudeLader(kv, kluis);
      assert.deepEqual([JSON.stringify(data.proefNest), JSON.stringify(data.proefKaart), Object.hasOwn(data, 'proefLijst')], [nest, kaart, false]);
      assert.equal(kaart, '{"#":[1],"a":{"b":1}}');
      assert.deepEqual(data.proefBlob, { gewoon: true });
      assert.deepEqual(kv.prepare('SELECT (SELECT count(*) FROM kv_deel) AS r, (SELECT count(*) FROM kv_deel_merk) AS m').get(), { __proto__: null, r: 0, m: 0 });
      // met een sleutel weer versleuteld, als RTGENC1 zoals kluis.versleutel
      const vals = kv.prepare("SELECT val FROM kv WHERE key IN ('proefNest','proefKaart')").all().map(r => r.val);
      assert.equal(vals.filter(v => v.startsWith('RTGENC1:')).length, sleutel ? 2 : 0);
      assert.deepEqual(kv.prepare("SELECT key, ver FROM kv WHERE key IN ('proefNest','proefKaart') ORDER BY ver").all().map(r => r.ver), [ver + 1, ver + 2]);
    } finally { kv.close(); }
    // nog eens is een no-op; een nieuwe opstart zet weer om
    assert.deepEqual(terug(map), { teruggezet: [], opgeruimd: [] });
    const w2 = laadWereld(map, { sleutel });
    t.after(() => sluit(w2));
    assert.deepEqual(w2.teller, { omgezet: 2, mislukt: 0 });
    assert.equal(JSON.stringify(w2.d().proefNest), nest);
  });
}

test('terugrol: een fout laat alles staan, en het commando meldt zich', t => {
  const map = nieuweMap(t), w = laadWereld(map, { sleutel: SLEUTEL });
  w.d().proefNest = { kaart: { a: 1 }, lijst: [] };
  w.d().proefKaart = { a: 1 };
  w.db.save();
  const voor = ['proefNest', 'proefKaart'].map(k => opSchijf(w, k));
  sluit(w);
  // zonder de sleutel gaat geen rij open: niets terug, ook niet half
  assert.throws(() => terug(map), /RTG_ENC_KEY ontbreekt/);
  const cli = (a, sleutel = '') => spawnSync(process.execPath, [path.join(WORTEL, 'scripts', 'deelrijen-terug.js'), ...a],
    { encoding: 'utf8', env: { ...process.env, RTG_ENC_KEY: sleutel }, timeout: 60000 });
  const fout = cli([map]);
  assert.equal(fout.status, 1);
  assert.match(fout.stderr, /deelrijen terug mislukt, er is niets veranderd: Data is versleuteld maar RTG_ENC_KEY ontbreekt/);
  const w2 = laadWereld(map, { sleutel: SLEUTEL });
  t.after(() => sluit(w2));
  assert.deepEqual(['proefNest', 'proefKaart'].map(k => opSchijf(w2, k)), voor);
  assert.equal(cli([]).status, 2);
  assert.equal(cli([path.join(map, 'nergens')]).status, 1);
  // met de sleutel lukt het commando
  sluit(w2);
  const goed = cli([map], SLEUTEL);
  assert.equal(goed.status, 0, goed.stderr);
  assert.match(goed.stdout, /2 collectie\(s\) weer als hele blob/);
  // een opslag zonder deelrijentabellen: niets te doen
  const leeg = nieuweMap(t);
  oudeOpslag(leeg, { proefNest: '{}' });
  assert.match(cli([leeg]).stdout, /0 collectie\(s\) weer als hele blob/);
});

/* ---------- 6. kill -9 op zes punten ---------- */
const KIND = path.join(__dirname, 'lib', 'deelrijen-crashkind.js');
const OUD = JSON.stringify({ kaart: { a: { n: 1 }, b: { n: 2 }, c: [3] }, lijst: [1, 2], diep: { kaart: { x: 1 } }, z: 'oud' });
function killproef(t, punt, { sleutel = null, opslag = 'rijen' } = {}) {
  const map = nieuweMap(t, 'rtg-deelrijen-kill-');
  // een lezer met dezelfde registratie en sleutel, op een eigen map
  const lezer = laadWereld(nieuweMap(t), { sleutel });
  t.after(() => sluit(lezer));
  if (opslag === 'blob') oudeOpslag(map, { proefNest: OUD }, lezer.kluis.versleutel);
  else {
    const w = laadWereld(map, { sleutel });
    w.d().proefNest = JSON.parse(OUD);
    w.db.save(['proefNest']);
    sluit(w);
  }
  const uit = path.join(map, 'kill-' + punt + '.json');
  const env = { ...process.env, RTG_STORE: 'sqlite', RTG_DATA_DIR: map, DATABASE_URL: '', PG_URL: '', RTG_ENC_KEY: sleutel || '',
    RTG_SQLITE_VOLLEDIG_MS: '0', RTG_ROL: '', NODE_NO_WARNINGS: '1', KILL_UIT: uit };
  const kind = spawnSync(process.execPath, [KIND, punt], { env, encoding: 'utf8', timeout: 60000 });
  assert.equal(kind.signal, 'SIGKILL', punt + ': het kind stierf op zijn punt: ' + kind.status + ' ' + kind.stdout + kind.stderr);
  const melding = JSON.parse(fs.readFileSync(uit, 'utf8'));
  assert.equal(melding.punt, punt);
  // eerst de schijf zoals het kind haar achterliet: een vorm, nooit een mengsel
  const kv = new DatabaseSync(path.join(map, 'store.db'), { readOnly: true });
  let oud;
  try {
    assert.equal(kv.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
    // wat de lader van 00471984 ervan maakt: een blob laadt, een kopregel gooit
    try { oud = JSON.stringify(oudeLader(kv, lezer.kluis).proefNest); } catch (e) { oud = e.name; }
  } finally { kv.close(); }
  const schijf = opSchijf({ ...lezer, map }, 'proefNest');
  assert.equal(oud, schijf.vorm === 'blob' ? schijf.tekst : 'SyntaxError', punt + ': de oudere lader');
  // dan de herstart: een verse wereld laadt dezelfde tekst (en zet een blob weer om)
  const w = laadWereld(map, { sleutel });
  t.after(() => sluit(w));
  const na = opSchijf(w, 'proefNest');
  assert.deepEqual([na.vorm, na.tekst, JSON.stringify(w.d().proefNest)], ['rijen', schijf.tekst, schijf.tekst], punt + ': na de herstart');
  return { melding, schijf, w };
}
for (const sleutel of [null, SLEUTEL]) {
  const met = sleutel ? ' (met sleutel)' : '';
  test('kill -9 voor de COMMIT van de migratie: de oude blob' + met, t => {
    const { melding, schijf, w } = killproef(t, 'migratie-voor', { sleutel, opslag: 'blob' });
    assert.deepEqual([melding.bijCommit, melding.staand < 2], [2, true], 'FULL op de migratiecommit, niet daarvoor');
    assert.deepEqual([schijf.vorm, schijf.tekst], ['blob', OUD]);
    assert.equal(w.teller.omgezet, 1, 'de herstart migreert opnieuw');
  });
  test('kill -9 na de COMMIT van de migratie: de volledige rijenset' + met, t => {
    const { melding, schijf, w } = killproef(t, 'migratie-na', { sleutel, opslag: 'blob' });
    assert.equal(melding.bijCommit, 2);
    assert.deepEqual([schijf.vorm, schijf.tekst], ['rijen', OUD]);
    assert.equal(w.teller.omgezet, 0);
  });
  test('kill -9 tussen de ledenrijen en de kopregel van een save: de vorige commit' + met, t => {
    const { melding, schijf } = killproef(t, 'save-tussen', { sleutel });
    assert.equal(melding.rijenAlGeschreven, true);
    assert.notEqual(melding.bedoeld, OUD);
    assert.deepEqual([schijf.vorm, schijf.tekst], ['rijen', OUD]);
  });
  test('kill -9 na de COMMIT van een save, voor memo en laatsteJson: de nieuwe commit' + met, t => {
    const { melding, schijf } = killproef(t, 'save-na', { sleutel });
    assert.deepEqual([melding.bijCommit, melding.staand < 2], [2, true], 'saveDuurzaam: FULL op de COMMIT');
    assert.notEqual(melding.bedoeld, OUD);
    assert.deepEqual([schijf.vorm, schijf.tekst], ['rijen', melding.bedoeld]);
  });
  test('kill -9 midden in de poll van een tweede proces: de commit van de schrijver' + met, t => {
    const { melding, schijf } = killproef(t, 'poll', { sleutel });
    assert.equal(melding.voor, OUD);
    assert.ok(melding.rijenGelezen > 1, 'het kind las de rijen al');
    assert.notEqual(melding.bedoeld, OUD);
    assert.deepEqual([schijf.vorm, schijf.tekst], ['rijen', melding.bedoeld]);
  });
  test('kill -9 in de terugrol, voor zijn COMMIT: alles nog als rijen' + met, t => {
    const { schijf } = killproef(t, 'terug-voor', { sleutel });
    assert.deepEqual([schijf.vorm, schijf.tekst], ['rijen', OUD]);
  });
  test('kill -9 in de terugrol, na zijn COMMIT: de hele blob, die de oudere lader laadt' + met, t => {
    const { melding, schijf, w } = killproef(t, 'terug-na', { sleutel });
    assert.equal(melding.bijCommit, 2, 'FULL op de COMMIT van de terugrol');
    assert.deepEqual([schijf.vorm, schijf.tekst], ['blob', OUD]);
    assert.equal(w.teller.omgezet, 1, 'deze software zet het bij de herstart weer om');
  });
}
