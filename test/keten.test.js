/* DE KETEN (server/lib/keten.js) en het inzagejournaal dat eraan hangt.

   WAT HIER BEWEZEN WORDT. Een auditlog beantwoordt de vraag "wat is er gebeurd",
   en dat antwoord is precies zoveel waard als de zekerheid dat niemand het
   achteraf heeft bijgesteld. Die zekerheid had dit huis niet: wie bij de
   database kon, kon een regel wijzigen of weghalen zonder dat er daarna nog iets
   afweek.

   De vier manieren waarop iemand geschiedenis zou willen herschrijven, staan
   hieronder allemaal als toets: een regel WIJZIGEN, een regel WEGHALEN, een
   regel ERTUSSEN schuiven, en de volgorde OMDRAAIEN. Alle vier horen op een
   aanwijsbaar punt te breken.

   EN DE EERLIJKE GRENS, want die hoort er even hard bij: dit houdt STILLE
   wijziging tegen. Wie bij de database kan, kan de hele keten opnieuw uitrekenen
   en er weer een kloppend geheel van maken. Daarvoor moet de top periodiek naar
   buiten. Dat de keten dat niet zelf oplost, staat in de kop van de module en
   wordt hier niet weggepoetst.

   Draai los: node --test test/keten.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const { schakel, hangAan, verifieer, top, hashVan, kanoniek } = require('../server/lib/keten');
const { verankerPunt, verifieerTegenAnker } = require('../server/lib/keten-anker');

/* Een journaal opbouwen zoals het inzagejournaal dat doet: nieuwste vooraan. */
function journaal(n) {
  const l = [];
  for (let i = 0; i < n; i++) l.unshift(hangAan(l, { at: '2026-08-11T10:0' + i + ':00Z', wat: 'inzage ' + i }));
  return l;
}

test('een ongemoeide keten is heel', () => {
  const uit = verifieer(journaal(5));
  assert.equal(uit.ok, true);
  assert.deepEqual(uit.gebroken, []);
  assert.equal(uit.afgekapt, false);
  assert.equal(uit.geteld, 5);
});

test('elke regel draagt de hash van de vorige, en de oudste draagt niets', () => {
  const l = journaal(3);
  assert.equal(l[0].vorige, l[1].hash);
  assert.equal(l[1].vorige, l[2].hash);
  assert.equal(l[2].vorige, null);
});

/* ---------- de vier manieren om geschiedenis te herschrijven ---------- */

test('een regel WIJZIGEN breekt de keten op die regel', () => {
  const l = journaal(5);
  l[3].waarom = 'iets heel anders';
  const uit = verifieer(l);
  assert.equal(uit.ok, false);
  assert.equal(uit.gebroken.length, 1);
  assert.equal(uit.gebroken[0].index, 3);
  assert.match(uit.gebroken[0].waarom, /inhoud/);
});

test('een regel WEGHALEN valt op bij zijn opvolger', () => {
  const l = journaal(5);
  l.splice(2, 1);                       // de derde verdwijnt
  const uit = verifieer(l);
  assert.equal(uit.ok, false);
  assert.equal(uit.gebroken[0].index, 1, 'de regel erboven verwijst nu naar iets wat weg is');
  assert.match(uit.gebroken[0].waarom, /tussenuit|veranderd/);
});

test('een regel ERTUSSEN schuiven valt op', () => {
  const l = journaal(5);
  l.splice(2, 0, schakel({ at: '2026-08-11T10:99:00Z', wat: 'nooit gebeurd' }, 'verzonnenhash'));
  const uit = verifieer(l);
  assert.equal(uit.ok, false);
  assert.ok(uit.gebroken.length >= 1);
});

test('de VOLGORDE omdraaien valt op', () => {
  const uit = verifieer(journaal(5).reverse());
  assert.equal(uit.ok, false);
});

/* ---------- de afkap is een grens en geen breuk ---------- */

test('een begrensd journaal dat zijn oudste kwijtraakt, is afgekapt en niet gebroken', () => {
  /* Zou dit als breuk tellen, dan stond de controle na 5000 regels voor altijd
     rood en zette iemand hem uit. Dan is er niets meer over. */
  const l = journaal(5).slice(0, 3);    // de twee oudste vallen eraf
  const uit = verifieer(l);
  assert.equal(uit.ok, true, 'afkappen is geen vervalsing');
  assert.equal(uit.afgekapt, true, 'maar het hoort wel apart gemeld te worden');
});

test('regels van vóór de keten worden geteld en niet veroordeeld', () => {
  const l = [...journaal(2), { at: '2020-01-01T00:00:00Z', wat: 'oud, zonder hash' }];
  const uit = verifieer(l);
  assert.equal(uit.ok, true);
  assert.equal(uit.zonderKeten, 1);
});

test('een leeg journaal is heel en heeft geen top', () => {
  assert.equal(verifieer([]).ok, true);
  assert.equal(top([]), null);
  assert.equal(top(null), null);
});

