/* HET STEMGEHEIM IN DE OPSLAG: wat een lezer van de database aan elkaar kan
   leggen, zonder een enkele naam. Drie dingen verraden een stem ook als de keuze
   er niet bij staat: de sleutel ernaast, het tijdstip, en de plek in de lijst.

   Alles draait op de echte modules. De lezer in deze toetsen weet precies in
   welke volgorde er gestemd is (de stand is openbaar en loopt mee, dus dat kan)
   en probeert daarmee elke stem aan een mens te hangen.

   De sporen staan in test/stemgeheim-spoor.test.js, de overgang op een draaiende
   server ook.

   Draai los: node --test test/stemgeheim-opslag.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const { merk, merkMet } = require('./lib/merk-proef');
const keten = require('../server/lib/keten');
const { legErtussen, schud } = require('../server/lib/losvolgorde');
const maakOvergang = require('../server/opzet/stemgeheim-overgang');

const DAG = /^\d{4}-\d{2}-\d{2}T00:00:00\.000Z$/;
const AANTAL = 60;
const reeks = (n, f) => Array.from({ length: n }, (_, i) => f(i));

/* Hoe vaak staat hetzelfde op dezelfde plek? In een geschudde lijst is dat
   gemiddeld een keer, hoe lang de lijst ook is; twaalf keer of vaker komt minder
   dan een keer op de miljard voor. */
const zelfdePlek = (a, b) => a.filter((x, i) => x === b[i]).length;
const los = (a, b, wat) => {
  assert.equal(a.length, b.length);
  assert.ok(zelfdePlek(a, b) < 12, wat + ': ' + zelfdePlek(a, b) + ' van de ' + a.length + ' op dezelfde plek');
};

/* De overgang zoals de server hem draait, op een opslag in het geheugen. */
function gaOm(data, hulp = {}) {
  const geopend = [];
  maakOvergang({ verzamelingen: () => data, merk, veeg: () => true, log: { info() {}, warn() {} }, ...hulp,
    bewerkCollectie: (naam, werk) => { geopend.push(naam); return werk(data[naam]); } })();
  return geopend;
}

test('ertussen leggen: elke plek even vaak, en niets raakt weg', () => {
  const plekken = reeks(6, () => 0);
  for (let i = 0; i < 1200; i++) plekken[legErtussen([1, 2, 3, 4, 5], 'x').indexOf('x')]++;
  // 200 verwacht per plek; de grens ligt op ruim zeven keer de spreiding
  for (const n of plekken) assert.ok(n > 100 && n < 300, 'scheve verdeling: ' + plekken.join(' '));
  const lijst = reeks(AANTAL, i => i);
  const g = schud(lijst);
  assert.deepEqual([...g].sort((a, b) => a - b), lijst);
  los(g, lijst, 'schudden');
});

/* ---- het referendum ---- */
function stembureau() {
  const db = { data: { rijkStemmen: [], rijkVerkiezing: { id: 'v1', titel: 'Een veer', open: true, gesloten: null,
    opties: [{ id: 'voor', label: 'Voor', stemmen: 0 }, { id: 'tegen', label: 'Tegen', stemmen: 0 }] } } };
  const bureau = require('../server/kern/overheid/bestuur')({ db, save() {}, nu: () => new Date().toISOString(), jaar: () => 2026,
    id: () => 'x', ref: () => 'x', schoon: String, seed() {}, bericht() {},
    lidstandVan: () => ({ account: true, niveau: { id: 'A4', naam: 'gekeurd' }, leeftijd: 40, leeftijdBron: 'paspoort' }) });
  return { db, bureau };
}

test('referendum: het register zegt wie er stemde, en niet wanneer of in welke volgorde', () => {
  const { db, bureau } = stembureau();
  const stemmers = reeks(AANTAL, i => 'user-' + (i + 1));
  stemmers.forEach((k, i) => assert.equal(bureau.stem(k, i % 3 ? 'voor' : 'tegen').ok, true));
  const register = db.data.rijkStemmen;
  assert.equal(bureau.verkiezing('user-1').verkiezing.totaal, AANTAL);
  assert.deepEqual(register.map(r => r.key).sort(), [...stemmers].sort(), 'iedereen staat er een keer in');
  for (const r of register) assert.match(r.at, DAG);
  assert.deepEqual([...new Set(register.flatMap(r => Object.keys(r)))].sort(), ['at', 'key', 'verkiezingId'], 'en verder niets');
  los(register.map(r => r.key), stemmers, 'het register volgt de volgorde van stemmen');
  // twee keer stemmen hangt aan het register zelf
  for (const k of stemmers) assert.equal(bureau.stem(k, 'voor').status, 409);
  assert.equal(bureau.verkiezing('user-1').verkiezing.totaal, AANTAL);
});

