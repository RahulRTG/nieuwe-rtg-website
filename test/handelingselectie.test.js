/* DE SELECTIE "OVER WIE" UIT HET HANDELINGSSPOOR (server/lib/handelingselectie.js).

   WAT HIER BEWEZEN WORDT. De AVG-export van een lid vroeg zijn eigen regels op
   met een filter over het HELE spoor: 55 tot 67 ms op de lus bij 18.000 regels,
   per export. De selectie telt nu per onveranderlijk stuk en leest alleen de
   stukken waar de sleutel in voorkomt. Dat mag het antwoord niet veranderen:
   dezelfde regels in dezelfde volgorde, hetzelfde totaal en dezelfde grens als
   `filter` gevolgd door `slice` -- ook waar die grens raar is (negatief,
   gebroken), want een selectie die daar anders afkapt, toont een betrokkene
   andere regels dan voorheen. En de sleutel wordt STRIKT vergeleken, zoals het
   filter deed: een regel met het getal 5 als `wie` hoort niet bij '5'.

   Draai los: node --test test/handelingselectie.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const keten = require('../server/lib/keten');
const { selectie, maakSelectie } = require('../server/lib/handelingselectie');
const metStukken = require('../server/db/audit-stukken');
const vorm = require('../server/db/audit-vorm');
const proef = require('./lib/audit-rijen-fixture');

/* De projectie zoals db/audit-sqlite.js haar maakt: met haar stukken erbij. */
const maakProjectie = () => metStukken(require('../server/db/audit-projectie')());
/* Een opslag die zelfgemaakte stukken geeft, bestaat alleen in een toets. */
function nepOpslag() {
  const kaart = new WeakMap();
  return { zet(lijst, stukken) { kaart.set(lijst, stukken); return lijst; }, bron: l => (kaart.has(l) ? kaart.get(l)() : null) };
}
const GRENZEN = [200, 1, 0, 3, 500, 1000, 2.7, -1, -3, -0.5, -1000, -Infinity];

/* Het antwoord van voor deze module: filteren en dan afkappen. */
function filter(l, over, grens) {
  const gefilterd = l.filter(r => r.wie === String(over));
  return { totaal: gefilterd.length, regels: gefilterd.slice(0, grens) };
}

/* n regels, OUDSTE EERST; `wie(i)` bepaalt onder welke sleutel regel i staat. */
function spoor(n, wie) {
  const uit = []; let vorige = null;
  for (let i = 1; i <= n; i++) {
    vorige = keten.schakel({ at: 'T' + i, wie: wie(i), methode: 'POST', pad: '/api/p/' + i, status: 200 }, vorige && vorige.hash, i);
    uit.push(vorige);
  }
  return uit;
}
function alsProjectie(rijen, minimum = 1) {
  const projectie = maakProjectie();
  let beeld = projectie.volgende(null, rijen.map((r, i) => ({ nr: i + 1, tekst: JSON.stringify(r) })), 1);
  if (minimum > 1) beeld = projectie.volgende(beeld, [], minimum);
  return vorm.alleenLezen(projectie.lijst(beeld, true));
}