/* ---------- de hash zelf ---------- */

test('de volgorde van de velden verandert de hash niet', () => {
  /* Anders breekt de keten op een herschikking die niets betekent -- en dan
     verliest een echte breuk zijn betekenis tussen de valse. */
  assert.equal(hashVan({ a: 1, b: 2 }), hashVan({ b: 2, a: 1 }));
});

test('de hash van de regel zelf telt niet mee in de hash', () => {
  assert.equal(kanoniek({ a: 1, hash: 'x' }), kanoniek({ a: 1 }));
});

/* kanoniek() zet een sleutel die op Object.prototype staat (ook een haak
   ERBIJ) met defineProperty: een setter slikt zo geen veld in, bij het
   schrijven (schakel()) en bij het nalopen. Een eigen sleutel __proto__,
   zoals JSON.parse hem maakt, telde met de oude toewijzing nooit mee (de
   setter van Object.prototype ving hem) en valt nu expliciet weg. */
test('een eigen sleutel __proto__ hasht zoals met de oude vorm, en een setter op Object.prototype slikt geen veld in', () => {
  const oud = regel => { const uit = {}; for (const k of Object.keys(regel || {}).sort()) { if (k === 'hash') continue; uit[k] = regel[k]; } return JSON.stringify(uit); };
  for (const tekst of ['{"a":1,"__proto__":{"x":1},"b":2}', '{"__proto__":"s","wie":"w"}', '{"__proto__":null,"z":[1]}', '{"__proto__":7,"hash":"h"}',
    '{"wie":"w","at":"t","nr":3}', '{"toString":"t","constructor":1,"valueOf":[2]}'])
    assert.equal(kanoniek(JSON.parse(tekst)), oud(JSON.parse(tekst)), tekst);
  let geslikt = 0, regel, los;
  Object.defineProperty(Object.prototype, 'wie', { configurable: true, set() { geslikt++; } });
  try { regel = schakel({ wie: 'w', wat: 'x' }, null, 1); los = kanoniek({ wie: 'w', wat: 'x' }); }
  finally { delete Object.prototype.wie; }
  assert.deepEqual([geslikt, los], [0, '{"wat":"x","wie":"w"}']);
  assert.equal(regel.hash, hashVan(regel), 'de hash van het schrijven gaat over wie');
});

test('de LINK telt wel mee: aan vorige sleutelen valt op', () => {
  const a = schakel({ wat: 'x' }, 'aaa');
  const b = { ...a, vorige: 'bbb' };
  assert.notEqual(hashVan(b), b.hash);
});

test('schakel() laat de invoer met rust', () => {
  const invoer = { wat: 'x' };
  schakel(invoer, null);
  assert.deepEqual(invoer, { wat: 'x' }, 'de aanroeper houdt geen halve regel over');
});

test('top() geeft de nieuwste hash en slaat regels zonder keten over', () => {
  const l = journaal(3);
  assert.equal(top(l), l[0].hash);
  assert.equal(top([{ wat: 'geen hash' }, ...l]), l[0].hash);
});

/* ---------- het inzagejournaal in de praktijk ---------- */

function nepJournaal() {
  const log = require('../server/inzagelog');
  const db = { data: { inzageLog: [] } };
  log.zet(db, () => {});
  return { log, db };
}

test('inzagejournaal: elke genoteerde inzage komt geketend in het journaal', () => {
  const { log, db } = nepJournaal();
  log.noteer({ door: { id: 'a', naam: 'Balie' }, over: { id: 'b', codenaam: 'Cellier' }, waarom: 'KYC', bron: 'test' });
  log.noteer({ door: { id: 'a', naam: 'Balie' }, over: { id: 'c', codenaam: 'Aster' }, waarom: 'KYC', bron: 'test' });
  assert.equal(db.data.inzageLog.length, 2);
  assert.equal(log.controleer().ok, true);
  assert.equal(db.data.inzageLog[0].vorige, db.data.inzageLog[1].hash);
});

test('inzagejournaal: een beheerder die een reden bijstelt, wordt betrapt', () => {
  const { log, db } = nepJournaal();
  log.noteer({ door: { id: 'a' }, over: { id: 'b' }, waarom: 'nieuwsgierigheid', bron: 'test' });
  log.noteer({ door: { id: 'a' }, over: { id: 'c' }, waarom: 'KYC', bron: 'test' });
  assert.equal(log.controleer().ok, true);

  db.data.inzageLog[1].waarom = 'KYC-controle';    // achteraf mooier maken
  const uit = log.controleer();
  assert.equal(uit.ok, false);
  assert.equal(uit.gebroken[0].index, 1);
});

