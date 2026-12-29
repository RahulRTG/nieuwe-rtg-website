'use strict';
/* DE GEBOEKTE SLEUTEL HERGEBRUIKT ZIJN EIGEN TEKST, en levert in de gevallen
   van deze toets precies wat de oude formule leverde.

   server/db/economische-boeking-sqlite.js maakte per collectie de levende tekst
   (liveJson), ontleedde de rij, en publiceerde daarna met
   JSON.stringify(begin) als basis, die collectie-publicatie.js weer ontleedde
   terwijl saldoSamen en boekingenSamen hem niet lezen. Bij N150 is
   payBoekingen 330 kB. Nu:
   (a) zonder merge3 is de publicatiebasis liveJson zelf, bewaard in de kaart
       `tekst`; na merge3 blijft het de oude JSON.stringify(begin), want merge3
       kan delen van `lokaal` in het concept zetten en de bewerker kan die
       wijzigen;
   (b) is de rij letterlijk liveJson en draaide merge3 niet, dan is de levende
       kopie (begin) zelf het concept en schrijft de bewerker erin. Daarom komt
       de basis onder (a) uit `tekst` en niet uit begin. Niet voor Saldi:
       saldoSamen leest begin. Niet na merge3: daar kan het concept anders
       uitvallen dan de levende kopie;
   (c) met de vlag die uitsluitend de SQLite-boeking geeft en een combinator
       ontleedt de publicatie de basis pas als de combinator erom vraagt;
       zonder vlag of zonder combinator meteen, zoals voorheen.

   DE MAATSTAF IS DE OUDE FORMULE, hier in de toets uitgeschreven (oud()) en
   losgelaten op de invoer die vlak voor elke boeking is vastgelegd: de rijen,
   de versie, laatsteJson, toegepast en de levende tekst. Na elke boeking moeten
   kv-tekst en versie, laatsteJson en toegepast, db.data en het antwoord
   gelijk zijn.

   WELKE VERKEERDE VERKORTING OP WELK GEVAL ZAKT. Elk is met de hand in de bron
   gezet en tegen dit bestand gedraaid (18 december 2026):
   - liveJson als basis ook na merge3: 'een gelijktijdige schrijver', op
     payStand;
   - de basis weer uit begin, of `tekst` ook zonder merge3 vergeten: 'geen rij,
     daarna de gewone stand', op payStand in de gewone stand;
   - (b) ook voor Saldi: onder meer 'geen rij, daarna de gewone stand';
   - (b) in plaats van merge3: 'r1 geval B'; de rij als `lokaal` zelf aan
     merge3 geven: 'r1 geval B zonder combinator';
   - altijd merge3 zodra er een cache is: 'cache gelijk aan live, een ander
     proces schreef'.

   OPEN GRENS, VASTGELEGD EN NIET HERSTELD. Een collectie zonder combinator na
   merge3: merge3 zet delen van de levende kopie (begin) in het concept, de
   bewerker schrijft erin, en de basis JSON.stringify(begin) bevat zijn werk
   dan al. De publicatie laat dat werk uit db.data weg, terwijl rij en cache
   het hebben. De oude formule deed dat ook. Het geval 'een gelijktijdige
   schrijver' legt die uitkomst op payStand vast en herstelt haar niet. De
   enige aanroeper die collecties meegeeft
   (server/kern/betaalopdracht/terugboeking.js) geeft alleen Saldi en
   Boekingen mee, en die hebben elk een combinator; dat staat in die bron en
   wordt hier niet getoetst. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const crypto = require('crypto');
const { DatabaseSync } = require('node:sqlite');
const maakBoeking = require('../server/db/economische-boeking-sqlite');
const publiceer = require('../server/db/collectie-publicatie');
const { merge3 } = require('../server/db/merge');
const mut = require('../server/db/mutatietracker');
const { maakSleutel, vind, bewegingGelijk, saldoSamen, boekingenSamen } =
  require('../server/db/economische-identiteit');

/* Een omhulsel zoals de versleuteling: wie de rij zonder uitStore leest,
   vergelijkt de verkeerde tekst. */