test('referendum: het register van voor de reparatie gaat bij de start om, een keer', () => {
  const oud = reeks(AANTAL, i => ({ verkiezingId: 'v1', key: 'user-' + (i + 1), at: new Date(Date.UTC(2026, 9, 3, 9, 0, 0, i * 137)).toISOString() }));
  const data = { rijkStemmen: oud.map(r => ({ ...r })) };
  assert.deepEqual(gaOm(data), ['rijkStemmen']);
  assert.deepEqual(data.rijkStemmen.map(r => r.key).sort(), oud.map(r => r.key).sort(), 'geen stemmer kwijt');
  for (const r of data.rijkStemmen) assert.equal(r.at, '2026-10-03T00:00:00.000Z');
  los(data.rijkStemmen.map(r => r.key), oud.map(r => r.key), 'het oude register staat nog op volgorde');
  assert.deepEqual(gaOm(data), [], 'een tweede start vindt niets meer en opent geen transactie');
});

/* ---- het beraad ---- */
const KEUZES = ['voor', 'tegen', 'onthouding'];
function kring(n, opties = {}) {
  const db = { data: {} }, gewekt = [];
  const codenaamVan = k => 'Codenaam ' + k;
  const genootschap = require('../server/kern/genootschap')({ db, save() {}, codenaamVan, keyVanCodenaam: null, notify() {} });
  const maak = (hulp) => require('../server/kern/beraad')({ db, save() {}, codenaamVan, genootschap, merk,
    notify: (key) => gewekt.push(key), ...hulp });
  const beraad = maak(opties);
  const leden = reeks(n, i => 'user-' + (i + 1));
  const sess = (key) => ({ key });
  const groep = genootschap.richtOp(sess(leden[0]), { naam: 'De stemkring', soort: 'openbaar' }).groep.id;
  for (const k of leden.slice(1)) genootschap.tredBinnen(sess(k), groep);
  const id = beraad.open(sess(leden[0]), { drager: { soort: 'genootschap', id: groep }, vraag: 'Gaan we naar Gent?', gevoelig: true }).beraad.id;
  beraad.voorstel(sess(leden[0]), id, { tekst: 'Op 12 mei.' });
  beraad.naarStemmen(sess(leden[0]), id);
  const ronde = () => db.data.beraad.lijst[0].rondes.slice(-1)[0];
  const stem = (key, keuze, b = beraad) => b.stem(sess(key), id, keuze);
  return { db, genootschap, groep, beraad, maak, leden, sess, id, ronde, stem, gewekt };
}

test('beraad: de opslag weet wat er gestemd is en wie er stemde, en niet wie wat stemde', () => {
  const w = kring(AANTAL);
  // gestemd in een andere volgorde dan de ledenlijst, zoals dat gaat
  const volgorde = schud(w.leden), keuze = new Map(volgorde.map((k, i) => [k, KEUZES[i % 3]]));
  for (const k of volgorde) assert.equal(w.stem(k, keuze.get(k)).ok, true);
  const r = w.ronde();
  assert.deepEqual(Object.values(r.stemmen).sort(), [...keuze.values()].sort(), 'elke stem telt');
  assert.deepEqual(Object.keys(r.stemmers).sort(), [...w.leden].sort());

  // geen enkele ledensleutel bij een keuze, waar dan ook in het beraad
  const treffers = [];
  (function loop(x, pad) {
    if (!x || typeof x !== 'object') return;
    for (const [k, v] of Object.entries(x)) {
      if (w.leden.includes(k) && KEUZES.includes(v)) treffers.push(pad + '.' + k);
      loop(v, pad + '.' + k);
    }
  })(w.db.data.beraad, 'beraad');
  assert.deepEqual(treffers, []);

  // de plek zegt niets: niet tegen de volgorde van stemmen, en niet tegen de stemmers
  const opPlek = Object.keys(r.stemmen).map(t => volgorde.find(k => merk('beraad-stem-v1', JSON.stringify([String(w.id), 1, 1, k])) === t));
  assert.ok(opPlek.every(Boolean), 'opzet: met de sleutel is de bus wel na te rekenen');
  los(opPlek, volgorde, 'de stemmen liggen op volgorde van stemmen');
  los(opPlek, Object.keys(r.stemmers), 'de stemmen liggen op volgorde van de stemmers');
  assert.deepEqual(Object.keys(r.stemmers), [...w.leden].sort(), 'en de stemmers liggen op sleutel');

  // zonder de sleutel valt er niets na te rekenen, ook niet met alles wat ernaast staat
  const tekst = (k) => [k, String(w.id) + k, JSON.stringify([String(w.id), 1, 1, k])];
  const gok = (f) => w.leden.flatMap(k => tekst(k).map(f)).filter(t => Object.keys(r.stemmen).some(s => t.startsWith(s))).length;
  assert.equal(gok(t => crypto.createHash('sha256').update(t).digest('hex')), 0);
  assert.equal(gok(t => crypto.createHmac('sha256', String(w.id)).update(t).digest('hex')), 0);
});