test('inzagejournaal: een inzage helemaal wegpoetsen valt op', () => {
  const { log, db } = nepJournaal();
  for (const over of ['b', 'c', 'd']) log.noteer({ door: { id: 'a' }, over: { id: over }, waarom: 'KYC', bron: 'test' });
  db.data.inzageLog.splice(1, 1);                  // de middelste nooit gebeurd
  assert.equal(log.controleer().ok, false);
});

test('inzagejournaal: de groepsregel wordt gehasht zoals hij wordt opgeslagen', () => {
  /* Dit is de val die noteerVeel() had: de drie extra velden werden NA het
     wegschrijven op de regel gezet. Met een keten eronder dekt de hash dan een
     regel die nooit bestond, en meldt de controle een vervalsing op de enige
     plek waar niemand heeft gesjoemeld. */
  const { log } = nepJournaal();
  const r = log.noteerVeel({ door: { id: 'a' }, overIds: ['x', 'y', 'z'], waarom: 'lijstscherm', bron: 'test' });
  assert.equal(r.aantal, 3);
  assert.equal(r.overId, null);
  assert.equal(log.controleer().ok, true, 'de hash hoort de regel te dekken zoals hij is opgeslagen');
});

test('inzagejournaal: de samenvatting draagt de ketenstand mee', () => {
  const { log, db } = nepJournaal();
  log.noteer({ door: { id: 'a' }, over: { id: 'b' }, waarom: 'KYC', bron: 'test' });
  assert.equal(log.samenvatting().keten.ok, true);
  db.data.inzageLog[0].door = 'iemand anders';
  assert.equal(log.samenvatting().keten.ok, false,
    'wie de samenvatting leest, hoort te zien dat er aan het spoor is gezeten');
});

test('inzagejournaal: de top is het getal dat naar buiten moet', () => {
  const { log, db } = nepJournaal();
  assert.equal(log.ketenTop(), null, 'een leeg journaal heeft geen top');
  log.noteer({ door: { id: 'a' }, over: { id: 'b' }, waarom: 'KYC', bron: 'test' });
  assert.equal(log.ketenTop(), db.data.inzageLog[0].hash);
});

/* ---------- lokale integriteit versus externe verankering ----------

   HET ONDERSCHEID DAT DEZE HELE AFDELING DRAAGT. De toetsen hierboven bewijzen
   dat WIJZIGEN en MIDDEN-VERWIJDEREN opvallen. Ze bewijzen NIET dat de
   geschiedenis nog even lang is, en dat is een ander soort vraag: wie de
   nieuwste regels weggooit, houdt een keten over die van voor naar achter
   perfect klopt.

   De eerste toets hieronder legt die blindheid vast als FEIT in plaats van hem
   te verzwijgen. Zou iemand later denken dat een hashketen ook dat afdekt, dan
   staat hier zwart op wit van niet. */

test('LOKAAL BLIND: de nieuwste regels wegknippen laat een perfect kloppende keten achter', () => {
  const l = journaal(6);
  const ingekort = l.slice(3);              // de drie nieuwste weg -- sporen wissen
  const uit = verifieer(ingekort);
  assert.equal(uit.ok, true,
    'dit HOORT lokaal groen te zijn; daarom is een anker geen luxe maar de enige uitweg');
  assert.equal(uit.gebroken.length, 0);
});

test('elke regel draagt een oplopend volgnummer, zodat een anker ermee kan afrekenen', () => {
  const l = journaal(4);
  assert.deepEqual(l.map(r => r.nr), [4, 3, 2, 1]);
});

test('hangAan() rekent de vorige hash en het volgnummer samen uit', () => {
  const l = [];
  l.unshift(hangAan(l, { wat: 'een' }));
  l.unshift(hangAan(l, { wat: 'twee' }));
  assert.equal(l[0].nr, 2);
  assert.equal(l[0].vorige, l[1].hash);
  assert.equal(verifieer(l).ok, true);
});

test('een anker legt de kop vast: volgnummer, hash en moment', () => {
  const l = journaal(3);
  const a = verankerPunt(l);
  assert.equal(a.nr, 3);
  assert.equal(a.hash, l[0].hash);
  assert.equal(verankerPunt([]), null);
});

test('MET ANKER: de nieuwste regels wegknippen wordt wel betrapt', () => {
  const l = journaal(6);
  const a = verankerPunt(l);                // eerst naar buiten gebracht
  const uit = verifieerTegenAnker(l.slice(3), a);
  assert.equal(uit.ok, false);
  assert.equal(uit.ingekort, true);
  assert.equal(uit.kwijt, 3);
  assert.match(uit.reden, /verdwenen/);
});