const naar = s => 'v1:' + s;
const uit = v => { assert.ok(String(v).startsWith('v1:'), 'rij zonder omhulsel'); return v.slice(3); };
const SQL = {
  lees: 'SELECT val, ver, deleted FROM kv WHERE key = ?',
  bump: "UPDATE meta SET v = v + 1 WHERE k = 'ver'",
  huidig: "SELECT v FROM meta WHERE k = 'ver'",
  up: 'INSERT INTO kv(key,val,ver,deleted) VALUES(?,?,?,0) ON CONFLICT(key) DO UPDATE SET val=excluded.val, ver=excluded.ver, deleted=0'
};
const bereid = kv => Object.fromEntries(Object.entries(SQL).map(([n, q]) => [n, kv.prepare(q)]));

function wereld(t, { rijen = {}, cache = {}, live = {} } = {}) {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'econ-tekst-'));
  const bestand = path.join(map, 'kv.db');
  const kv = new DatabaseSync(bestand);
  kv.exec(`CREATE TABLE kv (key TEXT PRIMARY KEY, val TEXT, ver INTEGER NOT NULL DEFAULT 0,
    deleted INTEGER NOT NULL DEFAULT 0); CREATE TABLE meta (k TEXT PRIMARY KEY, v INTEGER);
    INSERT INTO meta(k,v) VALUES('ver',10)`);
  const s = bereid(kv);
  for (const [k, w] of Object.entries(rijen)) s.up.run(k, naar(JSON.stringify(w)), 5);
  const laatsteJson = new Map(Object.entries(cache).map(([k, w]) => [k, JSON.stringify(w)]));
  const toegepast = new Map([...laatsteJson.keys()].map(k => [k, 5]));
  const db = { data: mut.bewaak(JSON.parse(JSON.stringify(live))) };
  const vergeten = [];
  const boek = maakBoeking({ db, verbinding: () => kv, statements: () => s, merge3,
    uitStore: uit, naarStore: naar, laatsteJson, toegepast, voorcheck: { vergeet: k => vergeten.push(k) } });
  /* De gelijktijdige schrijver: een tweede verbinding op hetzelfde bestand,
     met een eigen versie, zoals een tweede proces. */
  const tweede = new DatabaseSync(bestand), s2 = bereid(tweede);
  const schrijf = (k, w) => {
    tweede.exec('BEGIN IMMEDIATE'); s2.bump.run();
    s2.up.run(k, naar(JSON.stringify(w)), Number(s2.huidig.get().v)); tweede.exec('COMMIT');
  };
  t.after(() => { kv.close(); tweede.close(); fs.rmSync(map, { recursive: true, force: true }); });
  return { kv, db, laatsteJson, toegepast, vergeten, boek, schrijf };
}

/* Alles wat een boeking kan raken, als gewone waarden. */
function vang(w) {
  const econ = w.kv.prepare("SELECT 1 FROM sqlite_master WHERE name = 'economische_boekingen'").get()
    ? w.kv.prepare('SELECT sleutel, afdruk, antwoord FROM economische_boekingen').all()
      .map(r => ({ sleutel: r.sleutel, afdruk: r.afdruk, antwoord: r.antwoord })) : [];
  return {
    rijen: new Map(w.kv.prepare('SELECT key, val, ver, deleted FROM kv').all()
      .map(r => [r.key, { val: r.val, ver: Number(r.ver), deleted: Number(r.deleted) }])),
    econ, meta: Number(w.kv.prepare(SQL.huidig).get().v),
    laatste: new Map(w.laatsteJson), toegepast: new Map(w.toegepast),
    live: new Map(Object.keys(w.db.data).map(k => [k, mut.serialiseerVoorOpslag(w.db.data[k])]))
  };
}

/* DE OUDE FORMULE (de ouder van deze wijziging), op de vastgelegde invoer en
   zonder SQLite: verenig, bewerker, commit, publicatie met
   JSON.stringify(begin) als basis en de gretige publicatie zonder vlag. */