test('beraad: de tijdlijn kent de dag van een stem, en een lid ziet niet hoeveel er al gestemd is', () => {
  const w = kring(6);
  const zicht = () => w.beraad.lees(w.sess('user-1'), w.id).beraad.tijdlijn;
  const voor = zicht();
  for (const k of w.leden) w.stem(k, 'voor');
  w.stem('user-2', 'tegen');
  assert.deepEqual(zicht(), voor, 'de stand van de tijdlijn telt de stemmen niet mee');
  const regels = w.db.data.beraad.lijst[0].tijdlijn.filter(x => /stem-gewijzigd|gestemd/.test(x.wat));
  assert.equal(regels.length, 7, 'de tijdlijn zegt DAT er gestemd is');
  for (const x of regels) assert.match(x.at, DAG);
  w.beraad.sluit(w.sess('user-1'), w.id, {});
  const na = zicht();
  assert.equal(na.regels, voor.regels + 1, 'na het sluiten staat alleen de eindstand erbij');
  w.beraad.gezien(w.sess('user-3'), w.id);
  assert.deepEqual(zicht(), na, 'wie de uitkomst las, is niet te tellen');
});

test('beraad: uit de top van de tijdlijn valt het aantal stemmen niet na te rekenen', () => {
  const w = kring(6);
  for (const k of w.leden.slice(0, 5)) w.stem(k, 'voor');
  w.beraad.sluit(w.sess('user-1'), w.id, {});
  w.beraad.heropen(w.sess('user-1'), w.id, { reden: 'Er is een nieuwe datum bijgekomen.' });
  const regels = [...w.db.data.beraad.lijst[0].tijdlijn].reverse();
  const top = w.beraad.lees(w.sess('user-2'), w.id).beraad.tijdlijn.top;
  // een lid dat elke regel raadt, ook de tijden en wie er sloot, maar het zout niet kent
  const bouw = (kies) => regels.map(kies).reduce((vorige, { hash, vorige: _, nr, ...inhoud }) =>
    keten.schakel(inhoud, vorige && vorige.hash, vorige ? vorige.nr + 1 : 1), null).hash;
  assert.equal(bouw(x => x), top, 'opzet: met het zout komt dezelfde top eruit');
  assert.notEqual(bouw(({ zout, ...x }) => x), top);
  const stil = regels.filter(x => ['gestemd', 'terugkoppeling'].includes(x.wat));
  assert.deepEqual([stil.length, new Set(stil.map(x => x.zout)).size], [10, 10], 'elke stille regel zijn eigen zout');
  for (const x of stil) assert.match(x.zout, /^[0-9a-f]{32}$/);
});

test('beraad: wijzigen kan, twee keer stemmen niet, en wie stemde hoort de uitkomst ook als hij vertrok', () => {
  const w = kring(6);
  for (const k of w.leden) w.stem(k, 'voor');
  assert.equal(w.stem('user-2', 'voor').herhaling, true);
  assert.equal(w.stem('user-2', 'tegen').ok, true);
  assert.equal(w.stem('user-2', 'tegen').beraad.rondes[0].mijnStem, 'tegen');
  assert.equal(w.beraad.lees(w.sess('user-3'), w.id).beraad.rondes[0].mijnStem, 'voor');
  w.genootschap.vertrek(w.sess('user-4'), w.groep);
  assert.ok(w.beraad.sluit(w.sess('user-1'), w.id, {}).ok);
  const u = w.ronde().uitslag;
  assert.deepEqual([u.voor, u.tegen, u.uitgebracht], [5, 1, 6]);
  assert.deepEqual([...w.gewekt].sort(), w.leden, 'elk precies een keer');
});

test('beraad: een merkteken geldt voor een versie van een voorstel; wie weer stemt is niet te volgen', () => {
  const w = kring(6);
  const bus = () => { for (const k of w.leden) w.stem(k, 'voor'); return Object.keys(w.ronde().stemmen); };
  const eerste = bus();
  w.beraad.voorstel(w.sess('user-1'), w.id, { tekst: 'Op 13 mei.' });
  assert.deepEqual([w.ronde().stemmen, w.ronde().stemmers], [{}, {}], 'een nieuw voorstel zet de stemmen terug');
  w.beraad.naarStemmen(w.sess('user-1'), w.id);
  const tweede = bus();
  assert.equal(tweede.length, 6);
  assert.deepEqual(tweede.filter(t => eerste.includes(t)), []);
});

test('beraad: zonder sleutel gaat er geen stem in, en na een sleutelwissel stemt niemand opnieuw', () => {
  const w = kring(4);
  const dicht = w.maak({ merk: () => null });
  const voor = JSON.stringify(w.db.data.beraad);
  assert.equal(w.stem('user-1', 'voor', dicht).status, 503);
  assert.equal(w.stem('user-1', 'voor', w.maak({ merk: undefined })).status, 503, 'een vergeten koppeling is geen kale stem');
  assert.equal(JSON.stringify(w.db.data.beraad), voor, 'er is niets bewaard');

  w.stem('user-1', 'voor');
  const wissel = w.maak({ merk: merkMet('de volgende sleutel') });
  assert.equal(w.stem('user-1', 'tegen', wissel).status, 409, 'zijn eerste stem telt al mee');
  assert.equal(w.stem('user-2', 'tegen', wissel).ok, true, 'wie nog niet stemde, stemt gewoon');
  assert.ok(wissel.sluit(w.sess('user-1'), w.id, {}).ok);
  assert.deepEqual([w.ronde().uitslag.voor, w.ronde().uitslag.tegen], [1, 1]);
});