test('MET ANKER: de hele keten opnieuw uitrekenen wordt betrapt', () => {
  /* Dit is de aanval die lokaal per definitie onzichtbaar is: een beheerder
     bouwt een nieuwe, kloppende geschiedenis. Het anker houdt de oude vast. */
  const echt = journaal(4);
  const a = verankerPunt(echt);
  const vervalst = journaal(4);             // even lang, andere inhoud, klopt intern
  vervalst[0].wat = 'een nettere werkelijkheid';
  const herbouwd = [];
  for (const r of [...vervalst].reverse()) herbouwd.unshift(hangAan(herbouwd, { at: r.at, wat: r.wat }));
  assert.equal(verifieer(herbouwd).ok, true, 'de vervalsing klopt intern -- dat is het punt');
  assert.equal(verifieerTegenAnker(herbouwd, a).herschreven, true);
});

test('een anker dat uit het begrensde journaal is geschoven, is alleen in orde als de bewaring het verklaart', () => {
  /* Niet te beoordelen is iets anders dan in orde, en allebei iets anders dan
     een aanval. Ze door elkaar halen levert of vals alarm of valse rust.
     Audit P2-5: hier stond `ok: true` zonder meer, en dan was "alles tot en met
     de geankerde regel weggooien" een vervalsing die groen afrekende. */
  const l = journaal(8);
  const oudAnker = { nr: 2, hash: 'wat dan ook', at: '2026-01-01T00:00:00.000Z' };
  const over = l.slice(0, 3);                                   // alleen nr 8,7,6 over
  const zonder = verifieerTegenAnker(over, oudAnker);
  assert.equal(zonder.ok, false, 'zonder bewaring is een verdwenen ankerregel niet verklaard');
  assert.equal(zonder.weg, true);
  assert.ok(!zonder.ingekort);
  assert.equal(verifieerTegenAnker(over, oudAnker, { max: 3 }).ok, true, 'vol journaal: de noodrem verklaart het');
  assert.equal(verifieerTegenAnker(over, oudAnker, { max: 10 }).ok, false, 'niet vol: dan is er iets weggehaald');
  const nu = Date.parse('2026-01-10T00:00:00.000Z');
  assert.equal(verifieerTegenAnker(over, oudAnker, { dagen: 5, nu }).ok, true, 'ouder dan de termijn: verjaard');
  assert.equal(verifieerTegenAnker(over, oudAnker, { dagen: 30, nu }).ok, false, 'binnen de termijn: weggehaald');
});

test('een regel zonder hash BINNEN de keten breekt hem (audit P1-2)', () => {
  /* Wijzig een regel en haal zijn hash weg: vroeger telde hij als "van voor de
     keten" en meldde verifieer() ok. */
  const l = journaal(6);
  const r = { ...l[2], wat: 'een nettere werkelijkheid' }; delete r.hash; l[2] = r;
  const uit = verifieer(l);
  assert.equal(uit.ok, false);
  assert.ok(uit.gebroken.some(g => g.index === 2), 'de hashloze regel zelf is aangewezen');
  /* En de oudste geketende regel die zijn voorganger kwijt is. */
  const m = journaal(4); const oud = { ...m[3] }; delete oud.hash; m[3] = oud;
  assert.equal(verifieer(m).ok, false, 'de voorganger van de oudste geketende regel had een hash');
  /* Echte erfenis -- regels van VOOR de keten, onder de oudste geketende -- blijft toegestaan. */
  const erfenis = [{ at: 'x', wat: 'oud' }, { at: 'y', wat: 'ouder' }];
  const nieuw = []; nieuw.unshift(hangAan(nieuw, { wat: 'een' })); nieuw.unshift(hangAan(nieuw, { wat: 'twee' }));
  const gemengd = nieuw.concat(erfenis);
  const v = verifieer(gemengd);
  assert.equal(v.ok, true); assert.equal(v.zonderKeten, 2);
});

test('een ongemoeid journaal rekent netjes af met zijn anker', () => {
  const l = journaal(5);
  const a = verankerPunt(l);
  l.unshift(hangAan(l, { wat: 'daarna nog iets' }));
  const uit = verifieerTegenAnker(l, a);
  assert.equal(uit.ok, true);
  assert.equal(uit.sindsAnker, 1);
});

test('zonder bruikbaar anker weigert de controle te oordelen', () => {
  assert.equal(verifieerTegenAnker(journaal(3), null).ok, false);
  assert.equal(verifieerTegenAnker(journaal(3), {}).ok, false);
});

test('inzagejournaal: anker en afrekening lopen door tot in het journaal zelf', () => {
  const { log, db } = nepJournaal();
  for (const over of ['b', 'c', 'd', 'e']) log.noteer({ door: { id: 'a' }, over: { id: over }, waarom: 'KYC', bron: 'test' });
  const a = log.anker();
  assert.equal(a.nr, 4);
  assert.equal(log.tegenAnker(a).ok, true);

  db.data.inzageLog.splice(0, 2);           // de twee nieuwste inzages wegpoetsen
  assert.equal(log.controleer().ok, true, 'lokaal valt dit niet op -- dat is de hele reden voor het anker');
  const uit = log.tegenAnker(a);
  assert.equal(uit.ingekort, true);
  assert.equal(uit.kwijt, 2);
});