function oud(v, invoer, werkVoor) {
  const collecties = [...new Set(invoer.collecties)].sort();
  const data = {};
  for (const [k, t] of v.live) data[k] = JSON.parse(t);
  const laatsteJson = new Map(v.laatste), toegepast = new Map(v.toegepast);
  const rijen = new Map([...v.rijen].map(([k, r]) => [k, { ...r }]));
  const kopie = x => JSON.parse(JSON.stringify(x));
  const gemengd = [];
  function verenig(k, lokaal, lokaalJson, rij) {
    if (!rij) return kopie(lokaal == null ? {} : lokaal);
    const hunJson = uit(rij.val), hun = JSON.parse(hunJson);
    if (!laatsteJson.has(k)) return hun;
    const basisJson = laatsteJson.get(k);
    if (lokaalJson === basisJson) return hun;
    gemengd.push(k);
    return merge3(JSON.parse(basisJson), lokaal, hun);
  }
  const concept = {}, begin = new Map(), liveTekst = new Map();
  for (const k of collecties) {
    const liveJson = data[k] == null ? '{}' : JSON.stringify(data[k]);
    const liveKopie = JSON.parse(liveJson);
    begin.set(k, liveKopie); liveTekst.set(k, liveJson);
    concept[k] = verenig(k, liveKopie, liveJson, v.rijen.get(k) || null);
  }
  const eerder = v.econ.find(r => r.sleutel === invoer.sleutel);
  const econ = v.econ.map(r => ({ ...r })), standen = [];
  let antwoord, meta = v.meta;
  if (eerder) {
    antwoord = JSON.parse(uit(eerder.antwoord));
    assert.ok(bewegingGelijk(invoer.identiteit, antwoord.boeking) && vind(concept, collecties, antwoord));
    for (const k of collecties) {
      const rij = v.rijen.get(k) || null;
      standen.push({ k, waarde: concept[k], json: rij ? uit(rij.val) : JSON.stringify(concept[k]),
        ver: rij && Number(rij.ver) });
    }
  } else {
    const refs = new Map(collecties.map(k => [k, data[k]]));
    const had = new Set(collecties.filter(k => Object.hasOwn(data, k)));
    try {
      for (const k of collecties) data[k] = concept[k];
      antwoord = werkVoor(data)();
      for (const k of collecties) concept[k] = data[k];
    } finally {
      for (const [k, x] of refs) { if (had.has(k)) data[k] = x; else delete data[k]; }
    }
    assert.equal(antwoord.ok, true);
    for (const k of collecties) {
      const json = JSON.stringify(concept[k]);
      rijen.set(k, { val: naar(json), ver: ++meta, deleted: 0 });
      standen.push({ k, waarde: concept[k], json, ver: meta });
    }
    econ.push({ sleutel: invoer.sleutel, afdruk: invoer.afdruk, antwoord: naar(JSON.stringify(antwoord)) });
  }
  const basisAnders = [];
  for (const x of standen) {
    const combineer = /Saldi$/.test(x.k) ? saldoSamen(begin.get(x.k)) :
      (/Boekingen$/.test(x.k) ? boekingenSamen : undefined);
    const basisJson = JSON.stringify(begin.get(x.k));
    if (basisJson !== liveTekst.get(x.k)) basisAnders.push(x.k);
    publiceer({ dataNu: data, sleutel: x.k, basisJson, commitWaarde: x.waarde,
      commitJson: x.json, versie: x.ver, toegepast, laatsteJson, combineer });
  }
  const live = new Map(Object.keys(data).map(k => [k, JSON.stringify(data[k])]));
  return { stand: { rijen, econ, meta, laatste: laatsteJson, toegepast, live },
    vergeten: standen.map(x => x.k), gemengd, basisAnders,
    antwoord: eerder ? Object.assign({}, antwoord, { herhaald: true }) : antwoord };
}

const vlak = s => ({
  rijen: [...s.rijen].sort(), econ: s.econ.slice().sort((a, b) => a.sleutel < b.sleutel ? -1 : 1),
  meta: s.meta, laatste: [...s.laatste].sort(), toegepast: [...s.toegepast].sort(), live: [...s.live].sort()
});