test('beraad: een ronde van voor de reparatie gaat bij de start om, en blijft te wijzigen', () => {
  const w = kring(AANTAL);
  const r = w.ronde();
  r.stemmen = Object.fromEntries(w.leden.map((k, i) => [k, KEUZES[i % 3]]));
  delete r.stemmers;
  assert.deepEqual(gaOm(w.db.data), ['beraad']);
  assert.ok(!Object.keys(r.stemmen).some(k => w.leden.includes(k)), 'geen ledensleutel meer bij een stem');
  w.leden.forEach((k, i) => assert.equal(w.beraad.lees(w.sess(k), w.id).beraad.rondes[0].mijnStem, KEUZES[i % 3], k));
  assert.equal(w.stem('user-1', 'tegen').ok, true);
  assert.equal(Object.keys(r.stemmen).length, AANTAL, 'nog steeds een stem per lid');
  assert.deepEqual(gaOm(w.db.data), [], 'een tweede start vindt niets meer');

  // zonder sleutel gaat er niets om en start de server niet door
  r.stemmen = { 'user-1': 'voor' }; delete r.stemmers;
  assert.throws(() => gaOm(w.db.data, { merk: () => null }), /zonder sleutel/);
  assert.deepEqual(r.stemmen, { 'user-1': 'voor' }, 'en er raakt geen stem kwijt');
  // komt een oude ronde er toch nog tussendoor, dan telt hij geen lid dubbel
  assert.equal(w.stem('user-1', 'voor').herhaling, true);
  assert.deepEqual(Object.values(w.ronde().stemmen), ['voor']);
});

/* De vorige versie na een rollback, zoals ze in deze opslag schrijft (kern/beraad/
   ronde.js van voor 22 december 2026): de keuze op de ledensleutel, en een nieuw
   voorstel dat alleen `stemmen` leegt. */
const oudeStem = (w, key, keuze) => { w.ronde().stemmen[key] = keuze; };
const uitslagNa = (w) => {
  assert.ok(w.beraad.sluit(w.sess('user-1'), w.id, {}).ok);
  const { voor, tegen, onthouding, uitgebracht, quorumGehaald } = w.ronde().uitslag;
  return [voor, tegen, onthouding, uitgebracht, quorumGehaald];
};
const zonderLedensleutel = (w) => assert.ok(!Object.keys(w.ronde().stemmen).some(k => w.leden.includes(k)), 'een ledensleutel bij een stem');

const leeggemaakt = (w) => assert.deepEqual([w.ronde().stemmen, w.ronde().stemmers], [{}, {}], 'na het sluiten staat er nog iets in de bus');

test('beraad: na het sluiten is ook met de sleutel niets meer na te rekenen, en de uitslag staat', () => {
  for (const lijf of [{}, { intrekken: true, toelichting: 'De reis gaat niet door.' }]) {
    const w = kring(6);
    w.leden.forEach((k, i) => assert.equal(w.stem(k, i < 4 ? 'voor' : 'tegen').ok, true));
    const merktekens = Object.keys(w.ronde().stemmen);
    assert.ok(merktekens.includes(merk('beraad-stem-v1', JSON.stringify([String(w.id), 1, 1, 'user-1']))), 'opzet: ervoor kan het wel');
    assert.ok(w.beraad.sluit(w.sess('user-1'), w.id, lijf).ok);
    leeggemaakt(w);
    const opslag = JSON.stringify(w.db.data);
    assert.deepEqual(merktekens.filter(t => opslag.includes(t)), [], 'een merkteken staat nog ergens in de opslag');
    for (const k of w.leden) assert.equal(w.beraad.lees(w.sess(k), w.id).beraad.rondes[0].mijnStem, null);
    assert.deepEqual([...w.gewekt].sort(), w.leden, 'elke stemmer hoort de uitkomst nog');
    const u = w.ronde().uitslag;
    if (lijf.intrekken) assert.equal(u, null);
    else assert.deepEqual([u.voor, u.tegen, u.uitgebracht], [4, 2, 6]);
    assert.deepEqual(gaOm(w.db.data), [], 'een lege bus is geen oude ronde');
  }
});