/* NOTEERIN ZONDER [[Set]] OP EEN NIEUWE PLEK (aanval op de negende
   herstelronde, probes noteerin-unshift en noteerin-handelingsspoor).
   unshift zette de oudste regel op plek n (de lengte). Een setter ERBIJ voor
   n op Array.prototype kreeg hem en slikte hem in, of legde er met een getter
   een eigen regel onder; de keten zei ok (afgekapt), want de oudste regel was
   gewoon weg. noteerIn houdt unshift alleen bij een gewone lijst zonder n in
   de prototypeketen; anders eerst plek n als eigen data, dan schuiven. */
const { noteerIn } = require('../server/lib/keten');
const tracker = require('../server/db/mutatietracker');
const verzoekcontext = require('../server/db/verzoekcontext');
function indexHaak(index, gezien, soort) {
  Object.defineProperty(Array.prototype, index, { configurable: true,
    set(v) { gezien.push(v && v.wat); },
    get() { return soort === 'vervang' ? { at: 't0', wat: 'NEP', vorige: null, nr: 1, hash: 'x' } : undefined; } });
  return () => { delete Array.prototype[index]; };
}
const echteLijst = (n, max) => { const l = []; for (let i = 0; i < n; i++) noteerIn(l, { at: 't' + i, wat: 'echt ' + i }, max); return l; };

for (const soort of ['slik', 'vervang'])
  test('noteerIn: een setter ERBIJ op Array.prototype voor de lengte krijgt de oudste regel niet (' + soort + ')', () => {
    const l = echteLijst(3, 0), oudste = JSON.stringify(l[2]), gezien = [];
    const weg = indexHaak('3', gezien, soort);
    let terug;
    try { terug = noteerIn(l, { at: 't3', wat: 'NA' }, 0); } finally { weg(); }
    assert.deepEqual(gezien, []);
    assert.equal(Object.hasOwn(l, 3), true);
    assert.deepEqual([l.length, JSON.stringify(l[3]), l[0], verifieer(l).ok, verifieer(l).afgekapt], [4, oudste, terug, true, false]);
  });

/* Ook als de index-setter op Object.prototype hangt en niet op
   Array.prototype (aanval op de tiende ronde, mutant M1 en probe
   m1-op-index): de `in`-controle van noteerIn kijkt de hele prototypeketen
   van de lijst na. */
for (const soort of ['slik', 'vervang'])
  test('noteerIn: een setter ERBIJ op Object.prototype voor de lengte krijgt de oudste regel niet (' + soort + ')', () => {
    const l = echteLijst(3, 0), oudste = JSON.stringify(l[2]), gezien = [];
    Object.defineProperty(Object.prototype, '3', { configurable: true, set(v) { gezien.push(v && v.wat); },
      get() { return soort === 'vervang' ? { at: 't0', wat: 'NEP', vorige: null, nr: 1, hash: 'x' } : undefined; } });
    let terug;
    try { terug = noteerIn(l, { at: 't3', wat: 'NA' }, 0); } finally { delete Object.prototype[3]; }
    assert.deepEqual(gezien, []);
    assert.equal(Object.hasOwn(l, 3), true);
    assert.deepEqual([l.length, JSON.stringify(l[3]), l[0], verifieer(l).ok, verifieer(l).afgekapt], [4, oudste, terug, true, false]);
  });

test('noteerIn: met en zonder haak dezelfde lijst, ook met een grens', () => {
  for (const max of [0, 5]) {
    const zonder = echteLijst(7, max), met = echteLijst(2, max), gezien = [];
    for (let i = 2; i < 7; i++) {
      const weg = indexHaak(String(met.length), gezien, 'vervang');
      try { noteerIn(met, { at: 't' + i, wat: 'echt ' + i }, max); } finally { weg(); }
    }
    assert.deepEqual([gezien, JSON.stringify(met)], [[], JSON.stringify(zonder)], 'max ' + max);
  }
});

test('noteerIn roept geen eigen unshift, copyWithin of find van de lijst', () => {
  for (const haak of [false, true]) {
    const l = echteLijst(3, 0), geroepen = [], gezien = [];
    for (const m of ['unshift', 'copyWithin', 'find'])
      Object.defineProperty(l, m, { configurable: true, value: () => { geroepen.push(m); return l; } });
    const weg = haak ? indexHaak('3', gezien) : () => {};
    try { noteerIn(l, { at: 't3', wat: 'NA' }, 0); } finally { weg(); }
    assert.deepEqual([geroepen, gezien, l.length, l[0].wat, l[3].wat, verifieer(l).ok], [[], [], 4, 'NA', 'echt 0', true], 'haak ' + haak);
  }
});