test('de selectie per stuk geeft dezelfde regels, hetzelfde totaal en dezelfde grens als filteren over het hele spoor', () => {
  /* Drie soorten sleutels: een drukke (elke derde regel), een dunne (elke
     97e) en een die alleen in het oudste deel voorkomt. En een sleutel '5':
     `over` komt uit een verzoek en kan een getal zijn waar een tekst staat.
     Andersom staat er in het spoor ook een regel met het GETAL 5 als `wie`
     (een oude of vervalste regel), in dezelfde paginas als de tekst '5': het
     filter rekende die er niet bij, in het totaal noch in de regels. */
  const rijen = spoor(700, i => i <= 50 ? 'user-oud' : i % 3 === 0 ? 'user-druk' : i % 97 === 0 ? 'user-dun'
    : i % 89 === 0 ? '5' : i % 83 === 0 ? 5 : 'user-' + (i % 11));
  assert.ok(rijen.filter(r => r.wie === 5).length >= 5 && rijen.filter(r => r.wie === '5').length >= 5);
  for (const minimum of [1, 30, 129]) {
    const lijst = alsProjectie(rijen, minimum);
    const gewoon = JSON.parse(JSON.stringify(rijen.slice(minimum - 1))).reverse();
    for (const over of ['user-druk', 'user-dun', 'user-oud', 'user-4', 'niemand', 5, '5']) {
      for (const grens of GRENZEN) {
        assert.deepEqual(selectie(lijst, over, grens), filter(gewoon, over, grens),
          'over ' + over + ', grens ' + grens + ', minimum ' + minimum);
      }
    }
  }
});

test('alleen de stukken waar de sleutel in voorkomt worden gelezen, en niet verder dan er regels gevraagd zijn', () => {
  /* Vier stukken van tien regels met een merk, nieuwste eerst; 'user-a' staat
     alleen in stuk 1 en stuk 3. De lijst telt mee hoe vaak elk stuk gelezen wordt. */
  const rijen = spoor(40, i => (i > 20 && i <= 30) || i <= 10 ? (i % 2 ? 'user-a' : 'user-b') : 'user-b').reverse();
  const gelezen = [0, 0, 0, 0];
  const merken = [{}, {}, {}, {}], nep = nepOpslag(), selectie = maakSelectie(nep.bron);
  const lijst = nep.zet(rijen.slice(), () => merken.map((sleutel, j) => ({ sleutel, vanaf: j * 10, einde: j * 10 + 10, afdruk: () => 'bytes-' + j,
    lees: () => { gelezen[j]++; return rijen.slice(j * 10, j * 10 + 10).map(r => ({ ...r })); } })));

  assert.deepEqual(selectie(lijst, 'user-a', 200), filter(rijen, 'user-a', 200));
  assert.deepEqual(gelezen, [1, 1, 1, 1], 'de eerste keer wordt elk stuk een keer geteld, en niet nog eens gelezen voor zijn regels');

  gelezen.fill(0);
  assert.equal(selectie(lijst, 'user-a', 200).totaal, 10);
  assert.deepEqual(gelezen, [0, 1, 0, 1], 'daarna alleen de stukken met deze sleutel');

  gelezen.fill(0);
  assert.equal(selectie(lijst, 'user-a', 3).regels.length, 3);
  assert.deepEqual(gelezen, [0, 1, 0, 0], 'en niet verder dan gevraagd');

  gelezen.fill(0);
  assert.deepEqual(selectie(lijst, 'niemand', 200), { totaal: 0, regels: [] });
  assert.deepEqual(gelezen, [0, 0, 0, 0], 'een sleutel die nergens staat, opent niets');
});

test('een gewone array loopt door het oude filter en geeft de regels zelf terug', () => {
  const rijen = spoor(30, i => 'user-' + (i % 3)).reverse();
  const uit = selectie(rijen, 'user-1', 4);
  assert.deepEqual(uit, filter(rijen, 'user-1', 4));
  assert.equal(uit.regels[0], rijen.find(r => r.wie === 'user-1'), 'dezelfde objecten, geen kopie');

  /* Ook een lijst waarvan de stukken hun belofte niet houden (een stuk dat
     tien rijen aankondigt en er vijf geeft) loopt door het filter: een telling
     over de verkeerde rijen is erger dan een trage. */
  const nep = nepOpslag(), metNep = maakSelectie(nep.bron);
  const scheef = nep.zet(rijen.slice(), () => [{ sleutel: {}, vanaf: 0, einde: 30, afdruk: () => 'bytes', lees: () => rijen.slice(0, 5) }]);
  assert.deepEqual(metNep(scheef, 'user-1', 200), filter(rijen, 'user-1', 200));
  assert.equal(metNep(scheef, 'user-1', 200).regels[0], rijen.find(r => r.wie === 'user-1'), 'het filter, dus de regels zelf');

  /* En een lijst die de opslag niet maakte, heeft geen stukken, wat er ook aan
     hangt: een vervalste kopie met de echte stukken erbij loopt door het filter. */
  const echt = alsProjectie(spoor(300, i => 'user-' + (i % 3)));
  const vals = JSON.parse(JSON.stringify(echt)); vals[0].wie = 'user-vals';
  vals[Symbol.for('rtg.audit.stukken')] = () => metStukken.stukkenVan(echt);
  assert.deepEqual(selectie(vals, 'user-vals', 200), { totaal: 1, regels: [vals[0]] });
});