test('beraad: een ronde die al gesloten was raakt haar merktekens bij de start kwijt, ook zonder sleutel', () => {
  const oudeRonde = [
    (r, w) => { r.stemmen = Object.fromEntries(w.leden.map(k => [merk('x', k), 'voor'])); r.stemmers = Object.fromEntries(w.leden.map(k => [k, true])); },
    (r, w) => { r.stemmen = Object.fromEntries(w.leden.map(k => [k, 'voor'])); delete r.stemmers; },
    (r) => { r.stemmen = {}; r.stemmers = { 'user-1': true }; }
  ];
  for (const zet of oudeRonde) {
    const w = kring(6);
    for (const k of w.leden) w.stem(k, 'voor');
    w.beraad.sluit(w.sess('user-1'), w.id, {});
    const uitslag = structuredClone(w.ronde().uitslag);
    zet(w.ronde(), w);
    let geveegd = 0;
    assert.deepEqual(gaOm(w.db.data, { merk: () => null, veeg: () => { geveegd++; return true; } }), ['beraad']);
    leeggemaakt(w);
    assert.equal(geveegd, 1, 'ook uit de vrije ruimte van het bestand');
    assert.deepEqual(w.ronde().uitslag, uitslag);
    assert.deepEqual(gaOm(w.db.data), []);
  }
});

test('beraad: na een rollback telt een lid een keer, met zijn laatste stem', () => {
  for (const viaStart of [true, false]) {
    const w = kring(4);
    w.stem('user-2', 'tegen'); w.stem('user-3', 'voor');
    oudeStem(w, 'user-2', 'voor'); oudeStem(w, 'user-4', 'onthouding');
    if (viaStart) {
      assert.deepEqual(gaOm(w.db.data), ['beraad']);
      zonderLedensleutel(w);
      assert.deepEqual(['user-2', 'user-3', 'user-4'].map(k => w.beraad.lees(w.sess(k), w.id).beraad.rondes[0].mijnStem), ['voor', 'voor', 'onthouding']);
      assert.deepEqual(gaOm(w.db.data), [], 'een tweede start vindt niets meer');
    }
    // zonder start ertussen: een oude server schreef mee tot vlak voor het sluiten
    assert.deepEqual(uitslagNa(w), [2, 0, 1, 3, true]);
    leeggemaakt(w);
    assert.deepEqual([...w.gewekt].sort(), ['user-2', 'user-3', 'user-4']);
  }
  // een enkele stemmer haalt het quorum van twee niet door bij beide versies te stemmen
  const w = kring(4);
  w.stem('user-2', 'tegen'); oudeStem(w, 'user-2', 'tegen');
  assert.deepEqual(uitslagNa(w), [0, 1, 0, 1, false]);
  // en intrekken laat ook geen ledensleutel bij een keuze achter
  const x = kring(4);
  oudeStem(x, 'user-2', 'tegen');
  assert.ok(x.beraad.sluit(x.sess('user-1'), x.id, { intrekken: true, toelichting: 'De reis gaat niet door.' }).ok);
  leeggemaakt(x);
});

test('beraad: zette de vorige versie de stemmen terug, dan mag iedereen weer', () => {
  const w = kring(4);
  w.stem('user-2', 'tegen'); w.stem('user-3', 'tegen');
  // de vorige versie kent `stemmers` niet en laat die lijst dus staan
  const stemmers = { ...w.ronde().stemmers };
  w.beraad.voorstel(w.sess('user-1'), w.id, { tekst: 'Op 13 mei.' });
  w.beraad.naarStemmen(w.sess('user-1'), w.id);
  w.ronde().stemmers = stemmers;
  oudeStem(w, 'user-4', 'voor');
  assert.deepEqual(gaOm(w.db.data), ['beraad']);
  assert.deepEqual(Object.keys(w.ronde().stemmers), ['user-4']);
  assert.equal(w.stem('user-2', 'voor').ok, true, 'zijn stem over het vorige voorstel telt niet meer');
  assert.deepEqual(uitslagNa(w), [2, 0, 0, 2, true]);
});

test('beraad: rollback en een nieuwe sleutel samen geven geen tweede stem', () => {
  const w = kring(4);
  w.stem('user-2', 'tegen');
  oudeStem(w, 'user-2', 'voor');
  gaOm(w.db.data, { merk: merkMet('de volgende sleutel') });
  assert.deepEqual([Object.values(w.ronde().stemmen), w.ronde().stemmers], [['tegen'], { 'user-2': true }]);
});