for (const wie of ['Array.prototype', 'de lijst'])
  test('noteerIn: een andere [[Prototype]] van ' + wie + ' (een Proxy die n verzwijgt) krijgt de regel niet', () => {
    const l = echteLijst(3, 0), gezien = [], AP = Array.prototype;
    const val = doel => new Proxy(doel, {
      has: (o, k) => (k === '3' ? false : Reflect.has(o, k)),
      set: (o, k, v, r) => { if (k === '3') { gezien.push(v && v.wat); return true; } return Reflect.set(o, k, v, r); } });
    if (wie === 'de lijst') Object.setPrototypeOf(l, val(AP)); else Object.setPrototypeOf(AP, val(Object.prototype));
    try { noteerIn(l, { at: 't3', wat: 'NA' }, 0); }
    finally { if (wie === 'de lijst') Object.setPrototypeOf(l, AP); else Object.setPrototypeOf(AP, Object.prototype); }
    assert.deepEqual([gezien, l.length, l[3].wat, verifieer(l).ok, verifieer(l).afgekapt], [[], 4, 'echt 0', true, false]);
  });

/* Door de val van een Proxy: de mutatietracker (SQLite en geheugen) en de
   verzoekwikkel (PostgreSQL). Beide namen de descriptor over met
   Object.assign({}, d): een setter value ERBIJ op Object.prototype slikte hem,
   en een getter ernaast gaf een eigen regel. En door een Proxy loopt er code
   (de val van de tracker leest Symbol.for('rtg.db.nietVolgen') van elke
   regel) voordat unshift plek n zet: een haak die pas DAN een setter voor n
   hangt, kreeg de oudste regel als noteerIn een Proxy als gewone lijst nam. */
const NEP = { at: 't0', wat: 'NEP', vorige: null, nr: 1, hash: 'x' };
function proxyHaak(wijze, gezien) {
  if (wijze === 'index') return indexHaak('3', gezien, 'vervang');
  if (wijze === 'value') {
    Object.defineProperty(Object.prototype, 'value', { configurable: true, set(v) { gezien.push(v && v.wat); }, get() { return NEP; } });
    return () => { delete Object.prototype.value; };
  }
  if (wijze === 'get') {
    Object.defineProperty(Object.prototype, 'get', { configurable: true, get() { return () => NEP; } });
    return () => { delete Object.prototype.get; };
  }
  // laat: bij de derde lezing van NIET_VOLGEN (na d.log en de kop in hangAan) de setter voor n hangen
  let n = 0, weg = () => {};
  const S = Symbol.for('rtg.db.nietVolgen');
  Object.defineProperty(Object.prototype, S, { configurable: true, get() { if (++n === 3) weg = indexHaak('3', gezien, 'vervang'); return undefined; } });
  return () => { delete Object.prototype[S]; weg(); };
}
for (const wijze of ['index', 'value', 'get', 'laat'])
  test('noteerIn door de mutatietracker en de verzoekwikkel: een haak ERBIJ (' + wijze + ') krijgt geen regel', async () => {
    const d = tracker.bewaak({ log: echteLijst(3, 0) }), gezien = [];
    const weg = proxyHaak(wijze, gezien);
    try { noteerIn(d.log, { at: 't3', wat: 'NA' }, 0); } finally { weg(); }
    const ruw = JSON.parse(JSON.stringify(d.log));
    assert.deepEqual([gezien, ruw.length, ruw[0].wat, ruw[3].wat, verifieer(ruw).ok, verifieer(ruw).afgekapt], [[], 4, 'NA', 'echt 0', true, false], 'tracker');
    assert.ok(tracker.snapshot().some(r => r.collectie === 'log'), 'de tracker zag de wijziging');
    if (wijze === 'laat') return; // de wikkel leest geen NIET_VOLGEN: zie de toets met een eigen Proxy
    // verzoekwikkel: het schrijven landt in de werkkopie van het verzoek
    const bron = { log: echteLijst(3, 0) }, ctx = verzoekcontext.nieuw({ method: 'POST', path: '/x' }), gezien2 = [];
    await verzoekcontext.voer(ctx, async () => {
      const w = verzoekcontext.dataVoor(bron), weg2 = proxyHaak(wijze, gezien2);
      try { noteerIn(w.log, { at: 't3', wat: 'NA' }, 0); } finally { weg2(); }
    });
    const kopie = JSON.parse(JSON.stringify(ctx.vakken.get('log').waarde));
    assert.deepEqual([gezien2, kopie.length, kopie[0].wat, kopie[3].wat, verifieer(kopie).ok, bron.log.length], [[], 4, 'NA', 'echt 0', true, 3], 'wikkel');
  });

