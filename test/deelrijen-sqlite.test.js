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
      wist rijen en merk (daarna mag oudere software haar weer als blob
      scheppen), en de lader van 00471984 weigert de omgezette opslag.
   4. TWEE INSTANTIES OP EEN BESTAND: in het draaiboek hieronder (verschillende
      leden, hetzelfde lid, wissen, de samenvoeging in save en poll) geven de
      deelrijen letterlijk wat het pad van de hele tekst geeft. Niet in elke
      volgorde: draait een instantie terug wat de ander al met open werk
      samenvoegde, dan houden de deelrijen de teruggedraaide waarde en zet het
      blobpad de oude terug (dat is een bekende fout van het blobpad). Een poll
      zonder open werk houdt de kopregel in laatsteJson, ook als er daarna
      niemand anders meer schrijft.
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
const fs = require('node:fs'), path = require('node:path');
const { spawnSync } = require('node:child_process');
const { DatabaseSync } = require('node:sqlite');
const { zaad, collectie, muteer, telGewijzigd, oudeLader } = require('./lib/deelrijen-reeks');

process.env.RTG_DEELRIJEN_ORAKEL = '1';
const WORTEL = path.join(__dirname, '..');
const SLEUTEL = 'cd'.repeat(32);

/* ---------- een echte opslag, per wereld een eigen modulegraaf ---------- */
// laadWereld en de schijflezers staan in test/lib/deelrijen-wereld.js (ook voor de poorttoets)
const { laadWereld, sluit, nieuweMap, oudeOpslag, opSchijf, zonderMax } = require('./lib/deelrijen-wereld');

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
  // een plan met een verkeerde lengte: het orakel in sqlite-saveplan.js houdt de save VOOR de commit tegen
  const voor = opSchijf(w, 'proefNest');
  w.deelrijen.plan = (...a) => { const p = echtPlan(...a); p.lengte++; return p; };
  w.d().proefNest.kaart.d = 4;
  try { assert.throws(() => w.db.save(['proefNest']), /deelrijen-orakel: proefNest wijkt af/); }
  finally { w.deelrijen.plan = echtPlan; }
  assert.deepEqual(opSchijf(w, 'proefNest'), voor, 'niets gecommit');
});

/* JSON.rawJSON in een omgezette collectie (de aanval van ronde 2, p15 en p16). Het blobpad
   bewaart de ruwe tekst letterlijk (serialiseerVoorOpslag leest de target achter de proxy);
   de deelrijen moeten dezelfde bytes op schijf zetten en na een herstart dezelfde waarde
   geven, met het orakel aan en uit. Voorheen zette het skelet de proxy van een rawJSON als
   {"rawJSON":"1.0"} neer (na een herstart een object in plaats van een getal) en normaliseerde
   het samenstellen '1.0' tot 1, '\u0041' tot "A" en 1e400 tot null. */
