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
      zeggen. Het orakel in de motor (RTG_DEELRIJEN_ORAKEL=1) kijkt mee. Dat het
      meldt, is getoetst in drie vormen: voor de commit een verkeerde
      planlengte, na een gewone save een plan dat een rij vergeet, en na een
      samengevoegde save een ledenrij met een andere tekst van dezelfde lengte
      (een geval met de hand en 51 uit de generator).
   2. DE OPSTARTMIGRATIE: een blob wordt kopregel plus rijen met een verse
      versie; een blob die de codec niet letterlijk terugkrijgt blijft staan,
      met een waarschuwing en een tel, en blijft in dat proces een blob; een
      volgende opstart zet hem alsnog om. Een standby migreert niet.
   3. De trigger weigert een hele blob via de echte schrijfregel, een grafsteen
      wist rijen en merk (daarna mag oudere software haar weer als blob
      scheppen), en de lader van 00471984 weigert de omgezette opslag. Een
      grafsteen die de save van een ander proces overneemt, wist daar ook het
      memo: na een herschepping via de poort voegt de save samen met een lege
      basis (een route met de hand, naast dezelfde route in het blobpad).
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
   7. DE DIFFERENTIELE TOETS: dezelfde geseede reeks door een opslag met de
      registratie en door een kale opslag (dezelfde namen als hele blob). Na
      elke commit dezelfde tekst op schijf, na elke herstart dezelfde waarde
      (Object.is per blad), met het orakel aan en uit. In de reeksen:
      JSON.rawJSON (canoniek en niet), trackerproxy's als lid en dieper, een
      toJSON (eigen en geerfd), delen die wisselen tussen gesplitst en niet,
      de save, de samenvoeging in save en poll, de collectiepoort, en met twee
      instanties een grafsteen die de save overneemt en een herschepping via
      de poort. Dit geldt voor de zaden in DIFF_VAST; andere zaden gaan via
      DEELRIJEN_DIFF. Wat het protocol buiten de reeksen houdt en wat een
      reeks afbreekt, staat bij deel 7 zelf.
   8. De vormen uit de derde aanvalsronde met de hand, met het orakel aan en
      uit: een niet-canoniek skelet uit het memo (1.0, een escape, 1e400, -0),
      een lid dat een trackerproxy is, en ruwe leden, proxyleden, een proxy
      dieper, filter en spread en merge3 in poll en save naast het blobpad.
      En een JSON.rawJSON met een losse surrogaat (U+FFFD op schijf in beide).
   9. Drie verdedigende takken: de migratie die de kopregel pas in haar eigen
      transactie ziet (nagebootst met een oude eerste lezing), de samenvoeging
      in de save als er bij de ander een blob staat, en de poll van een
      draaiend proces na een grafsteen plus een nieuwe blob.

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
const { zaad, collectie, muteer, telGewijzigd, oudeLader, zetMerk, zetTeller } = require('./lib/deelrijen-reeks');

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

/* Het orakel na een SAMENGEVOEGDE save (server/db/sqlite-deelrijen.js, samenvoeg en orakel). De twee
   toetsen hierboven en bij deel 9 lopen door de gewone save; de slotkeuring liet zien dat het orakel in
   deze route uit kon zonder dat een toets zakte. De route: A bewaart, B neemt over, zet een lid en
   bewaart; A zet een lid en bewaart ZONDER poll, dus A's save voegt samen en legt de schijf naast
   JSON.stringify van die samenvoeging. Met `kies` krijgt in de transactie van A's save een ledenrij een
   andere geldige tekst van DEZELFDE lengte (een wikkel om deelrijen.schrijf, zonder sleutel is de rij de
   tekst zelf): de lengtecontrole ziet dat niet, alleen de vergelijking van de tekst. Het orakel meldt na
   de COMMIT; de vervalste rij staat er dan. */
const evenLang = t => {
  const n = t.length, keus = n === 1 ? ['8', '9'] : n === 2 ? ['[]', '{}'] : ['x', 'y'].map(c => '"' + c.repeat(n - 2) + '"');
  return keus[0] === t ? keus[1] : keus[0];
};
function samengevoegdeSave(t, naam, begin, kies) {
  const map = nieuweMap(t), A = laadWereld(map), B = laadWereld(map), warn = console.warn;
  console.warn = () => {}; // de melder van merge3 (twee lijsten zonder id botsen)
  try {
    A.d()[naam] = begin;
    A.db.save([naam]); B.poll();
    zetMerk(B.d(), naam, 'vanB'); B.db.save([naam]);
    zetMerk(A.d(), naam, 'vanA');
    let vervalst = null;
    if (kies) {
      const echt = A.deelrijen.schrijf, S = A.deelrijen.SKELET;
      A.deelrijen.schrijf = (kv, p) => {
        const n = echt(kv, p);
        const rijen = kv.prepare('SELECT deel, id, val FROM kv_deel WHERE sleutel = ? ORDER BY deel, id').all(naam).filter(x => !(x.deel === S && x.id === S));
        if (!rijen.length) return n;
        const rij = kies(rijen), nep = evenLang(rij.val);
        assert.equal(kv.prepare('UPDATE kv_deel SET val = ? WHERE sleutel = ? AND deel = ? AND id = ?').run(nep, naam, rij.deel, rij.id).changes, 1);
        vervalst = { deel: rij.deel, id: rij.id, was: rij.val, nep };
        return n;
      };
    }
    let fout = null;
    try { A.db.save([naam]); } catch (e) { fout = e; }
    const s = opSchijf(A, naam);
    return { fout, vervalst, vorm: s.vorm, schijf: s.tekst, samen: JSON.stringify(A.d()[naam]), delen: s.kop ? A.deelrijen.leesKop(s.kop).delen : [] };
  } finally { console.warn = warn; sluit(A); sluit(B); }
}
test('het orakel na een samengevoegde save: een ledenrij met een andere tekst van dezelfde lengte meldt het, zonder vervalsing zwijgt het', t => {
  const schoon = samengevoegdeSave(t, 'proefKaart', { a: { n: 1 } }, null);
  assert.deepEqual([schoon.fout, schoon.vorm, schoon.schijf, schoon.samen], [null, 'rijen', '{"a":{"n":1},"vanA":{"merk":"vanA"},"vanB":{"merk":"vanB"}}', schoon.schijf]);
  const uit = samengevoegdeSave(t, 'proefKaart', { a: { n: 1 } }, rijen => rijen.find(x => x.id === 'a'));
  assert.deepEqual(uit.vervalst, { deel: '', id: 'a', was: '{"n":1}', nep: '"xxxxx"' });
  assert.match(String(uit.fout && uit.fout.message), /^deelrijen-orakel: proefKaart wijkt af$/);
  // de commit staat er: op schijf de vervalste rij, in het geheugen de samenvoeging; even lang, andere tekst
  assert.deepEqual([uit.schijf, uit.samen], ['{"a":"xxxxx","vanA":{"merk":"vanA"},"vanB":{"merk":"vanB"}}', schoon.schijf]);
  // zonder orakel is dezelfde vervalste save stil (de beproeving zet de vlag nooit)
  process.env.RTG_DEELRIJEN_ORAKEL = '';
  try { assert.equal(samengevoegdeSave(t, 'proefKaart', { a: { n: 1 } }, rijen => rijen.find(x => x.id === 'a')).fout, null); }
  finally { process.env.RTG_DEELRIJEN_ORAKEL = '1'; }
});
/* Dezelfde route uit de generator: 60 collecties uit collectie() (een nest, een kaart, een lijst, met
   delen die ontbreken of het verkeerde type hebben), en per collectie een geseede ledenrij die vervalst
   wordt. Zonder ledenrij (niets gesplitst) valt er niets te vervalsen; die gevallen tellen apart. */