test('echte rijopslag: lijst({ over }) is het filter over het hele spoor, en de ketenstand gaat over ALLES', t => {
  const p = proef(t), h = p.handeling();
  for (let i = 1; i <= 300; i++) h.noteer({ wie: i % 5 === 0 ? 'user-vijf' : 'user-' + (i % 4), methode: 'POST', pad: '/pad/' + i, status: 200 });
  const gewoon = p.lees('handelingLog');
  for (const [over, max] of [['user-vijf', 500], ['user-vijf', 7], ['user-2', undefined], ['niemand', 50], ['user-1', -2]]) {
    const uit = h.lijst({ over, max });
    const maat = filter(gewoon, over, Math.min(Number(max) || 200, 1000));
    assert.equal(uit.totaal, maat.totaal, 'totaal voor ' + over);
    assert.deepEqual(uit.regels, maat.regels, 'regels voor ' + over + ' met max ' + max);
    assert.equal(uit.keten.regels, 300, 'de ketenstand telt het hele spoor en niet de selectie');
    assert.equal(uit.keten.ok, true);
  }
  /* Zonder `over` blijft het de lijst zelf, nieuwste eerst. */
  const alles = h.lijst({ max: 5 });
  assert.equal(alles.totaal, 300);
  assert.deepEqual(alles.regels, gewoon.slice(0, 5));

  /* De regels van de selectie zijn een eigen, bevroren kopie. Wie er een wil
     bijstellen krijgt een fout, net als bij de leesproxy van voorheen en bij
     de lijst zonder `over`; het spoor verandert niet en de keten breekt niet. */
  const mijn = h.lijst({ over: 'user-vijf', max: 500 }).regels;
  assert.throws(() => { mijn[0].pad = '/bijgesteld in het antwoord'; }, TypeError);
  assert.throws(() => { delete mijn[1].hash; }, TypeError);
  assert.throws(() => { alles.regels[0].pad = '/bijgesteld'; }, /alleen leesbaar/);
  assert.equal(mijn[0].pad, '/pad/300');
  assert.equal(p.db.data.handelingLog[0].pad, '/pad/300');
  assert.equal(h.lijst({ over: 'user-vijf', max: 1 }).regels[0].pad, '/pad/300');
  assert.equal(h.ketenstand().ok, true);
});

test('ook een geneste waarde in een regel van de selectie is bevroren', () => {
  /* Een regel uit het handelingsspoor is plat, maar het spoor neemt wat er
     staat: een vervalste of oude regel kan een object dragen. */
  const rijen = spoor(140, i => 'user-' + (i % 2)).map((r, i) => (i === 139 ? { ...r, extra: { diep: [1, { x: 2 }] } } : r));
  const uit = selectie(alsProjectie(rijen), 'user-0', 3);   // regel 140 is de nieuwste en staat onder user-0
  assert.equal(uit.regels[0].extra.diep[1].x, 2);
  assert.throws(() => { uit.regels[0].extra.diep[1].x = 3; }, TypeError);
  assert.throws(() => { uit.regels[0].extra.diep.push(4); }, TypeError);
  assert.ok(Object.isFrozen(uit.regels[2]));
});