test('JSON.rawJSON door de echte save en een herstart: dezelfde bytes en waarde als het blobpad, met en zonder orakel', t => {
  const R = JSON.rawJSON;
  const gevallen = [
    ['proefKaart', () => ({ a: R('1.0'), b: 2 }), '{"a":1.0,"b":2}'],
    ['proefKaart', () => ({ a: { x: R('"\\u0041"') }, b: 2 }), '{"a":{"x":"\\u0041"},"b":2}'],
    ['proefKaart', () => ({ a: R('1e400') }), '{"a":1e400}'],
    ['proefNest', () => ({ kaart: { a: { n: 1 } }, z: R('1.0') }), '{"kaart":{"a":{"n":1}},"z":1.0}'],
    ['proefKaart', () => ({ a: R('1'), b: [R('2')] }), '{"a":1,"b":[2]}']
  ];
  const warn = console.warn;
  try {
    for (const orakel of ['', '1']) {
      process.env.RTG_DEELRIJEN_ORAKEL = orakel;
      for (const [k, maak, tekst] of gevallen) {
        const uit = [], vormen = [];
        for (const naam of [k, 'proefBlob']) {
          const map = nieuweMap(t), A = laadWereld(map);
          A.d()[naam] = maak();
          try { A.db.save([naam]); } finally { sluit(A); }
          const B = laadWereld(map);
          try {
            uit.push([opSchijf(B, naam).tekst, JSON.stringify(B.d()[naam]), typeof B.d()[naam].z]);
            vormen.push(opSchijf(B, naam).vorm);
          } finally { sluit(B); }
        }
        const plek = k + ' ' + tekst + ' orakel ' + (orakel || 'uit');
        assert.deepEqual([uit[1][0], vormen], [tekst, ['rijen', 'blob']], plek + ': het blobpad');
        assert.deepEqual(uit[0], uit[1], plek);
      }
    }
  } finally { process.env.RTG_DEELRIJEN_ORAKEL = '1'; console.warn = warn; }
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
test('de trigger weigert een hele blob via de echte schrijfregel; een grafsteen wist rijen en merk in dezelfde commit', t => {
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
  // de grafsteen: kv-rij weg, alle rijen en het merk weg, en zonder ander merk ook de triggers
  delete w.d().proefNest;
  w.db.save();
  const g = opSchijf(w, 'proefNest');
  assert.deepEqual([g.vorm, g.rijen, g.merk, g.tekst], ['grafsteen', 0, 0, null]);
  assert.deepEqual(w.kv().prepare("SELECT name FROM sqlite_master WHERE type='trigger' AND name LIKE 'kv_deel%'").all(), []);
  assert.equal(w.deps.deelMemo.has('proefNest'), false);
  assert.equal(w.deps.laatsteJson.has('proefNest'), false);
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
  // oudere software kent geen deelrijen en herschept haar als hele blob: geen trigger houdt
  // dat nu nog tegen (voorheen alleen na de terugrol), en de volgende opstart zet haar om
  const k2 = w2.kv();
  k2.exec('BEGIN IMMEDIATE');
  w2.deps.statements().bump.run();
  w2.deps.statements().up.run('proefNest', w2.kluis.versleutel('{"kaart":{"a":5}}'), w2.deps.statements().huidig.get().v);
  k2.exec('COMMIT');
  assert.equal(opSchijf(w2, 'proefNest').vorm, 'blob');
  sluit(w2);
  const w3 = laadWereld(map, { sleutel: SLEUTEL });
  t.after(() => sluit(w3));
  assert.deepEqual([w3.teller.omgezet, opSchijf(w3, 'proefNest').vorm, opSchijf(w3, 'proefNest').tekst], [1, 'rijen', '{"kaart":{"a":5}}']);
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
  // ook dit herplan krijgt de ruwe waarde: een JSON.rawJSON in het skelet blijft letterlijk, geen {"rawJSON":...}
  w.d().proefNest = { kaart: { a: { n: 1 } } };
  w.db.save(['proefNest']);
  w.kv().exec("DELETE FROM kv WHERE key='proefNest'; DELETE FROM kv_deel WHERE sleutel='proefNest'");
  w.d().proefNest.z = JSON.rawJSON('1.0');
  w.db.save(['proefNest']);
  assert.equal(opSchijf(w, 'proefNest').tekst, '{"kaart":{"a":{"n":1}},"z":1.0}');
});

/* ---------- 4. twee instanties op een bestand ---------- */
/* Hetzelfde draaiboek tegen een geregistreerde sleutel (proefKaart) en een
   gewone (proefBlob): in deze volgordes moet de samenvoeging in save en poll
   bytegelijk uitkomen, met dezelfde botsingen. */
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
  test('twee instanties ' + (sleutel ? 'met' : 'zonder') + ' sleutel: in het draaiboek is samenvoegen in save en poll gelijk aan het pad van de hele tekst', t => {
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

test('twee instanties: draait A terug wat B met open werk al samenvoegde, dan houden de deelrijen de teruggedraaide waarde', t => {
  const map = nieuweMap(t), A = laadWereld(map), B = laadWereld(map);
  t.after(() => { sluit(A); sluit(B); });
  const warn = console.warn;
  console.warn = () => {};
  try {
    A.d().proefKaart = { a: { n: 1 }, b: { n: 1 } };
    A.db.save(['proefKaart']); B.poll();
    A.d().proefKaart.a.n = 2; A.db.save(['proefKaart']);
    B.d().proefKaart.b.n = 5;   // open werk in B
    B.poll();                   // B voegt samen: a=2, b=5
    A.d().proefKaart.a.n = 1; A.db.save(['proefKaart']);   // A draait a terug
    B.db.save(['proefKaart']);  // B ziet dat in zijn save en voegt samen tegen de rijen
    A.poll();
  } finally { console.warn = warn; }
  // het blobpad (proefBlob) zou hier a=2 terugzetten: zijn basis bleef van voor de poll
  const want = '{"a":{"n":1},"b":{"n":5}}';
  assert.deepEqual([opSchijf(A, 'proefKaart').tekst, JSON.stringify(A.d().proefKaart), JSON.stringify(B.d().proefKaart)], [want, want, want]);
});

/* De voorcheck (server/db/voorcheck.js) slaat een grote collectie met een gelijk aantal leden
   even over, op de lengte die de save hem gaf. Bij een omgezette collectie komt die uit het
   plan, ook na een samenvoeging; bij een geregistreerde collectie die als blob bleef staan,
   uit de samengevoegde tekst. De grens staat hier op 40 bytes: een tekst van 41 mag overslaan,
   een van 40 niet. */
function grootWereld(map) {
  // een ruim tijdvenster: ook op een drukke machine valt slaatOver hieronder er niet buiten
  const env = { RTG_SQLITE_GROOT_BYTES: '40', RTG_SQLITE_GROOT_MS: '600000' }, oud = {};
  for (const [n, v] of Object.entries(env)) { oud[n] = process.env[n]; process.env[n] = v; }
  try { return laadWereld(map); } finally {
    for (const n of Object.keys(env)) if (oud[n] === undefined) delete process.env[n]; else process.env[n] = oud[n];
  }
}
const slaatOver = (w, k) => w.deps.voorcheck.magOverslaan(k, w.d()[k], false, Date.now());
test('voorcheck: een save van een omgezette collectie geeft hem de lengte van de hele tekst, ook na een samenvoeging', t => {
  const map = nieuweMap(t), A = grootWereld(map), B = grootWereld(map);
  t.after(() => { sluit(A); sluit(B); });
  assert.deepEqual([A.deps.voorcheck.GROOT_BYTES, A.deps.voorcheck.GROOT_MS], [40, 600000]);
  A.d().proefKaart = { a: { n: 1 }, b: { n: 2 }, cccc: { n: 33 } };   // 41 tekens
  A.d().proefLijst = [{ n: 1 }, { n: 2 }, { n: 3 }, { nnn: 44 }, 555];   // 40 tekens
  A.db.save(['proefKaart', 'proefLijst']);
  assert.deepEqual([JSON.stringify(A.d().proefKaart).length, JSON.stringify(A.d().proefLijst).length], [41, 40]);
  assert.deepEqual([opSchijf(A, 'proefKaart').vorm, slaatOver(A, 'proefKaart'), slaatOver(A, 'proefLijst')], ['rijen', true, false]);
  // B voegt in zijn save samen met wat A ondertussen schreef: de maten van de samengevoegde inhoud
  B.poll();
  A.d().proefKaart.a.n = 7; A.db.save(['proefKaart']);
  B.d().proefKaart.b.n = 8;
  const warn = console.warn;
  console.warn = () => {};
  try { B.db.save(['proefKaart']); } finally { console.warn = warn; }
  assert.equal(opSchijf(B, 'proefKaart').tekst, '{"a":{"n":7},"b":{"n":8},"cccc":{"n":33}}');
  assert.equal(slaatOver(B, 'proefKaart'), true);
});

test('voorcheck: een geregistreerde collectie die als blob bleef staan, krijgt na een samenvoeging de lengte van de samengevoegde tekst', t => {
  const map = nieuweMap(t);
  oudeOpslag(map, { proefKaart: '{"a":{"n":1}, "b":{"n":2}, "cccc":{"n":33}}' });   // niet exact: blijft een blob
  const A = grootWereld(map), B = grootWereld(map);
  t.after(() => { sluit(A); sluit(B); });
  assert.deepEqual([A.teller.mislukt, B.teller.mislukt], [1, 1]);
  A.d().proefKaart.a.n = 7; A.db.save(['proefKaart']);
  B.d().proefKaart.b.n = 8;
  const warn = console.warn;
  console.warn = () => {};
  try { B.db.save(['proefKaart']); } finally { console.warn = warn; }
  assert.deepEqual([opSchijf(B, 'proefKaart').vorm, opSchijf(B, 'proefKaart').tekst], ['blob', '{"a":{"n":7},"b":{"n":8},"cccc":{"n":33}}']);
  assert.equal(slaatOver(B, 'proefKaart'), true);
});

test('poll zonder open werk: laatsteJson houdt de kopregel, en een eigen save daarna slaagt zonder dat een ander tussendoor schrijft', t => {
  const map = nieuweMap(t), A = laadWereld(map), B = laadWereld(map);
  t.after(() => { sluit(A); sluit(B); });
  A.d().proefKaart = { a: { n: 1 }, b: { n: 2 } };
  A.db.save(['proefKaart']); B.poll();
  A.d().proefKaart.a.n = 10; A.db.save(['proefKaart']);
  B.poll();
  assert.ok(B.deelrijen.isKop(B.deps.laatsteJson.get('proefKaart')), 'laatsteJson houdt de kopregel');
  B.geschreven.length = 0;
  B.d().proefKaart.c = { n: 3 };
  B.db.save(['proefKaart']);
  // alleen het nieuwe lid: het memo kwam na de poll uit de rijen
  assert.deepEqual(B.geschreven, [{ sleutel: 'proefKaart', n: 1 }]);
  assert.equal(opSchijf(A, 'proefKaart').tekst, '{"a":{"n":10},"b":{"n":2},"c":{"n":3}}');
  assert.ok(B.deelrijen.isKop(B.deps.laatsteJson.get('proefKaart')));
});

test('een lid met een toJSON op zijn sleutel: dat deel wordt niet gesplitst, de schijf is de levende tekst', t => {
  const map = nieuweMap(t), w = laadWereld(map);
  t.after(() => sluit(w));
  class Stempel { constructor(n) { this.n = n; } toJSON(k) { return { n: this.n, onder: k }; } }
  // het orakel (RTG_DEELRIJEN_ORAKEL=1) gooit als de schijf iets anders samenstelt
  w.d().proefKaart = { a: new Stempel(1), b: { gewoon: true } };
  w.db.save(['proefKaart']);
  const kop = () => w.deelrijen.leesKop(w.kv().prepare("SELECT val FROM kv WHERE key='proefKaart'").get().val).delen;
  assert.equal(opSchijf(w, 'proefKaart').tekst, '{"a":{"n":1,"onder":"a"},"b":{"gewoon":true}}');
  assert.deepEqual([kop(), opSchijf(w, 'proefKaart').rijen], [[], 1]);
  // zonder toJSON wordt het weer gesplitst, en terug
  w.d().proefKaart.a = { n: 2 };
  w.db.save(['proefKaart']);
  assert.deepEqual([kop(), opSchijf(w, 'proefKaart').rijen], [[''], 3]);
  w.d().proefKaart.b = new Stempel(3);
  w.db.save(['proefKaart']);
  assert.deepEqual([kop(), opSchijf(w, 'proefKaart').tekst], [[], '{"a":{"n":2},"b":{"n":3,"onder":"b"}}']);
});

test('de triggers bestaan alleen zolang er iets omgezet is: zonder registratie kost een kv-schrijf niets extra', t => {
  const map = nieuweMap(t), triggers = w => w.kv().prepare("SELECT name FROM sqlite_master WHERE type='trigger' AND name LIKE 'kv_deel%' ORDER BY name").all().map(r => r.name);
  const w = laadWereld(map);
  w.d().proefBlob = { gewoon: true };
  w.db.save(['proefBlob']);
  assert.deepEqual(triggers(w), []);
  w.d().proefKaart = { a: 1 };
  w.db.save(['proefKaart']);
  assert.deepEqual(triggers(w), ['kv_deel_kop_bij', 'kv_deel_kop_in']);
  sluit(w);
  // de terugrol haalt ze in zijn eigen transactie weg, en een opstart zonder merk maakt ze niet aan
  require('../scripts/deelrijen-terug').terug(map);
  const kv = new DatabaseSync(path.join(map, 'store.db'));
  assert.deepEqual(triggers({ kv: () => kv }), []);
  kv.close();
  const w2 = laadWereld(map, { kaal: true });
  t.after(() => sluit(w2));
  assert.deepEqual([triggers(w2), w2.kv().prepare('SELECT count(*) AS n FROM kv_deel_merk').get().n], [[], 0]);
  assert.deepEqual(JSON.parse(w2.lezer.leesKvTekst(w2.kv(), 'proefKaart')), { a: 1 });
});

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
    // proefLijst kreeg een grafsteen: die nam haar merk al mee, er valt niets op te ruimen
    assert.deepEqual([uit.teruggezet.sort(), uit.opgeruimd.sort()], [['proefKaart', 'proefNest'], ['proefBlob']]);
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

test('terugrol: een ongesplitste niet-canonieke tekst (JSON.rawJSON) haalt de exactheidseis niet; na een opstart en een save wel', t => {
  const map = nieuweMap(t), w = laadWereld(map);
  w.d().proefKaart = { a: JSON.rawJSON('1.0'), b: 2 };
  w.d().proefLijst = [1];
  w.db.save();
  sluit(w);
  assert.equal(opSchijf(w, 'proefKaart').tekst, '{"a":1.0,"b":2}');
  assert.throws(() => terug(map), /proefKaart: de samengestelde tekst is niet exact/);
  assert.deepEqual([opSchijf(w, 'proefKaart').vorm, opSchijf(w, 'proefLijst').vorm], ['rijen', 'rijen'], 'niets teruggezet');
  // na de opstart is de waarde in RAM gewoon 1; de eerstvolgende save zet het skelet canoniek neer
  const w2 = laadWereld(map);
  w2.d().proefKaart.b = 3;
  w2.db.save(['proefKaart']);
  sluit(w2);
  assert.equal(opSchijf(w2, 'proefKaart').tekst, '{"a":1,"b":3}');
  assert.deepEqual(terug(map).teruggezet.sort(), ['proefKaart', 'proefLijst']);
});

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