/* Een boeking naast de oude formule. Geeft het antwoord en wat de oude
   formule onderweg zag (welke collecties merge3 kregen, en waar de oude basis
   van liveJson afweek). */
function stap(w, invoer, werkVoor, wat) {
  const v = vang(w);
  const verwacht = oud(v, invoer, werkVoor);
  w.vergeten.length = 0;
  const antwoord = w.boek(invoer, werkVoor(w.db.data));
  assert.deepEqual(vlak(vang(w)), vlak(verwacht.stand), wat + ': rijen, versie, cache, toegepast en db.data');
  assert.equal(JSON.stringify(antwoord), JSON.stringify(verwacht.antwoord), wat + ': antwoord');
  assert.deepEqual(w.vergeten, verwacht.vergeten, wat + ': voorcheck');
  return Object.assign(verwacht, { antwoord, voor: v });
}

const afdruk = n => crypto.createHash('sha256').update('afdruk ' + n).digest('hex');
function boeking(n, centen, van, naar, collecties = ['paySaldi', 'payBoekingen'], extra) {
  const rij = { id: 'PB-' + n, van, naar, centen, soort: 'boeking', ref: 'R' + n };
  const invoer = { sleutel: maakSleutel('pay-stap', ['toets', n]), afdruk: afdruk(n), collecties,
    identiteit: { domein: 'pay', van, naar, centen, soort: 'boeking', ref: 'R' + n } };
  const werkVoor = d => () => {
    if (!Array.isArray(d.payBoekingen)) d.payBoekingen = [];
    d.payBoekingen.unshift({ ...rij });
    const s = d.paySaldi;
    if (!s || typeof s !== 'object' || Array.isArray(s)) d.paySaldi = {};
    d.paySaldi[van] = (d.paySaldi[van] || 0) - centen;
    d.paySaldi[naar] = (d.paySaldi[naar] || 0) + centen;
    if (extra) extra(d);
    return { ok: true, boeking: { ...rij } };
  };
  return { invoer, werkVoor };
}
const doe = (w, b, wat) => stap(w, b.invoer, b.werkVoor, wat);
const ids = w => w.db.data.payBoekingen.map(r => r.id).join(',');
const opSchijf = (w, k) => JSON.parse(uit(w.kv.prepare(SQL.lees).get(k).val));

const b1 = { id: 'PB-b1', van: 'X', naar: 'Y', centen: 5, soort: 'boeking', ref: 'Rb1' };
const l1 = { id: 'PB-l1', van: 'X', naar: 'Y', centen: 7, soort: 'boeking', ref: 'Rl1' };
const w1 = { id: 'PB-w1', van: 'X', naar: 'Y', centen: 9, soort: 'boeking', ref: 'Rw1' };

test('geen rij, daarna de gewone stand, een herhaling en een saldo dat op nul uitkomt', t => {
  const w = wereld(t);
  /* payStand heeft geen combinator. In de gewone stand is zijn rij letterlijk
     de levende tekst: de levende kopie (begin) is dan het concept en de
     bewerker schrijft erin. */
  const alle = ['paySaldi', 'payBoekingen', 'payStand'];
  const log = d => (d.payStand.log ||= []).push('werk');
  doe(w, boeking(1, 300, 'A', 'B', alle, log), 'eerste boeking ooit (geen rij, geen cache, geen live)');
  const r = doe(w, boeking(2, 200, 'B', 'C', alle, log), 'gewone stand: rij, cache en live zijn dezelfde tekst');
  for (const k of alle) assert.deepEqual([uit(r.voor.rijen.get(k).val), r.voor.laatste.get(k)],
    [r.voor.live.get(k), r.voor.live.get(k)], k + ': rij, cache en live waren dezelfde tekst');
  assert.deepEqual(r.gemengd, [], 'merge3 draaide niet');
  assert.deepEqual([...w.db.data.payStand.log], ['werk', 'werk'], 'het werk van de bewerker staat in db.data');
  const voor = vang(w);
  const her = doe(w, boeking(2, 200, 'B', 'C', alle, log), 'herhaling met dezelfde sleutel');
  assert.equal(her.antwoord.herhaald, true);
  assert.deepEqual(vlak(vang(w)), vlak(voor), 'een herhaling schrijft niets: dezelfde rijen en versies');
  doe(w, boeking(3, 100, 'B', 'A'), 'B komt op precies nul');
  assert.equal(w.db.data.paySaldi.B, 0, 'een saldo van nul is een saldo');
  assert.equal(opSchijf(w, 'paySaldi').B, 0);
  assert.equal(ids(w), 'PB-3,PB-2,PB-1');
});