test('het orakel na een samengevoegde save, geseed: in elke van de 60 collecties uit de generator die een ledenrij heeft, meldt het een vervalste ledenrij van dezelfde lengte', t => {
  const tel = { gemeld: 0, zonderLeden: 0, proefNest: 0, proefKaart: 0, proefLijst: 0, wortel: 0, genest: 0, eigenLid: 0 };
  for (let n = 0; n < 60; n++) {
    const maak = () => { zetTeller(0); return collectie(zaad(7100 + n)); };
    const [naam, begin] = maak(), plek = 'zaad ' + (7100 + n) + ' ' + naam;
    const schoon = samengevoegdeSave(t, naam, begin, null);
    assert.deepEqual([schoon.fout, schoon.vorm, schoon.schijf], [null, 'rijen', schoon.samen], plek + ': zonder vervalsing zwijgt het orakel');
    const kr = zaad(9100 + n), uit = samengevoegdeSave(t, naam, maak()[1], rijen => rijen[Math.floor(kr() * rijen.length)]);
    if (!uit.vervalst) {
      assert.deepEqual([uit.fout, uit.delen, uit.schijf], [null, [], schoon.schijf], plek + ': niets gesplitst, niets vervalst');
      tel.zonderLeden++;
      continue;
    }
    assert.match(String(uit.fout && uit.fout.message), new RegExp('^deelrijen-orakel: ' + naam + ' wijkt af$'), plek + ' ' + JSON.stringify(uit.vervalst));
    assert.deepEqual([uit.samen, uit.schijf.length, uit.schijf === uit.samen], [schoon.samen, uit.samen.length, false], plek + ': even lang, andere tekst');
    tel.gemeld++; tel[naam]++;
    tel[uit.vervalst.deel === '' ? 'wortel' : uit.vervalst.deel.includes('.') ? 'genest' : 'eigenLid']++;
  }
  t.diagnostic(JSON.stringify(tel));
  for (const [k, n] of Object.entries(tel)) assert.ok(n > 0, k + ' kwam niet voor: ' + JSON.stringify(tel));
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

/* Een grafsteen die de SAVE overneemt (niet de poll), haalt bij dat proces ook het memo weg
   (server/db/sqlite-save.js, overgenomenGrafstenen). De slotkeuring liet zien dat de regel die het memo
   wist kon verdwijnen zonder dat een toets zakte, en wat dat kost: schept het andere proces de collectie
   daarna opnieuw via de poort en bewaart dit proces zonder poll nieuw werk, dan was de basis van de
   samenvoeging de inhoud van VOOR de grafsteen, en golden de leden a en b van het andere proces als
   hier gewist. De route, voor de geregistreerde naam en voor dezelfde naam in een kale opslag (het
   blobpad, dat laatsteJson wist): A wist, B bewaart open werk zonder poll, A schept opnieuw via de
   poort met a, b en z, B zet een verse collectie met q en bewaart zonder poll. */
for (const kaal of [false, true])
  test('een grafsteen die de save overneemt, wist ook het memo: na een herschepping via de poort voegt de save samen met een lege basis' + (kaal ? ' (blobpad)' : ''), t => {
    const map = nieuweMap(t);
    oudeOpslag(map, { proefKaart: '{"a":{"n":1},"b":{"n":2}}' });
    const A = laadWereld(map, { kaal }), B = laadWereld(map, { kaal }), warn = console.warn;
    t.after(() => { sluit(A); sluit(B); });
    console.warn = () => {};
    try {
      assert.equal(opSchijf(A, 'proefKaart').vorm, kaal ? 'blob' : 'rijen');
      delete A.d().proefKaart; A.db.save();
      B.d().proefKaart.b.n = 8; B.db.save(['proefKaart']);              // geen poll: de save neemt de grafsteen over
      assert.deepEqual([opSchijf(B, 'proefKaart').vorm, B.d().proefKaart, B.deps.laatsteJson.has('proefKaart'), B.deps.deelMemo.has('proefKaart')],
        ['grafsteen', undefined, false, false]);
      A.db.bewerkCollectie('proefKaart', c => { c.a = { n: 1 }; c.b = { n: 2 }; c.z = { n: 9 }; });
      B.d().proefKaart = { q: { n: 7 } };
      B.db.save(['proefKaart']);                                        // geen poll: samenvoegen in de save
      const s = opSchijf(B, 'proefKaart');
      assert.deepEqual([s.vorm, s.tekst], [kaal ? 'blob' : 'rijen', '{"q":{"n":7},"a":{"n":1},"b":{"n":2},"z":{"n":9}}']);
      assert.equal(JSON.stringify(B.d().proefKaart), s.tekst);
    } finally { console.warn = warn; }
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

/* ---------- 7. de differentiele toets: dezelfde reeks door de deelrijen en door het blobpad ---------- */
/* Twee opslagen lopen dezelfde geseede reeks: een met de registratie (kopregel plus rijen) en
   een kale, waar dezelfde namen als hele blob staan. Na ELKE commit is de tekst op schijf
   (via kv-lezer) in beide dezelfde, en na elke herstart is de geladen waarde blad voor blad
   dezelfde (Object.is: -0 naast 0, Infinity uit 1e400). De reeksen dragen wat drie aanvalsrondes
   telkens in een nieuwe vorm vonden (test/lib/deelrijen-reeks.js, onderaan):
   - JSON.rawJSON, canoniek en niet ('1.0', 1e400, -0, een escape, een groot geheel getal), als
     veld van het skelet, als deel, als lid en dieper;
   - leden en geneste waarden die een trackerproxy zijn: een gelezen verwijzing in een vers
     objectletterlijk, filter, map en spread, en met twee instanties wat merge3 teruggeeft in de
     poll en in de save;
   - een toJSON, eigen en geerfd, op een lid, dieper en op een houder;
   - commits na elkaar waarin een deel wisselt tussen gesplitst en niet gesplitst, met het memo
     van de vorige commit of (na een herstart) dat uit de rijen ertussen.
   De collectiepoort doet mee: in ongeveer een op de zeven stappen legt haar bewerker zelf een
   vreemde vorm vast, voor de save van die stap.
   WAT HET PROTOCOL BUITEN DE REEKSEN HOUDT, met twee instanties. Het blobpad houdt na een poll
   die werk van de ander binnenhaalt terwijl er open werk is (of terwijl een JSON.rawJSON in
   het geheugen de vergelijking met de basis laat verschillen) zijn oude basis; de deelrijen
   schuiven de basis mee met het memo. Daarop lopen de paden uiteen, niet op de tekst van een
   commit (de bekende fout van het blobpad, zie hierboven bij 4). Daarom: (a) na zo'n poll zet
   dezelfde instantie een nieuw lid en bewaart ze, voordat de ander weer schrijft (anders: de
   toets 'draait A terug wat B met open werk al samenvoegde' bij deel 4); (b) de poort loopt
   niet in de stap waarin die instantie net werk van de ander binnenhaalde (anders: de toets
   'na een poll met open werk en dan de poort' bij deel 8, dezelfde inhoud in een andere
   volgorde); (c) elke reeks begint met twee vers geladen instanties, zodat er geen open werk
   of oude basis van een andere collectie uit een vorige reeks meeloopt.
   HET LID VAN (a) STAAT IN DE TEKST. Een toJSON kan een nieuw lid uit de tekst houden; dan is de
   save leeg en klopt regel (a) niet meer. zetMerk (test/lib/deelrijen-reeks.js) verlegt het lid
   daarom tot het in de tekst staat; de teller merkVerlegd zegt hoe vaak.
   EEN TypeError UIT GEDEELDE CODE breekt een reeks af en is geen afwijking: merge3
   (server/db/merge.js, niet van deze tranche) gooit op een lijstlid {a, b} dat niet naar een tekst
   kan, en zet een geerfde toJSON als eigen veld neer, waarna JSON.stringify gooit. De toets eist
   dan in elke wereld dat er geen transactie open staat en dat de laatste commit nog op schijf
   staat, en via het logboek dat de kale wereld op dezelfde stap dezelfde melding geeft; de
   volgende reeks begint met vers geladen instanties. In de vaste lijst komt dat per orakelstand
   een keer voor (zaad 4447, twee instanties, proefNest reeks 8 stap 9: 'toISOString is not a
   function'); met een instantie is die tak in de vaste lijst niet geraakt.
   EEN SCHRIJF OP Object.prototype UIT GEDEELDE CODE (merge3 via de trackerproxy, ook niet van deze
   tranche) beeindigt een reeks evenzo en is evenmin een afwijking van deze motor; wat de toets dan
   doet en eist, staat bij `vervuild` hieronder. In de vaste lijst komt dat per orakelstand een
   keer voor (zaad 73, twee instanties, proefKaart reeks 12 stap 2: acht sleutels op
   Object.prototype en '{}' op schijf, in beide werelden); de teller opObjectPrototype telt de
   sleutels. Met een instantie is ook die tak in de vaste lijst niet geraakt.
   DE GRAFSTEENROUTE (twee instanties, na de stappen van ongeveer vier op de tien reeksen) staat
   bij de functie grafsteen hieronder.
   OP SCHIJF GEMETEN bij elke commit: heeft de collectie een gesplitst deel, dan is haar skelet en
   elke rijtekst canoniek. Dat is geen telling in het geheugen: daar kan een niet-canonieke
   JSON.rawJSON onder een lid hangen zonder in de tekst te staan (een toJSON erboven). */
const { vreemdeStap, besmet, zet } = require('./lib/deelrijen-reeks');
const { isProxy } = require('node:util').types;
const canoniek = t => JSON.stringify(JSON.parse(t)) === t;

// elk blad met zijn pad, zo dat de vergelijking Object.is is (-0 naast 0, Infinity)
function bladen(v, pad = '', uit = []) {
  if (v !== null && typeof v === 'object') {
    const ks = Object.keys(v);
    if (!ks.length) uit.push(pad + (Array.isArray(v) ? ' []' : ' {}'));
    for (const k of ks) bladen(v[k], pad + '/' + JSON.stringify(k), uit);
  } else uit.push(pad + ' ' + typeof v + ' ' + (Object.is(v, -0) ? '-0' : String(v)));
  return uit;
}

/* Wat er bij deze commit werkelijk in de ruwe target stond, geteld per soort: alleen zo is te
   zien dat de reeksen een vreemde vorm ook raken terwijl het deel GESPLITST is. */
function telVormen(X, naam, delen, tel) {
  const ruw = v => X.deps.mutaties.ruwVoorOpslag(v), wortel = ruw(X.d()[naam]);
  const gesplitst = new Map();
  for (const deel of delen) {
    let c = wortel;
    for (const s of deel === '' ? [] : deel.split('.')) c = c[s];
    gesplitst.set(ruw(c), c);
  }
  const loop = (v, inLid, achterProxy) => {
    if (v === null || typeof v !== 'object') return;
    if (isProxy(v)) { if (inLid) tel.proxyOnderLid++; achterProxy = true; v = ruw(v); }
    if (JSON.isRawJSON(v)) {
      const soort = achterProxy ? 'AchterProxy' : canoniek(v.rawJSON) ? 'Canoniek' : 'Anders';
      tel['rauw' + soort + (inLid ? 'InLid' : delen.length ? 'InSkelet' : 'Ongesplitst')]++;
      return;
    }
    if (typeof v.toJSON === 'function') tel['toJSON' + (inLid ? 'OnderLid' : delen.length ? 'InSkelet' : 'Ongesplitst')]++;
    if (!inLid && gesplitst.has(v)) {
      const c = gesplitst.get(v);
      for (const id of Object.keys(c)) {
        const lid = c[id];
        if (isProxy(lid)) tel.proxyLid++;
        loop(lid, true, achterProxy);
      }
      return;
    }
    if (Array.isArray(v) || [Object.prototype, null].includes(Object.getPrototypeOf(v))) for (const k of Object.keys(v)) loop(v[k], inLid, achterProxy);
  };
  loop(wortel, false, false);
}

function differentieel(t, { zaadNr, kaal, sleutel = null, twee = false, reeksen, stappen }) {
  const map = nieuweMap(t), opties = { sleutel, kaal };
  const w = [laadWereld(map, opties)];
  if (twee) w.push(laadWereld(map, opties));
  t.after(() => w.forEach(sluit));
  // rg: een eigen generator voor de grafsteenroute, zodat de reeksen uit r er niet door verschuiven
  const r = zaad(zaadNr), rg = zaad(zaadNr + 7919), log = [];
  const tel = { commits: 0, herstarts: 0, afgebroken: 0, gooide: 0, poort: 0, pollVoor: 0, pollMetWerk: 0, samenInSave: 0, zonderDelen: 0, metDelen: 0,
    werdGesplitst: 0, werdOngesplitst: 0, proxyLid: 0, proxyOnderLid: 0, rauwCanoniekInLid: 0, rauwAchterProxyInLid: 0, rauwAndersInLid: 0,
    rauwCanoniekInSkelet: 0, rauwAndersInSkelet: 0, rauwAchterProxyInSkelet: 0, rauwCanoniekOngesplitst: 0, rauwAndersOngesplitst: 0,
    rauwAchterProxyOngesplitst: 0, toJSONOnderLid: 0, toJSONInSkelet: 0, toJSONOngesplitst: 0,
    tekstenOpSchijf: 0, andersOngesplitstOpSchijf: 0, merkVerlegd: 0, typefout: 0, grafsteen: 0, opObjectPrototype: 0 };
  zetTeller(0);
  let merk = 0, graf = 0;
  const achter = [false, false];
  let vorigeDelen = null, laatsteSchijf = null;
  // een commit van instantie i: wat staat er nu op schijf, en wat hoort er te staan
  const leg = (i, naam, plek) => {
    const X = w[i], schijf = X.lezer.leesKvTekst(X.kv(), naam);
    log.push([plek, 'schijf', schijf], [plek, 'levend', X.deps.mutaties.serialiseerVoorOpslag(X.d()[naam], naam)]);
    tel.commits++;
    laatsteSchijf = schijf;
    achter[i] = false; achter[1 - i] = true;
    const s = opSchijf(X, naam);
    assert.equal(s.vorm, kaal ? 'blob' : 'rijen', plek);
    if (kaal) return;
    const kop = s.kop, delen = X.deelrijen.leesKop(kop).delen, uitRijen = X.deelrijen.lees(X.kv(), naam);
    assert.equal(X.deps.laatsteJson.get(naam), kop, plek + ': laatsteJson houdt de kopregel');
    assert.equal(uitRijen.tekst, schijf, plek + ': de motor en kv-lezer stellen hetzelfde samen');
    assert.deepEqual(zonderMax(X.deps.deelMemo.get(naam)), zonderMax(uitRijen.memo), plek + ': memo');
    /* OP SCHIJF gemeten, niet in het geheugen: is er een deel gesplitst, dan is het skelet en elke
       rijtekst canoniek (het samenstellen ontleedt elke rij en zou een andere tekst normaliseren). */
    if (delen.length) {
      const teksten = [uitRijen.memo.skelet];
      for (const { rij } of uitRijen.memo.delen.values()) for (const { t } of rij.values()) teksten.push(t);
      for (const tekst of teksten) assert.ok(canoniek(tekst), plek + ': een niet-canonieke tekst op schijf in een gesplitste collectie: ' + tekst);
      tel.tekstenOpSchijf += teksten.length;
    } else if (!canoniek(schijf)) tel.andersOngesplitstOpSchijf++;
    tel[delen.length ? 'metDelen' : 'zonderDelen']++;
    if (vorigeDelen) {
      tel.werdGesplitst += delen.filter(d => !vorigeDelen.includes(d)).length;
      tel.werdOngesplitst += vorigeDelen.filter(d => !delen.includes(d)).length;
    }
    vorigeDelen = delen;
    // alleen als de schijf de levende waarde draagt (niet na een samenvoeging van een andere tekst)
    if (schijf === log.at(-1)[2]) telVormen(X, naam, delen, tel);
  };
  const bewaar = (i, naam, x) => { if (x < 0.25) w[i].db.saveDuurzaam([naam]); else if (x < 0.65) w[i].db.save([naam]); else w[i].db.save(); };
  /* VOORBESTAAND EN BUITEN DEZE TRANCHE, hier alleen opgeruimd en vastgelegd: merge3 kan via de
     trackerproxy op Object.prototype schrijven. Draagt de basis een eigen sleutel '__proto__' met een
     waarde die geen object is en hebben beide kanten hem niet meer, dan leest merge3 bij ons het
     geerfde '__proto__' (de tracker wikkelt Object.prototype in een proxy), zet dat als prototype van
     de uitkomst, en elke sleutel daarna landt via die proxy op Object.prototype; de uitkomst zelf mist
     die sleutels. Zo op de basis 3d48fc42 en evenzo in het blobpad. Na elke poll, poortcommit en save
     kijkt de toets: staat er iets op Object.prototype, dan gaat het weer weg, komen de sleutels en de
     tekst op schijf in het logboek (de kale wereld moet op dezelfde stap hetzelfde melden) en eindigt
     de reeks; de volgende begint met vers geladen instanties. */
  const hoort = new Map(Reflect.ownKeys(Object.prototype).map(k => [k, Object.getOwnPropertyDescriptor(Object.prototype, k)]));
  const herstelPrototype = () => {
    const gezet = [];
    for (const k of new Set([...Reflect.ownKeys(Object.prototype), ...hoort.keys()])) {
      const d = Object.getOwnPropertyDescriptor(Object.prototype, k), h = hoort.get(k);
      if (d && h && d.value === h.value && d.get === h.get && d.set === h.set) continue;
      gezet.push(String(k));
      if (h) Object.defineProperty(Object.prototype, k, h); else delete Object.prototype[k];
    }
    return gezet;
  };
  const vervuild = (i, naam, plek) => {
    const gezet = herstelPrototype();
    if (!gezet.length) return false;
    log.push([plek, 'op Object.prototype gezet', JSON.stringify(gezet)], [plek, 'schijf daarna', w[i].lezer.leesKvTekst(w[i].kv(), naam)]);
    tel.opObjectPrototype += gezet.length;
    return true;
  };
  /* Een TypeError uit GEDEELDE code (merge3 in server/db/merge.js op een lijstlid {a, b} dat niet naar
     een tekst kan, of JSON.stringify van wat merge3 teruggaf: een geerfde toJSON als eigen veld). Het
     logboek eist dat de kale wereld op dezelfde stap dezelfde melding geeft. In deze wereld: geen open
     transactie, en op schijf nog de tekst van de laatste commit. De reeks eindigt hier. */
  const typefout = (i, naam, plek, e) => {
    const X = w[i];
    assert.doesNotThrow(() => { X.kv().exec('BEGIN IMMEDIATE'); X.kv().exec('ROLLBACK'); }, plek + ': een open transactie na ' + e.message);
    assert.equal(X.lezer.leesKvTekst(X.kv(), naam), laatsteSchijf, plek + ': na ' + e.message + ' staat de laatste commit niet meer op schijf');
    log.push([plek, 'gooide', e.message]);
    tel.typefout++;
  };
  /* DE GRAFSTEENROUTE (slotkeuring pas 1, overlever r1 #15), na de stappen van een reeks met twee
     instanties, zonder poll. G wist de collectie en bewaart: een grafsteen. H zet een lid en bewaart:
     de save neemt de grafsteen over, en bij H zijn de collectie, laatsteJson en het memo weg. G schept
     haar opnieuw via de poort, met een geseed deel van de leden van voor de grafsteen en een nieuw lid.
     H zet een verse collectie met een lid neer en bewaart: de save voegt samen met een LEGE basis, in
     beide werelden. Hield H het memo van voor de grafsteen als basis, dan golden de oude leden die H nu
     niet draagt als door H gewist, en stond er een andere tekst op schijf dan in het blobpad. */
  const grafsteen = (naam, plek) => {
    const g = rg() < 0.5 ? 0 : 1, G = w[g], H = w[1 - g];
    // de tekst op schijf kan een getal zijn (een geerfde toJSON op de wortel): dan zijn er geen oude leden
    const ontleed = JSON.parse(laatsteSchijf), oud = ontleed !== null && typeof ontleed === 'object' ? ontleed : {};
    const houd = Object.keys(oud).filter(() => rg() >= 0.25);
    delete G.d()[naam];
    G.db.save();
    zetMerk(H.d(), naam, 'g' + graf++);
    H.db.save([naam]);
    assert.deepEqual([opSchijf(H, naam).vorm, Object.hasOwn(H.d(), naam), H.deps.laatsteJson.has(naam), H.deps.deelMemo.has(naam)],
      ['grafsteen', false, false, false], plek + ': de save nam de grafsteen over, met laatsteJson en het memo');
    log.push([plek, 'grafsteen', String(Object.hasOwn(G.d(), naam))]);
    vorigeDelen = null;
    const nieuw = 'g' + graf++, vers = 'g' + graf++;
    // de poort begint na een grafsteen met een lege kaart, ook voor proefLijst
    G.db.bewerkCollectie(naam, c => {
      for (const k of houd) zet(c, k, oud[k]);
      zet(c, nieuw, { merk: nieuw });
    });
    leg(g, naam, plek + ': herschapen via de poort');
    H.d()[naam] = naam === 'proefNest' ? { kaart: { [vers]: { merk: vers } } } : { [vers]: { merk: vers } };
    H.db.save([naam]);
    if (vervuild(1 - g, naam, plek + ': samengevoegd met een lege basis')) return;
    leg(1 - g, naam, plek + ': samengevoegd met een lege basis');
    tel.grafsteen++;
  };
  const warn = console.warn;
  console.warn = () => {};
  try {
    for (let reeks = 0; reeks < reeksen; reeks++) {
      const [naam, begin] = collectie(r);
      vorigeDelen = null;
      let gebroken = false;
      // met twee instanties begint elke reeks schoon: geen open werk en geen oude basis uit een vorige reeks
      if (twee) for (const i of [0, 1]) { sluit(w[i]); w[i] = laadWereld(map, opties); }
      w[0].d()[naam] = begin;
      w[0].db.save([naam]);
      leg(0, naam, naam + ' reeks ' + reeks + ' begin');
      if (twee) {
        // de tweede instantie neemt haar over en zet er meteen een eigen lid bij
        w[1].poll();
        zetMerk(w[1].d(), naam, 'm' + merk++);
        w[1].db.save([naam]);
        leg(1, naam, naam + ' reeks ' + reeks + ' begin, tweede');
      }
      for (let stap = 0; stap < stappen; stap++) {
        const i = twee && r() < 0.45 ? 1 : 0, plek = naam + ' reeks ' + reeks + ' stap ' + stap + (twee ? ' instantie ' + i : '');
        // de poll: voor het werk, met open werk, of niet (dan voegt de save zelf samen)
        const poll = twee ? r() : 1;
        if (poll < 0.25) { w[i].poll(); tel.pollVoor++; }
        if ((gebroken = vervuild(i, naam, plek + ' (poll voor het werk)'))) break;
        let wat = vreemdeStap(r, w[i].d(), naam, twee ? 'm' + merk++ : undefined);
        if (wat.includes('(gooide)')) tel.gooide++;
        if (wat.includes('(merk verlegd)')) tel.merkVerlegd++;
        if (poll >= 0.25 && poll < 0.5) { w[i].poll(); if (achter[i]) tel.pollMetWerk++; }
        else if (poll >= 0.5 && twee && achter[i]) tel.samenInSave++;
        if ((gebroken = vervuild(i, naam, plek + ' (' + wat + ', poll met werk)'))) break;
        const breek = r() < 0.08, x = r(), z = Math.floor(r() * 2 ** 31);
        const viaPoort = r() < 0.15 && !(poll < 0.5 && achter[i]);
        try {
          if (viaPoort) {
            /* Via de collectiepoort: die voegt het open werk samen met de schijf en legt vast wat
               haar bewerker ervan maakt; de bewerker zet er zelf een vreemde vorm bij. Niet in
               een stap waarin deze instantie net het werk van de ander binnenhaalde (zie de kop). */
            w[i].db.bewerkCollectie(naam, c => {
              try { besmet(zaad(z), c); } catch (e) { if (!(e instanceof TypeError)) throw e; }
            }, x < 0.3 ? { duurzaam: true } : undefined);
            if ((gebroken = vervuild(i, naam, plek + ' (' + wat + ', dan de poort)'))) break;
            leg(i, naam, plek + ' (' + wat + ', dan de poort)');
            tel.poort++;
            wat += ', poort';
          }
          if (breek && !kaal && !twee) {
            // een save die tussen de rijen en de kopregel afbreekt, laat schijf en memo staan
            const voor = w[i].lezer.leesKvTekst(w[i].kv(), naam);
            w[i].breekAf = true;
            try { w[i].db.save([naam]); } catch (e) {
              if (e instanceof TypeError) throw e;
              assert.match(e.message, /afgebroken na de rijen/, plek); tel.afgebroken++;
            } finally { w[i].breekAf = false; }
            assert.equal(w[i].lezer.leesKvTekst(w[i].kv(), naam), voor, plek + ': teruggedraaid');
          }
          bewaar(i, naam, x);
        } catch (e) {
          // wat er ook gooide: stond er intussen iets op Object.prototype, dan is dat de melding
          if ((gebroken = vervuild(i, naam, plek + ' (' + wat + ')'))) break;
          if (!(e instanceof TypeError)) { e.message = plek + ' (' + wat + '): ' + e.message; throw e; }
          typefout(i, naam, plek + ' (' + wat + ')', e);
          gebroken = true;
          break;
        }
        if ((gebroken = vervuild(i, naam, plek + ' (' + wat + ')'))) break;
        leg(i, naam, plek + ' (' + wat + ')');
        if (r() < 0.06) {
          sluit(w[i]);
          w[i] = laadWereld(map, opties);
          if (!kaal) assert.deepEqual(w[i].teller, { omgezet: 0, mislukt: 0 }, plek + ': niets om te zetten');
          log.push([plek, 'na herstart', bladen(w[i].d()[naam]).join('\n')]);
          tel.herstarts++;
          vorigeDelen = null;
        }
      }
      // na een TypeError of een schrijf op Object.prototype staat er in het geheugen werk dat niet te
      // bewaren is (of een object dat blijft doorschrijven): de volgende reeks begint vers
      if (gebroken && !twee) { sluit(w[0]); w[0] = laadWereld(map, opties); }
      if (twee && !gebroken && rg() < 0.4) grafsteen(naam, naam + ' reeks ' + reeks + ' grafsteen');
    }
  } finally {
    console.warn = warn;
    // geen spoor naar de volgende wereld of de volgende toets, ook niet als deze hier zakt
    const rest = herstelPrototype();
    if (rest.length) log.push(['einde', 'op Object.prototype gezet', JSON.stringify(rest)]);
  }
  return { log, tel };
}
// De twee logboeken regel voor regel: de eerste afwijking met haar plek.
function zelfdeLog(deel, heel, wat) {
  for (let n = 0; n < Math.max(deel.log.length, heel.log.length); n++) {
    const a = deel.log[n] || [], b = heel.log[n] || [];
    assert.deepEqual([a[0], a[1]], [b[0], b[1]], wat + ': dezelfde stap op regel ' + n);
    assert.equal(a[2], b[2], wat + ' ' + a[0] + ': ' + a[1]);
  }
}

const DIFF_VAST = [
  { naam: 'een instantie', zaden: [101, 202, 303, 404], reeksen: 30, stappen: 10 },
  { naam: 'een instantie met sleutel', zaden: [505], reeksen: 30, stappen: 10, sleutel: SLEUTEL },
  // 4447: het zaad waarop de slotkeuring een TypeError uit merge3 en een verborgen merk vond;
  // 73: het zaad waarop merge3 op Object.prototype schrijft (zie `vervuild` hierboven)
  { naam: 'twee instanties', zaden: [606, 707, 808, 4447, 73], reeksen: 20, stappen: 10, twee: true,
    ook: ['merkVerlegd', 'typefout', 'opObjectPrototype'] },
  { naam: 'twee instanties met sleutel', zaden: [909], reeksen: 20, stappen: 10, twee: true, sleutel: SLEUTEL }
];
/* Andere zaden zonder de toets te wijzigen: DEELRIJEN_DIFF als JSON in de vorm van DIFF_VAST
   ("sleutel": true wordt de proefsleutel), bijvoorbeeld
   DEELRIJEN_DIFF='[{"naam":"twee instanties","zaden":[1117],"reeksen":200,"stappen":10,"twee":true}]'.
   De eis dat elke teller boven nul staat, geldt alleen voor de vaste lijst; de vergelijking met het
   blobpad en de metingen op schijf gelden altijd. */
const DIFF = !process.env.DEELRIJEN_DIFF ? DIFF_VAST
  : JSON.parse(process.env.DEELRIJEN_DIFF).map(d => ({ ...d, ...(d.sleutel ? { sleutel: SLEUTEL } : {}) }));
for (const orakel of ['1', '']) for (const { naam, zaden, ook = [], ...opties } of DIFF) {
  test('differentieel, ' + naam + ', orakel ' + (orakel ? 'aan' : 'uit') + ': na elke commit dezelfde tekst op schijf als het blobpad, na elke herstart dezelfde waarde', t => {
    process.env.RTG_DEELRIJEN_ORAKEL = orakel;
    const som = {};
    try {
      for (const zaadNr of zaden) {
        const deel = differentieel(t, { zaadNr, kaal: false, ...opties }), heel = differentieel(t, { zaadNr, kaal: true, ...opties });
        zelfdeLog(deel, heel, 'zaad ' + zaadNr);
        for (const [k, n] of Object.entries(deel.tel)) som[k] = (som[k] || 0) + n;
      }
    } finally { process.env.RTG_DEELRIJEN_ORAKEL = '1'; }
    t.diagnostic(JSON.stringify(som));
    if (DIFF !== DIFF_VAST) return;
    /* De reeksen raakten elke weg en elke vorm werkelijk, ook terwijl het deel gesplitst was. De
       tellers `rauw...` en `toJSON...` tellen in het GEHEUGEN bij een commit; rauwAndersInLid en
       rauwAndersInSkelet staan er niet bij, want die tellen ook wat een toJSON erboven of een
       niet-indexsleutel van een lijst uit de tekst houdt. Wat er op SCHIJF staat, meet leg(): bij elke
       commit met een gesplitst deel is elke tekst canoniek (tekstenOpSchijf telt ze), en een
       niet-canonieke tekst kwam voor in een collectie zonder gesplitst deel (andersOngesplitstOpSchijf). */
    const moet = ['herstarts', 'poort', 'zonderDelen', 'metDelen', 'werdGesplitst', 'werdOngesplitst', 'proxyLid', 'proxyOnderLid',
      'rauwCanoniekInLid', 'rauwAchterProxyInLid', 'rauwCanoniekInSkelet', 'rauwAchterProxyInSkelet', 'rauwCanoniekOngesplitst',
      'rauwAndersOngesplitst', 'rauwAchterProxyOngesplitst', 'toJSONOnderLid', 'toJSONInSkelet', 'toJSONOngesplitst',
      'tekstenOpSchijf', 'andersOngesplitstOpSchijf', ...ook,
      ...(opties.twee ? ['pollVoor', 'pollMetWerk', 'samenInSave', 'grafsteen'] : ['afgebroken'])];
    for (const k of moet) assert.ok(som[k] > 0, k + ' kwam niet voor');
  });
}

/* ---------- 8. de vormen uit de derde aanvalsronde, met de hand ---------- */
/* Hetzelfde draaiboek op een geregistreerde naam en op dezelfde naam in een kale opslag (het
   blobpad). Een stap is [instantie, werk]; het werk doet zijn eigen save of poll. Na elke stap
   de tekst op schijf en (geregistreerd) de delen van de kopregel en de rijen; aan het eind een
   herstart en de bladen van de geladen waarde. */
function tweeling(t, naam, stappen, instanties = 1) {
  const uit = {};
  for (const kaal of [false, true]) {
    const map = nieuweMap(t), w = [];
    for (let i = 0; i < instanties; i++) w.push(laadWereld(map, { kaal }));
    const schijf = [], delen = [], rijen = [];
    for (const [i, werk] of stappen) {
      werk(w[i]);
      schijf.push(w[0].lezer.leesKvTekst(w[0].kv(), naam));
      if (kaal) continue;
      delen.push(w[0].deelrijen.leesKop(opSchijf(w[0], naam).kop).delen);
      rijen.push(Object.fromEntries(w[0].kv().prepare("SELECT id, val FROM kv_deel WHERE sleutel = ? AND deel <> '#'").all(naam).map(x => [x.id, x.val])));
    }
    w.forEach(sluit);
    const na = laadWereld(map, { kaal });
    uit[kaal ? 'heel' : 'deel'] = { schijf, delen, rijen, bladen: bladen(na.d()[naam]) };
    sluit(na);
  }
  assert.deepEqual(uit.deel.schijf, uit.heel.schijf, 'na elke stap dezelfde tekst op schijf als het blobpad');
  assert.deepEqual(uit.deel.bladen, uit.heel.bladen, 'na de herstart dezelfde waarde als het blobpad');
  return uit.deel;
}
const metOrakel = (naam, werk) => {
  for (const orakel of ['1', '']) test(naam + ', orakel ' + (orakel ? 'aan' : 'uit'), t => {
    process.env.RTG_DEELRIJEN_ORAKEL = orakel;
    try { werk(t); } finally { process.env.RTG_DEELRIJEN_ORAKEL = '1'; }
  });
};
const bewaarNest = w => w.db.save(['proefNest']), bewaarKaart = w => w.db.save(['proefKaart']);

metOrakel('een skelet uit het memo dat niet canoniek is (1.0 en een escape): de commit die het deel zou splitsen laat het heel, en de schijf is de tekst van het blobpad', t => {
  for (const [maak, vul, deel, tekst] of [
    [() => ({ kaart: {}, z: JSON.rawJSON('1.0') }), d => { d.kaart.a = { n: 1 }; }, 'kaart', '{"kaart":{"a":{"n":1}},"z":1.0}'],
    [() => ({ lijst: [], z: JSON.rawJSON('"\\u0041"') }), d => { d.lijst.push({ id: 'p', n: 5 }); }, 'lijst', '{"lijst":[{"id":"p","n":5}],"z":"\\u0041"}']
  ]) {
    const u = tweeling(t, 'proefNest', [
      [0, w => { w.d().proefNest = maak(); bewaarNest(w); }],  // niets te splitsen: de hele tekst is het skelet
      [0, w => { vul(w.d().proefNest); bewaarNest(w); }],      // het deel heeft een lid, het skelet is dat uit het memo
      [0, w => { w.d().proefNest.z = 1; bewaarNest(w); }]      // canoniek: nu splitst het wel
    ]);
    assert.equal(u.schijf[1], tekst);
    assert.deepEqual(u.delen, [[], [], [deel]]);
  }
});

metOrakel('hetzelfde met 1e400 en -0: na de herstart de waarde van het blobpad (Infinity en -0, niet null en 0)', t => {
  for (const [rauw, blad] of [['1e400', '/"z" number Infinity'], ['-0', '/"z" number -0']]) {
    const u = tweeling(t, 'proefNest', [
      [0, w => { w.d().proefNest = { kaart: {}, z: JSON.rawJSON(rauw) }; bewaarNest(w); }],
      [0, w => { w.d().proefNest.kaart.a = 1; bewaarNest(w); }]
    ]);
    assert.equal(u.schijf[1], '{"kaart":{"a":1},"z":' + rauw + '}');
    assert.deepEqual(u.delen, [[], []]);
    assert.ok(u.bladen.includes(blad), rauw + ': ' + u.bladen.join(' | '));
  }
});

metOrakel('een lid dat een trackerproxy is (een gelezen verwijzing in een nieuw objectletterlijk) met een JSON.rawJSON erin: de rij draagt de tekst van het blobpad, en het deel blijft gesplitst', t => {
  const u = tweeling(t, 'proefKaart', [
    [0, w => { w.d().proefKaart = { a: { x: JSON.rawJSON('1') } }; bewaarKaart(w); }],
    [0, w => { const ref = w.d().proefKaart.a; w.d().proefKaart = { a: ref, b: 2 }; bewaarKaart(w); }]
  ]);
  assert.deepEqual(u.schijf, ['{"a":{"x":1}}', '{"a":{"x":{"rawJSON":"1"}},"b":2}']);
  assert.deepEqual(u.delen, [[''], ['']]);
  assert.deepEqual(u.rijen[1], { a: '{"x":{"rawJSON":"1"}}', b: '2' });
});

metOrakel('ruwe leden, proxyleden, een proxy dieper in een lid, filter en spread, en wat merge3 teruggeeft in de poll en in de save: telkens de tekst en de waarde van het blobpad', t => {
  const k = w => w.d().proefKaart;
  const u = tweeling(t, 'proefKaart', [
    [0, w => { w.d().proefKaart = { a: { x: JSON.rawJSON('1') }, b: { y: JSON.rawJSON('2') }, c: { n: 3 } }; bewaarKaart(w); }],
    // a en c als gelezen verwijzing, b een nieuw lid met de verwijzing dieper, d ruw
    [0, w => { w.d().proefKaart = { a: k(w).a, b: { in: k(w).b }, c: k(w).c, d: { z: JSON.rawJSON('4') } }; bewaarKaart(w); }],
    // filter en spread over de gelezen kaart
    [0, w => { w.d().proefKaart = { ...Object.fromEntries(Object.entries(k(w)).filter(([id]) => id !== 'c')), e0: [k(w).d].map(x => x)[0] }; bewaarKaart(w); }],
    // de tweede instantie heeft open werk, de eerste schrijft, de tweede pollt (merge3) en bewaart
    [1, w => { w.poll(); k(w).e = { v: JSON.rawJSON('5') }; }],
    [0, w => { k(w).f = { w: JSON.rawJSON('6') }; bewaarKaart(w); }],
    [1, w => { w.poll(); bewaarKaart(w); }],
    // de eerste heeft open werk en bewaart zonder poll: de save voegt zelf samen (merge3)
    [0, w => { k(w).g = { u: JSON.rawJSON('7') }; }],
    [1, w => { k(w).h = { t: JSON.rawJSON('8') }; bewaarKaart(w); }],
    [0, bewaarKaart]
  ], 2);
  const AB = '{"a":{"x":{"rawJSON":"1"}},"b":{"in":{"y":{"rawJSON":"2"}}},', D = '"d":{"z":{"rawJSON":"4"}},"e0":{"z":{"rawJSON":"4"}},';
  assert.equal(u.schijf[1], AB + '"c":{"n":3},"d":{"z":4}}', 'het objectletterlijk');
  assert.equal(u.schijf[5], AB + D + '"e":{"v":{"rawJSON":"5"}},"f":{"w":6}}', 'na de poll met open werk');
  assert.equal(u.schijf[8], AB + D + '"f":{"w":{"rawJSON":"6"}},"g":{"u":{"rawJSON":"7"}},"e":{"v":{"rawJSON":"5"}},"h":{"t":8}}', 'na de samenvoeging in de save');
  assert.ok(u.delen.every(d => d.length === 1 && d[0] === ''), 'na elke stap gesplitst: ' + JSON.stringify(u.delen));
});

/* Waar de deelrijen NIET de bytes van het blobpad geven, en waarom de differentiele toets die
   stap overslaat: na een poll die met open werk het werk van de ander binnenhaalt, houdt het
   blobpad zijn oude basis en schuiven de deelrijen de basis mee. Komt daarna de poort voor de
   save, dan voegt zij tegen een andere basis samen: dezelfde leden, in een andere volgorde. */
test('bekende afwijking van het blobpad: na een poll met open werk en dan de poort staat dezelfde inhoud in een andere ledenvolgorde op schijf', t => {
  const draai = kaal => {
    const map = nieuweMap(t), A = laadWereld(map, { kaal }), B = laadWereld(map, { kaal });
    t.after(() => { sluit(A); sluit(B); });
    A.d().proefKaart = { a: { n: 1 } };
    A.db.save(['proefKaart']); B.poll();
    B.d().proefKaart.x = { n: 9 };                      // open werk in B
    A.d().proefKaart.b = { n: 2 }; A.db.save(['proefKaart']);
    B.poll();                                           // B haalt b binnen, met x nog open
    B.db.bewerkCollectie('proefKaart', c => { c.p = { n: 5 }; });
    return opSchijf(B, 'proefKaart').tekst;
  };
  const deel = draai(false), heel = draai(true);
  assert.deepEqual([deel, heel], ['{"a":{"n":1},"b":{"n":2},"x":{"n":9},"p":{"n":5}}', '{"a":{"n":1},"x":{"n":9},"b":{"n":2},"p":{"n":5}}']);
  assert.deepEqual(Object.entries(JSON.parse(deel)).sort(), Object.entries(JSON.parse(heel)).sort(), 'dezelfde leden met dezelfde waarde');
});

/* Een JSON.rawJSON met een rauwe losse surrogaat erin. node:sqlite schrijft UTF-8, dus op schijf
   staat U+FFFD, bij een blob en bij een geregistreerde collectie (die hem niet splitst) precies
   zo: de tekst die de save bedoelde komt in geen van beide terug. Het orakel ziet dat bij de
   geregistreerde collectie en gooit na de COMMIT; de schijf is dan nog steeds die van het blobpad.
   De generator van deel 7 houdt deze vorm daarom buiten de reeksen. */
test('een JSON.rawJSON met een losse surrogaat: dezelfde bytes als het blobpad (U+FFFD op schijf), en het orakel meldt het na de commit', t => {
  const rauw = () => ({ kaart: { a: 1 }, z: JSON.rawJSON('"\ud800"') }), SCHIJF = '{"kaart":{"a":1},"z":"\ufffd"}';
  process.env.RTG_DEELRIJEN_ORAKEL = '';
  try {
    const u = tweeling(t, 'proefNest', [[0, w => { w.d().proefNest = rauw(); bewaarNest(w); }]]);
    assert.deepEqual([u.schijf, u.delen], [[SCHIJF], [[]]]);
  } finally { process.env.RTG_DEELRIJEN_ORAKEL = '1'; }
  const map = nieuweMap(t), w = laadWereld(map), kaal = laadWereld(nieuweMap(t), { kaal: true });
  t.after(() => { sluit(w); sluit(kaal); });
  w.d().proefNest = rauw();
  kaal.d().proefNest = rauw();
  kaal.db.save(['proefNest']);
  assert.throws(() => w.db.save(['proefNest']), /deelrijen-orakel: proefNest wijkt af/);
  assert.deepEqual([opSchijf(w, 'proefNest').tekst, opSchijf(kaal, 'proefNest').tekst], [SCHIJF, SCHIJF]);
});

/* ---------- 9. drie verdedigende takken (hun mutanten overleefden de derde ronde) ---------- */
/* De opslag zoals oudere software hem na een grafsteen weer vult: een hele blob met een verse
   versie. Dat mag, want de grafsteen nam de rijen, het merk en daarmee de trigger mee. */
function herschepAlsBlob(map, naam, tekst) {
  const kv = new DatabaseSync(path.join(map, 'store.db'));
  try {
    assert.equal(kv.prepare('SELECT deleted FROM kv WHERE key = ?').get(naam).deleted, 1, 'er staat een grafsteen');
    kv.exec('BEGIN IMMEDIATE');
    kv.prepare("UPDATE meta SET v = v + 1 WHERE k = 'ver'").run();
    kv.prepare("UPDATE kv SET val = ?, deleted = 0, ver = (SELECT v FROM meta WHERE k = 'ver') WHERE key = ?").run(tekst, naam);
    kv.exec('COMMIT');
  } finally { kv.close(); }
}
const stil = werk => { const warn = console.warn; console.warn = () => {}; try { return werk(); } finally { console.warn = warn; } };
// A en B kennen proefKaart als omgezet; A wist haar, oudere software schept haar opnieuw als blob
function naGrafsteenEenBlob(t) {
  const map = nieuweMap(t);
  oudeOpslag(map, { proefKaart: '{"a":{"n":1},"b":{"n":2}}' });
  const A = laadWereld(map), B = laadWereld(map);
  t.after(() => { sluit(A); sluit(B); });
  assert.deepEqual([A.teller.omgezet, opSchijf(B, 'proefKaart').vorm, B.deelrijen.isKop(B.deps.laatsteJson.get('proefKaart'))], [1, 'rijen', true]);
  delete A.d().proefKaart;
  A.db.save();
  assert.deepEqual([opSchijf(A, 'proefKaart').vorm, opSchijf(A, 'proefKaart').rijen, opSchijf(A, 'proefKaart').merk], ['grafsteen', 0, 0]);
  herschepAlsBlob(map, 'proefKaart', '{"a":{"n":1},"c":{"n":3}}');
  return B;
}
const SAMEN = '{"a":{"n":1},"b":{"n":8},"c":{"n":3}}';

test('migratie: stond de kopregel er al toen de transactie begon (de goedkope blik zag nog een blob), dan gebeurt er niets: geen tel, geen waarschuwing, de schijf ongewijzigd', t => {
  const map = nieuweMap(t), BLOB = '{"a":1,"b":2}';
  oudeOpslag(map, { proefKaart: BLOB });
  const A = laadWereld(map);
  t.after(() => sluit(A));
  const migratie = require(path.join(WORTEL, 'server', 'db', 'deelrijen-migratie'));
  assert.equal(migratie.teller, A.teller, 'de migratie van deze wereld');
  assert.deepEqual(A.teller, { omgezet: 1, mislukt: 0 });
  const voor = opSchijf(A, 'proefKaart'), echt = A.deps.statements();
  /* De wedloop van twee processen die tegelijk opstarten, nagebootst: de eerste lezing van
     proefKaart (de goedkope blik buiten de transactie) geeft nog de blob van voor de omzetting
     door het andere proces; de lezing in de eigen transactie ziet de kopregel. */
  let blikken = 0;
  const lees = { get: k => (k === 'proefKaart' && !blikken++ ? { val: BLOB, ver: 1, deleted: 0 } : echt.lees.get(k)) };
  const gewaarschuwd = [], warn = console.warn;
  console.warn = (...a) => gewaarschuwd.push(a.join(' '));
  try { migratie.migreer(A.kv(), { bump: echt.bump, huidig: echt.huidig, up: echt.up, lees }); } finally { console.warn = warn; }
  assert.equal(blikken, 2, 'een keer buiten en een keer in de transactie');
  assert.deepEqual([A.teller, gewaarschuwd], [{ omgezet: 1, mislukt: 0 }, []]);
  assert.deepEqual(opSchijf(A, 'proefKaart'), voor);
});

test('samenvoegen in de save: kennen wij de collectie als omgezet en staat er bij hen een blob (na een grafsteen opnieuw geschapen), dan schrijft het plan zonder memo alles opnieuw', t => {
  const B = naGrafsteenEenBlob(t);
  B.d().proefKaart.b.n = 8;   // open werk, geen poll: de save ziet hun nieuwere versie
  B.geschreven.length = 0;
  stil(() => B.db.save(['proefKaart']));
  const s = opSchijf(B, 'proefKaart');
  assert.deepEqual([s.vorm, s.tekst, s.rijen, s.merk], ['rijen', SAMEN, 4, 1]);
  assert.deepEqual(B.geschreven, [{ sleutel: 'proefKaart', n: 3 }], 'alle drie de leden, ook het ongewijzigde');
  assert.deepEqual(zonderMax(B.deps.deelMemo.get('proefKaart')), zonderMax(B.deelrijen.lees(B.kv(), 'proefKaart').memo));
  // en daarna weer alleen wat verandert
  B.d().proefKaart.c.n = 4;
  B.geschreven.length = 0;
  B.db.save(['proefKaart']);
  assert.deepEqual([B.geschreven, opSchijf(B, 'proefKaart').tekst], [[{ sleutel: 'proefKaart', n: 1 }], SAMEN.replace('"n":3', '"n":4')]);
});

test('poll van een draaiend proces: staat er na een grafsteen weer een blob, dan is het memo weg; met open werk schrijft de volgende save alles opnieuw, zonder open werk blijft het een blob', t => {
  // met open werk: laatsteJson houdt de kopregel, het memo is weg, de save plant zonder memo
  const B = naGrafsteenEenBlob(t);
  B.d().proefKaart.b.n = 8;
  stil(() => B.poll());
  assert.deepEqual([B.deps.deelMemo.has('proefKaart'), JSON.stringify(B.d().proefKaart)], [false, SAMEN]);
  B.geschreven.length = 0;
  B.db.save(['proefKaart']);
  const s = opSchijf(B, 'proefKaart');
  assert.deepEqual([s.vorm, s.tekst, s.rijen, s.merk], ['rijen', SAMEN, 4, 1]);
  assert.deepEqual(B.geschreven, [{ sleutel: 'proefKaart', n: 3 }], 'alle drie de leden, ook het ongewijzigde');
  // zonder open werk: dit proces kent haar nu als blob en bewaart haar zo, zonder memo
  const C = naGrafsteenEenBlob(t);
  C.poll();
  assert.deepEqual([C.deps.deelMemo.has('proefKaart'), C.deps.laatsteJson.get('proefKaart')], [false, '{"a":{"n":1},"c":{"n":3}}']);
  C.d().proefKaart.c.n = 5;
  C.geschreven.length = 0;
  C.db.save(['proefKaart']);
  assert.deepEqual([opSchijf(C, 'proefKaart').vorm, opSchijf(C, 'proefKaart').tekst, C.geschreven], ['blob', '{"a":{"n":1},"c":{"n":5}}', []]);
});