/* ---- de anonieme melding ---- */
test('melding: anoniem is zonder sleutel, zonder uur en niet tussen de regels van wie net bezig was', () => {
  const db = { data: {} };
  const ctx = require('../server/kern/rtfos/basis')({ db, save() {}, crypto, boardroomWie: r => r.key, magBoardroom: () => false });
  const integriteit = require('../server/kern/rtfos/integriteit')(Object.assign(ctx, { save() {} }));
  const S = ctx.S();
  S.steden.push({ id: 'haarlem', naam: 'Haarlem', status: 'actief' });
  S.zetels.push({ key: 'user-7', stad: 'haarlem', rol: 'projectleider' });
  const meld = (anoniem) => integriteit.meld({ key: 'user-7' }, { stad: 'haarlem', soort: 'klacht', zwaarte: 'laag',
    tekst: 'er klopt iets niet met de inkoop', anoniem });
  S.audit.push({ id: 'gisteren', wie: 'user-7', wat: 'project.maak', at: '2026-01-01T11:00:00.000Z' });
  S.incidenten.push({ id: 'gisteren', anoniem: false, melder: 'user-7', at: '2026-01-01T11:00:00.000Z' });

  // user-7 werkt, meldt anoniem, en werkt door; er staat vandaag ook een melding op naam
  ctx.audit('user-7', 'project.stand', 'p1');
  assert.equal(meld(false).melding.melder, 'user-7');
  const r = meld(true);
  assert.equal(r.melding.melder, 'anoniem');
  assert.match(r.melding.at, DAG, 'ook het antwoord noemt geen uur');
  ctx.audit('user-7', 'project.stand', 'p2');

  assert.deepEqual(S.audit.map(x => x.wie + ' ' + x.wat), ['user-7 project.stand', 'user-7 melding.nieuw', 'user-7 project.stand',
    'anoniem melding.nieuw', 'user-7 project.maak'], 'aan het begin van zijn dag, niet tussen het werk van user-7');
  assert.deepEqual(S.incidenten.map(x => [x.id === 'gisteren', x.anoniem]), [[true, false], [false, true], [false, false]]);
  for (const x of [S.audit[3], S.incidenten[1]]) assert.match(x.at, DAG);
  for (const x of [S.audit[1], S.incidenten[2]]) assert.doesNotMatch(x.at, DAG, 'een melding op naam houdt haar tijd');
  assert.ok(!JSON.stringify([S.audit[3], S.incidenten[1]]).includes('user-7'));
});

test('melding: een anonieme regel van voor de reparatie verliest haar uur en haar plek', () => {
  const op = (u) => '2026-11-04T' + u + '.250Z';
  const data = { rtfos: {
    audit: [{ id: 'd', wie: 'user-7', at: op('10:05:00') }, { id: 'c', wie: 'anoniem', at: op('10:03:00') },
      { id: 'b', wie: 'user-7', at: op('10:01:00') }, { id: 'a', wie: 'user-2', at: '2026-11-03T18:00:00.000Z' }],
    incidenten: [{ id: '1', anoniem: false, at: op('09:00:00') }, { id: '2', anoniem: true, melder: null, at: op('10:03:00') }] } };
  assert.deepEqual(gaOm(data), ['rtfos']);
  assert.deepEqual(data.rtfos.audit.map(x => x.id), ['d', 'b', 'c', 'a']);
  assert.deepEqual(data.rtfos.incidenten.map(x => x.id), ['2', '1']);
  assert.equal(data.rtfos.audit[2].at, '2026-11-04T00:00:00.000Z');
  assert.equal(data.rtfos.incidenten[0].at, '2026-11-04T00:00:00.000Z');
  assert.equal(data.rtfos.audit[0].at, op('10:05:00'), 'een regel op naam blijft zoals hij was');
  assert.deepEqual(gaOm(data), [], 'een tweede start vindt niets meer');
});

/* ---- het oordeel over het spel ---- */
test('Magnaat: aan een oordeel is niet te zien van welk leven het is', () => {
  const db = { data: {} };
  const L = require('../server/kern/magnaat-leven').maakLeven({ db, nu: () => 1e12 });
  const { OORDEELSOORTEN } = require('../server/kern/magnaat-leven/oordeel');
  const spelers = reeks(AANTAL, i => 'speler-' + i);
  spelers.forEach((k, i) => {
    L.staat(k);
    // elk leven op een eigen dag: precies wat het herkenbaar maakte
    Object.assign(db.data.magnaatLeven[k], { dag: 100 + i, zelfstandigMag: 100 + i });
    const r = L.actie(k, { actie: 'oordeel', moment: 'zelfstandig', oordeel: Object.keys(OORDEELSOORTEN)[i % 3], toelichting: 'regel ' + i });
    assert.ok(!r.error, r.error);
  });
  const lijst = db.data.magnaatOordelen;
  assert.equal(lijst.length, AANTAL);
  // het leven weet DAT er een antwoord is, en niet op welke dag
  for (const k of spelers) assert.deepEqual(db.data.magnaatLeven[k].oordelen, { zelfstandig: true });
  for (const x of lijst) assert.equal(x.dag % 10, 0, 'dag ' + x.dag + ' wijst een leven aan');
  los(lijst.map(x => x.tekst), spelers.map((k, i) => 'regel ' + i), 'de oordelen staan op volgorde van binnenkomst');
});

test('Magnaat: vol is vol, en dan valt de oudste datum eraf, waar hij ook staat', () => {
  const O = require('../server/kern/magnaat-leven/oordeel');
  const rij = (op, tekst) => ({ moment: 'voorbij', moeilijkheid: 'normaal', dag: 90, oordeel: 'goed', tekst, op });
  const lijst = reeks(O.MAX, i => rij('2026-10-02', 'r' + i));
  lijst[777] = rij('2026-10-01', 'de oudste');
  O.oordeelGeef({ dag: 97, voorbij: { dag: 97 }, meldingen: [] }, { moment: 'voorbij', oordeel: 'goed', toelichting: 'de nieuwste' }, lijst, Date.UTC(2026, 9, 3));
  assert.equal(lijst.length, O.MAX);
  assert.ok(!lijst.some(x => x.tekst === 'de oudste'));
  assert.equal(O.oordeelOverzicht(lijst).regels[0].tekst, 'de nieuwste', 'het kantoor leest op datum');
});