test('geen rij maar wel levende, nog niet bewaarde collecties', t => {
  const w = wereld(t, { live: { paySaldi: { A: 500 }, payBoekingen: [b1] } });
  doe(w, boeking(1, 500, 'A', 'B'), 'geen rij: A gaat naar nul');
  assert.deepEqual({ ...w.db.data.paySaldi }, { A: 0, B: 500 });
  doe(w, boeking(2, 50, 'B', 'A'), 'daarna de gewone stand');
  assert.equal(ids(w), 'PB-2,PB-1,PB-b1');
});

test('lege laatsteJson: de rij geldt, gelijk aan live of niet', t => {
  const stand = { paySaldi: { A: 1000, B: 0 }, payBoekingen: [b1] };
  const gelijk = wereld(t, { rijen: stand, live: stand });
  doe(gelijk, boeking(1, 1000, 'A', 'B'), 'rij is letterlijk live, geen cache; A naar nul');
  doe(gelijk, boeking(2, 10, 'B', 'A'), 'daarna de gewone stand');
  const anders = wereld(t, { rijen: stand, live: { paySaldi: { A: 900, B: 0 }, payBoekingen: [l1, b1] } });
  doe(anders, boeking(1, 100, 'A', 'B'), 'rij wijkt af van live, geen cache');
  assert.equal(ids(anders), 'PB-1,PB-b1,PB-l1', 'de lokale rij blijft via boekingenSamen staan');
});

test('cache gelijk aan live, een ander proces schreef: geboekt op de rij, in haar volgorde en niet in die van merge3', t => {
  const stand = { paySaldi: { A: 1000, B: 0 }, payBoekingen: [b1] };
  const w = wereld(t, { rijen: stand, cache: stand, live: stand });
  // Geen lokaal werk. Intussen een ander proces.
  w.schrijf('payBoekingen', [w1, b1]);
  w.schrijf('paySaldi', { D: 25, A: 1000, B: 0 });
  const r = doe(w, boeking(1, 100, 'A', 'B'), 'de rij is nieuwer dan cache en live');
  assert.deepEqual(r.gemengd, [], 'de oude formule nam de rij zonder merge3');
  /* merge3(X, X, rij) zou de kaart in de volgorde van X zetten: { A, B, D }.
     Op schijf staat de volgorde van de rij. */
  assert.equal(opSchijf(w, 'payBoekingen').map(x => x.id).join(','), 'PB-1,PB-w1,PB-b1');
  assert.equal(JSON.stringify(opSchijf(w, 'paySaldi')), '{"D":25,"A":900,"B":100}');
});

test('r1 geval A: een nog niet bewaarde lokale rij vooraan in payBoekingen blijft vooraan', t => {
  const stand = { paySaldi: { A: 1000, B: 0 }, payBoekingen: [b1] };
  const w = wereld(t, { rijen: stand, cache: stand, live: { paySaldi: stand.paySaldi, payBoekingen: [l1, b1] } });
  const r = doe(w, boeking(1, 100, 'A', 'B'), 'live wijkt af van de cache: merge3');
  assert.deepEqual(r.gemengd, ['payBoekingen'], 'merge3 draaide');
  // nieuwste vooraan: achteraan gold zij als de oudste, en die valt als eerste uit het venster
  assert.equal(opSchijf(w, 'payBoekingen').map(x => x.id).join(','), 'PB-1,PB-l1,PB-b1');
  doe(w, boeking(2, 100, 'A', 'B'), 'daarna');
});