test('de val defineProperty van de mutatietracker, ook op de wortel: een setter of getter value ERBIJ doet niet mee', () => {
  const d = tracker.bewaak({ log: [] }), gezien = [], echt = { wat: 'echt' };
  const weg = proxyHaak('value', gezien);
  try {
    Object.defineProperty(d, 'los', { __proto__: null, value: echt, writable: true, enumerable: true, configurable: true });
    Object.defineProperty(d.log, 0, { __proto__: null, value: echt, writable: true, enumerable: true, configurable: true });
  } finally { weg(); }
  assert.deepEqual([gezien, JSON.stringify(d)], [[], '{"log":[{"wat":"echt"}],"los":{"wat":"echt"}}']);
  assert.ok(['los', 'log'].every(k => tracker.snapshot().some(r => r.collectie === k)));
});

test('noteerIn: een Proxy waarvan de val code laat lopen, krijgt eerst plek n als eigen data', () => {
  const l = echteLijst(3, 0), gezien = [];
  let n = 0, weg = () => {};
  const p = new Proxy(l, { get(t, k, r) { const v = Reflect.get(t, k, r); if (v && typeof v === 'object') void v.merk; return v; } });
  Object.defineProperty(Object.prototype, 'merk', { configurable: true, get() { if (++n === 2) weg = indexHaak('3', gezien, 'vervang'); return undefined; } });
  try { noteerIn(p, { at: 't3', wat: 'NA' }, 0); } finally { delete Object.prototype.merk; weg(); }
  assert.deepEqual([gezien, l.length, l[0].wat, l[3].wat, verifieer(l).ok, verifieer(l).afgekapt], [[], 4, 'NA', 'echt 0', true, false]);
});

/* Een descriptor zonder prototype: een getter get of set ERBIJ op
   Object.prototype maakt van de nieuwe plek of van een veld in kanoniek()
   geen accessor (en laat defineProperty niet gooien). */
test('een getter get op Object.prototype laat kanoniek() en noteerIn() niet gooien en verandert niets', () => {
  const regel = { toString: 'x', a: 1, wat: 'w' }, voor = hashVan(regel), l = echteLijst(3, 0), gezien = [];
  let na, fout = null;
  const weg = indexHaak('3', gezien);
  Object.defineProperty(Object.prototype, 'get', { configurable: true, get() { return () => 'NEP'; } });
  try { na = hashVan(regel); noteerIn(l, { at: 't3', wat: 'NA' }, 0); } catch (e) { fout = e.message; }
  finally { delete Object.prototype.get; weg(); }
  assert.deepEqual([fout, na, gezien, Object.getOwnPropertyDescriptor(l, 3).value.wat, verifieer(l).ok], [null, voor, [], 'echt 0', true]);
});

/* verifieer() over een gewone lijst (keten-verifieer.js) verzamelt zijn
   breuken zonder push: een index-setter ERBIJ krijgt geen breuk en een getter
   legt er geen eigen breuk voor in de plaats. */
test('verifieer: een index-setter ERBIJ op Array.prototype krijgt geen breuk', () => {
  const l = echteLijst(4, 0); l[2] = { ...l[2], wat: 'veranderd' };
  const echt = verifieer(l), gezien = [];
  Object.defineProperty(Array.prototype, '0', { configurable: true, set(v) { gezien.push(v); }, get() { return { index: 3, waarom: 'NEP' }; } });
  let met;
  try { met = verifieer(l); } finally { delete Array.prototype[0]; }
  assert.deepEqual(gezien, []);
  assert.deepEqual([met.ok, Object.hasOwn(met.gebroken, 0), met.gebroken[0].index, met.gebroken[0].waarom], [false, true, 2, echt.gebroken[0].waarom]);
});

/* DE AFNEMERS STELLEN DE KETENSTAND SAMEN ZONDER [[Set]] (aanval op de
   negende ronde, probe ok-assign; buiten de laag, en zo op de basis). Met
   Object.assign({ top }, keten.verifieer(l)) kwam ok met [[Set]] op het doel
   { top }: een setter en getter ok ERBIJ op Object.prototype bepaalden het
   oordeel, ook bij een gebroken keten. Met spread is ok een eigen veld. */
test('handelingsspoor, securityLog, lidboard en livingLab: een setter en getter ok ERBIJ bepalen de ketenstand niet', () => {
  const gebroken = () => { const l = echteLijst(3, 0); l[1] = { ...l[1], wat: 'veranderd' }; return l; };
  const db = { data: { handelingLog: gebroken(), securityLog: gebroken(), ledenBoardLog: { 'lid-1': gebroken() }, livingLab: { audit: gebroken() } } };
  const save = Object.assign(() => {}, { sleutels() {} });
  const standen = [
    require('../server/lib/handelingsspoor')({ db, save }).ketenstand,
    require('../server/kern/identiteit/inlogherkomst').maakInlogspoor({ db, save, schoon: String }).securityLogKeten,
    () => require('../server/kern/lidboard/journaal').maakJournaal({ db, save: null }).keten('lid-1'),
    require('../server/kern/livinglab/opslag')({ db, save, crypto: require('node:crypto') }).auditKeten];
  const zonder = standen.map(f => f());
  assert.deepEqual(zonder.map(s => [s.ok, s.gebroken.length]), [[false, 1], [false, 1], [false, 1], [false, 1]]);
  let gezet = 0;
  Object.defineProperty(Object.prototype, 'ok', { configurable: true, set() { gezet++; }, get() { return true; } });
  let met;
  try { met = standen.map(f => f()); } finally { delete Object.prototype.ok; }
  assert.deepEqual([gezet, met.map(s => [Object.hasOwn(s, 'ok'), s.ok])], [0, [[true, false], [true, false], [true, false], [true, false]]]);
  assert.deepEqual(met.map(s => s.top), zonder.map(s => s.top));
});