test('Magnaat: oordelen en levens van voor de reparatie gaan bij de start om', () => {
  const oud = reeks(AANTAL, i => ({ moment: 'voorbij', moeilijkheid: 'zwaar', dag: 200 + i, oordeel: 'goed', tekst: 'regel ' + i, op: '2026-10-01' }));
  const data = { magnaatOordelen: oud.map(x => ({ ...x })),
    magnaatLeven: { a: { dag: 7, oordelen: { onderneming: 5, voorbij: 207 } }, b: { dag: 3 } } };
  assert.deepEqual(gaOm(data), ['magnaatOordelen', 'magnaatLeven']);
  assert.deepEqual(data.magnaatLeven, { a: { dag: 7, oordelen: { onderneming: true, voorbij: true } }, b: { dag: 3 } });
  assert.deepEqual(data.magnaatOordelen.map(x => x.tekst).sort(), oud.map(x => x.tekst).sort());
  assert.ok(data.magnaatOordelen.every(x => x.dag % 10 === 0));
  los(data.magnaatOordelen.map(x => x.tekst), oud.map(x => x.tekst), 'de oude oordelen staan nog op volgorde');
  assert.deepEqual(gaOm(data), [], 'een tweede start vindt niets meer');
});

/* ---- het anonieme formulier van RTG Office ---- */
function formulier(wijze) {
  const db = { data: {} };
  const state = { db, crypto, save() {}, codenaamVan: k => 'cn-' + k, sseToCustomer() {}, notify() {}, keyVanCodenaam: () => null,
    schoon: (t, n) => String(t == null ? '' : t).trim().slice(0, n) };
  const basis = require('../server/kern/office/basis').maakBasis(state);
  const o = Object.assign(require('../server/kern/office/docs')(state, basis), require('../server/kern/office/formulier')(state, basis));
  const id = o.officeMaak('eigenaar', { soort: 'formulier' }).id;
  const vragen = [{ tekst: 'Wat vindt u?', soort: 'open', opties: [] }, { tekst: 'En verder?', soort: 'open', opties: [] },
    { tekst: 'Cijfer', soort: 'schaal', opties: [] }];
  const zet = (w) => assert.equal(o.officeBewaar('eigenaar', id, { inhoud: { vragen, wijze: w } }).ok, true);
  zet(wijze);
  db.data.officeDocs[id].kring = 'team'; db.data.officeDocs[id].kringDeel = 'lezen';
  const stuur = (k, lijf) => o.officeVul(k, id, lijf, 'team');
  const vul = (k, antwoorden) => assert.equal(stuur(k, { antwoorden }).ok, true);
  return { db, id, zet, stuur, vul, uitslag: () => o.officeUitslag('eigenaar', id) };
}

test('formulier: wat anoniem binnenkwam blijft anoniem, ook als de eigenaar de stand omzet', () => {
  const f = formulier('anoniem');
  f.vul('bea', ['de leiding luistert niet', 'niets', 2]);
  f.zet('codenaam');
  f.vul('cor', ['prima zo', 'ga door', 5]);
  const u = f.uitslag();
  assert.ok(!JSON.stringify(u).includes('cn-bea'), 'de eigenaar ziet alsnog wie wat antwoordde');
  assert.deepEqual(u.vragen[0].teksten.find(t => t.tekst === 'prima zo'), { van: 'cn-cor', tekst: 'prima zo' });
  assert.deepEqual(u.vragen[0].teksten.find(t => t.tekst !== 'prima zo'), { tekst: 'de leiding luistert niet' });
  assert.deepEqual([u.wijze, u.aantal, u.anoniem, u.wie.map(w => w.van)], ['codenaam', 2, 1, ['cn-cor']]);
  assert.equal(u.vragen[2].gemiddelde, 3.5, 'en het telt gewoon mee');
  // wie daarna op codenaam opnieuw invult, kiest daar zelf voor
  f.vul('bea', ['de leiding luistert niet', 'niets', 2]);
  assert.equal(f.uitslag().anoniem, 0);
});