test('r1 geval B: een tweede schrijver legde precies de levende tekst vast', t => {
  const stand = { paySaldi: { A: 1000, B: 0 }, payBoekingen: [b1] };
  const w = wereld(t, { rijen: stand, cache: stand, live: { paySaldi: stand.paySaldi, payBoekingen: [l1, b1] } });
  w.schrijf('payBoekingen', [l1, b1]);
  const r = doe(w, boeking(1, 100, 'A', 'B'), 'rij is letterlijk live, maar de cache is ouder: merge3');
  assert.deepEqual(r.gemengd, ['payBoekingen']);
  assert.equal(opSchijf(w, 'payBoekingen').map(x => x.id).join(','), 'PB-1,PB-l1,PB-b1', 'ook hier in de volgorde die beide kanten hadden');
});

test('r1 geval B zonder combinator: het werk van de bewerker in een deel dat merge3 van de rij nam, staat in db.data', t => {
  const stand = { paySaldi: { A: 1000, B: 0 }, payBoekingen: [b1], payStand: { log: ['a'], n: 1 } };
  const nu = { log: ['a'], n: 2 };
  const w = wereld(t, { rijen: stand, cache: stand, live: { ...stand, payStand: nu } });
  w.schrijf('payStand', nu);
  const alle = ['paySaldi', 'payBoekingen', 'payStand'];
  const r = doe(w, boeking(1, 100, 'A', 'B', alle, d => d.payStand.log.push('werk')),
    'rij is letterlijk live, maar de cache is ouder: merge3');
  assert.deepEqual(r.gemengd, ['payStand']);
  /* `log` is in cache, live en rij gelijk; merge3 geeft dan de kant van de rij
     terug en de bewerker schrijft daarin. Was die kant de levende kopie zelf,
     dan stond zijn werk al in de basis en viel het uit db.data. */
  assert.deepEqual(r.basisAnders, [], 'de oude basis is hier de levende tekst');
  assert.deepEqual([...w.db.data.payStand.log], ['a', 'werk']);
});

test('een gelijktijdige schrijver via een tweede verbinding: merge3 op alle drie', t => {
  const stand = { paySaldi: { A: 1000, B: 0, C: 0 }, payBoekingen: [b1], payStand: { log: ['a'] } };
  const w = wereld(t, { rijen: stand, cache: stand, live: stand });
  // Nog niet bewaard werk in dit proces.
  w.db.data.payBoekingen.unshift({ ...l1 });
  w.db.data.paySaldi.C = 50;
  w.db.data.payStand.log.push('lokaal');
  // Intussen een ander proces.
  w.schrijf('payBoekingen', [w1, b1]);
  w.schrijf('paySaldi', { A: 1000, B: 0, C: 0, D: 25 });
  w.schrijf('payStand', { log: ['a'], extra: 1 });
  const alle = ['paySaldi', 'payBoekingen', 'payStand'];
  const r = doe(w, boeking(1, 100, 'A', 'B', alle, d => d.payStand.log.push('werk')), 'merge3 met een tweede schrijver');
  assert.deepEqual(r.gemengd, ['payBoekingen', 'paySaldi', 'payStand'], 'merge3 draaide voor alle drie');
  /* Hier wijkt de oude basis van liveJson af: merge3 zette de lokale lijst
     van payStand in het concept en de bewerker schreef erin. Met liveJson als
     basis zou de publicatie anders uitkomen. */
  assert.deepEqual(r.basisAnders, ['payStand']);
  const geboekt = opSchijf(w, 'payBoekingen').map(x => x.id);
  assert.ok(geboekt.includes('PB-w1') && geboekt.includes('PB-l1'), 'beide schrijvers staan erin');
  assert.equal(opSchijf(w, 'paySaldi').D, 25);
  /* OPEN GRENS (zie de kop), vastgelegd en niet hersteld: rij en cache hebben
     het werk van de bewerker in payStand, db.data heeft het niet. */
  assert.deepEqual(opSchijf(w, 'payStand'), { log: ['a', 'lokaal', 'werk'], extra: 1 });
  assert.equal(w.laatsteJson.get('payStand'), '{"log":["a","lokaal","werk"],"extra":1}');
  assert.equal(mut.serialiseerVoorOpslag(w.db.data.payStand), '{"log":["a","lokaal"],"extra":1}');
  // Weer lokaal werk, dan dezelfde sleutel opnieuw: herhaling na merge3.
  w.db.data.payBoekingen.unshift({ ...l1, id: 'PB-l2', ref: 'Rl2' });
  const her = doe(w, boeking(1, 100, 'A', 'B', alle, d => d.payStand.log.push('werk')), 'herhaling met merge3');
  assert.equal(her.antwoord.herhaald, true);
  /* payStand mengt ook: met de oude basis (zie hierboven) liet de publicatie
     het 'werk' van de bewerker in live weg, dus live wijkt af van de cache. Dat
     is de uitkomst van de oude formule en blijft hier bytegelijk; geld kent
     het niet, want Saldi en Boekingen hebben een eigen combinator. */
  assert.deepEqual(her.gemengd, ['payBoekingen', 'payStand']);
  doe(w, boeking(2, 5, 'B', 'A', alle), 'daarna');
});