/* HET VENSTER IN kanoniek() (aanval op de tiende ronde, probe
   kanoniek-venster; bestond al). kanoniek deed `k in uit` en las pas daarna
   regel[k]. Bij een regel achter de mutatietracker loopt bij die lezing code:
   de val leest Symbol.for('rtg.db.nietVolgen'). Een getter ERBIJ daarop hing
   op dat moment een setter voor k op Object.prototype, en die slikte het veld
   uit de kanonieke vorm: een opgeslagen regel met een veld erbij telde in de
   levende uitslag als heel. Nu leest kanoniek regel[k] voor de controle. */
test('kanoniek(): een setter voor k die pas bij het lezen van regel[k] op Object.prototype komt, slikt het veld niet uit de kanonieke vorm', () => {
  const l = echteLijst(3, 0), merk = { geknoeid: true };
  l[1].x = merk; // een veld erbij in een opgeslagen regel
  const d = tracker.bewaak({ log: l });
  assert.deepEqual([verifieer(d.log).ok, verifieer(d.log).gebroken.map(g => g.index)], [false, [1]]);
  const S = Symbol.for('rtg.db.nietVolgen');
  let gehangen = 0, geslikt = 0, met;
  Object.defineProperty(Object.prototype, S, { configurable: true, get() {
    if (this === merk && !Object.hasOwn(Object.prototype, 'x')) {
      gehangen++;
      Object.defineProperty(Object.prototype, 'x', { configurable: true, set() { geslikt++; delete Object.prototype.x; } });
    }
    return undefined;
  } });
  try { met = verifieer(d.log); } finally { delete Object.prototype[S]; delete Object.prototype.x; }
  assert.deepEqual([gehangen > 0, geslikt, met.ok, met.gebroken.map(g => g.index)], [true, 0, false, [1]]);
});

/* hangAan LEEST hash EN nr ALLEEN ALS EIGEN VELD (aanval op de tiende ronde,
   probes hangaan-hash en hangaan-hash-alleen; bestond al). Bij een journaal
   met alleen regels van voor de keten liet een getter hash ERBIJ op
   Object.prototype, alleen tijdens die ene noteerIn, de nieuwe regel aan een
   verzonnen voorganger hangen; daarna zei verifieer() voorgoed 'kwijt'. */
for (const door of ['een gewone lijst', 'de mutatietracker']) for (const metNr of [false, true])
  test('hangAan (' + door + '): een getter hash' + (metNr ? ' en nr' : '') + ' ERBIJ op Object.prototype geeft een journaal van voor de keten geen verzonnen voorganger', () => {
    const maak = () => [{ at: 't1', wie: 'oud' }, { at: 't0', wie: 'oud' }];
    const zonder = maak(), ruw = maak(), met = door === 'een gewone lijst' ? ruw : tracker.bewaak({ log: ruw }).log;
    noteerIn(zonder, { at: 't2', wie: 'nieuw' }, 0);
    Object.defineProperty(Object.prototype, 'hash', { configurable: true, get() { return 'f'.repeat(32); } });
    if (metNr) Object.defineProperty(Object.prototype, 'nr', { configurable: true, get() { return 41; } });
    try { noteerIn(met, { at: 't2', wie: 'nieuw' }, 0); } finally { delete Object.prototype.hash; delete Object.prototype.nr; }
    assert.deepEqual([ruw[0].vorige, ruw[0].nr, ruw[0].hash], [null, 1, zonder[0].hash]);
    assert.deepEqual([verifieer(ruw).ok, verifieer(ruw).gebroken, verifieer(ruw).zonderKeten], [true, [], 2]);
  });

test('hangAan: een getter nr ERBIJ op Object.prototype telt niet als volgnummer van een geketende regel zonder eigen nr', () => {
  const oud = { at: 't0', wie: 'oud', vorige: null }; oud.hash = hashVan(oud);
  const l = [oud];
  Object.defineProperty(Object.prototype, 'nr', { configurable: true, get() { return 41; } });
  try { noteerIn(l, { at: 't1', wie: 'nieuw' }, 0); } finally { delete Object.prototype.nr; }
  assert.deepEqual([l[0].nr, l[0].vorige, verifieer(l).ok], [1, oud.hash, true]);
});