test('formulier: wie "anoniem" las, staat niet alsnog met naam in de uitslag', () => {
  const f = formulier('anoniem'), antwoorden = ['ik durf het niet te zeggen', '', 1];
  f.zet('codenaam');                                   // de eigenaar zet het om terwijl bea typt
  const r = f.stuur('bea', { antwoorden, wijze: 'anoniem' });
  assert.deepEqual([r.status, r.wijze], [409, 'codenaam']);
  assert.match(r.error, /niets verstuurd.*op codenaam/);
  assert.equal(f.uitslag().aantal, 0, 'er is niets bewaard');
  // nu weet zij het, en stuurt zij het zelf in
  assert.equal(f.stuur('bea', { antwoorden, wijze: r.wijze }).ok, true);
  assert.deepEqual(f.uitslag().wie.map(w => w.van), ['cn-bea']);
  f.zet('anoniem');
  assert.equal(f.stuur('cor', { antwoorden, wijze: 'codenaam' }).wijze, 'anoniem');
  assert.equal(f.stuur('cor', { antwoorden }).ok, true, 'een scherm van voor dit veld werkt door');
});

test('formulier: twee antwoorden van een mens zijn in de anonieme uitslag niet te koppelen', () => {
  const f = formulier('anoniem');
  const mensen = reeks(AANTAL, i => 'mens-' + String(i).padStart(2, '0'));
  // hetzelfde mens, twee vragen: een tekst die niets over de ander zegt
  const eerste = schud(mensen.map((k, i) => 'a' + i)), tweede = schud(mensen.map((k, i) => 'b' + i));
  mensen.forEach((k, i) => f.vul(k, [eerste[i], tweede[i], 3]));
  const [een, twee] = f.uitslag().vragen.slice(0, 2).map(v => v.teksten.map(t => t.tekst));
  const paar = new Map(eerste.map((t, i) => [t, tweede[i]]));
  los(een.map(t => paar.get(t)), twee, 'de antwoorden van een mens staan bij elke vraag op dezelfde plek');
  los(een, eerste, 'de antwoorden staan op volgorde van binnenkomst');
});

test('formulier: een inzending van voor de reparatie blijft anoniem als haar formulier ooit anoniem was', () => {
  const f = formulier('anoniem');
  f.vul('bea', ['de leiding luistert niet', 'niets', 2]);
  f.zet('codenaam');
  const ander = formulier('codenaam');
  ander.vul('cor', ['prima zo', 'ga door', 5]);
  // de oude vorm: de inzending zegt niet in welke stand ze binnenkwam
  const data = { officeDocs: { ...f.db.data.officeDocs, ...ander.db.data.officeDocs },
    officeAntwoorden: { ...f.db.data.officeAntwoorden, ...ander.db.data.officeAntwoorden } };
  const z = data.officeAntwoorden[f.id].bea, op = data.officeAntwoorden[ander.id].cor;
  delete z.anoniem; delete op.anoniem;
  assert.ok(JSON.stringify(f.uitslag()).includes('cn-bea'), 'opzet: zo stond hij er, met naam');
  assert.deepEqual(gaOm(data), ['officeAntwoorden']);
  assert.ok(!JSON.stringify(f.uitslag()).includes('cn-bea'));
  assert.deepEqual([z.anoniem, op.anoniem], [true, undefined], 'een formulier dat altijd op codenaam stond, blijft zoals het was');
  assert.deepEqual(gaOm(data), [], 'een tweede start vindt niets meer');
});

/* Uit de rij is nog niet uit het bestand: SQLite laat vrijgekomen pagina's staan.
   In een eigen proces, want de opslag kiest zijn map bij het laden.
   MUTATIE: secure_delete uit server/db/sqlite.js -> ZAKT (RAAK). */
test('beraad: na het sluiten staat er in het bestand van de opslag geen merkteken meer', t => {
  const fs = require('node:fs'), path = require('node:path');
  const map = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'rtg-stembestand-'));
  t.after(() => fs.rmSync(map, { recursive: true, force: true }));
  const uit = require('node:child_process').spawnSync(process.execPath, ['-e', `
    const { db, load, save, checkpointSqlite } = require('./server/db');
    load();
    db.data.beraad = { rondes: [{ stemmen: {} }] };
    const merk = n => 'MERK' + String(n).padStart(60, '0');
    for (let n = 0; n < 200; n++) { db.data.beraad.rondes[0].stemmen[merk(n)] = 'voor'; if (n % 20 === 19) { save(); checkpointSqlite(); } }
    const lees = () => require('fs').readFileSync(process.env.RTG_DATA_DIR + '/store.db', 'latin1').split('MERK0').length - 1;
    const tijdens = lees();
    db.data.beraad.rondes[0].stemmen = {}; save(); checkpointSqlite();
    console.log('UITSLAG ' + tijdens + ' ' + lees()); process.exit(0);`],
  { cwd: path.join(__dirname, '..'), encoding: 'utf8', env: { ...process.env, RTG_DATA_DIR: map, RTG_STORE: 'sqlite', RTG_ENC_KEY: '', DATABASE_URL: '', REDIS_URL: '' } });
  const m = /UITSLAG (\d+) (\d+)/.exec(uit.stdout);
  assert.ok(m, uit.stdout + uit.stderr);
  assert.ok(Number(m[1]) >= 200, 'tijdens de stemming staan ze er wel: anders meet deze toets niets');
  assert.equal(Number(m[2]), 0);
});