test('de publicatie ontleedt de basis pas op verzoek, en alleen met de vlag en een combinator', () => {
  const basis = () => ({ dataNu: { c: [1] }, sleutel: 'c', commitWaarde: [2], commitJson: '[2]',
    versie: 3, toegepast: new Map(), laatsteJson: new Map() });
  const neemCommit = ({ commit }) => commit;
  // Met de vlag leest niemand de basis: zelfs onleesbare tekst valt niet om.
  const p = Object.assign(basis(), { basisJson: '{kapot', combineer: neemCommit, basisOngebruikt: true });
  assert.deepEqual(publiceer(p).waarde, [2]);
  assert.deepEqual(p.dataNu.c, [2]);
  assert.equal(p.laatsteJson.get('c'), '[2]');
  // Vraagt de combinator hem toch, dan krijgt hij de ontlede basis, een keer ontleed.
  let gezien = [];
  publiceer(Object.assign(basis(), { basisJson: '{"b":1}', basisOngebruikt: true,
    combineer: a => { gezien = [a.basis, a.basis]; return a.commit; } }));
  assert.deepEqual(gezien[0], { b: 1 });
  assert.equal(gezien[0], gezien[1], 'een keer ontleed');
  // Zonder vlag (PostgreSQL, collectie-sqlite) en zonder combinator: zoals altijd.
  assert.throws(() => publiceer(Object.assign(basis(), { basisJson: '{kapot', combineer: neemCommit })), SyntaxError);
  assert.throws(() => publiceer(Object.assign(basis(), { basisJson: '{kapot', basisOngebruikt: true })), SyntaxError);
  let vorm;
  publiceer(Object.assign(basis(), { basisJson: '{"b":1}', combineer: a => { vorm = Object.getOwnPropertyDescriptor(a, 'basis'); return a.commit; } }));
  assert.deepEqual(vorm.value, { b: 1 }, 'zonder vlag een gewone eigenschap, zoals voorheen');
});

test('alleen de SQLite-boeking geeft de vlag', () => {
  const wortel = path.join(__dirname, '..', 'server');
  const gevonden = [];
  (function loop(map) {
    for (const e of fs.readdirSync(map, { withFileTypes: true })) {
      const p = path.join(map, e.name);
      if (e.isDirectory()) { if (e.name !== 'data') loop(p); continue; }
      if (!e.name.endsWith('.js')) continue;
      const bron = fs.readFileSync(p, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
      if (/basisOngebruikt\s*:\s*true/.test(bron)) gevonden.push(path.relative(wortel, p).split(path.sep).join('/'));
    }
  })(wortel);
  assert.deepEqual(gevonden, ['db/economische-boeking-sqlite.js']);
});
