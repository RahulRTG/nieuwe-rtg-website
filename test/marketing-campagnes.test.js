/* De Call Tracker (server/kern/marketing/campagnes.js, MARKETING.md par. 6.6a):
   boekingen per campagne, alleen totalen. En een klein getal is ook hier een naam:
   de zaak ziet een nieuwe boeking met codenaam binnenkomen, dus een teller die op
   dat moment verspringt, zegt wie er via de campagne kwam. Daarom de stand van
   gisteravond, en van 0 tot en met 4 altijd dezelfde woorden.
   Draai: node --test test/marketing-campagnes.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const tijdzone = require('../server/kern/tijdzone');

const DAG1 = '2026-12-22';
function maak(campagnes, codes) {
  const db = { data: campagnes ? { marketingcampagnes: campagnes, marketingcampagnecodes: codes } : {} };
  let n = 0, dag = DAG1;
  const c = require('../server/kern/marketing/campagnes')({ db, save: () => { n++; }, vandaag: () => dag });
  return { db, c, saves: () => n, naDagen: (d) => { dag = tijdzone.plusDagen(DAG1, d); } };
}
const tel = (c, zaak, code, soort, keer) => { for (let i = 0; i < keer; i++) assert.equal(c.campagneTel(zaak, code, soort).geteld, true); };
const getallen = (c, zaak) => c.campagneLijst(zaak).campagnes.map((x) => [x.boeking, x.reservering]);
const NOG_NIET = 'nog geen 5 boekingen, nog geen 5 reserveringen';

test('1. een campagne krijgt een eigen code en een link naar de plek waar een lid boekt', () => {
  const { c } = maak();
  const a = c.campagneMaak('ZAAK', 'Winterkaart', 'mall', 'Manager');
  const b = c.campagneMaak('ZAAK', 'Winterkaart', 'mall', 'Manager');
  assert.equal(a.ok, true);
  assert.notEqual(a.campagne.code, b.campagne.code);
  assert.match(a.campagne.code, /^[a-z2-9]{8}$/);
  assert.equal(a.campagne.link, '/apps/mall.html?zaak=ZAAK&campagne=' + a.campagne.code);
  assert.equal(c.campagneMaak('ZAAK', 'Tafel', 'foodcourt').campagne.link.startsWith('/apps/foodcourt.html?zaak=ZAAK&'), true);
});

test('2. zonder naam, zonder zaak of zonder plek om te boeken komt er geen campagne', () => {
  const { c, saves } = maak();
  assert.equal(c.campagneMaak('ZAAK', '  ', 'mall').status, 400);
  assert.equal(c.campagneMaak('', 'x', 'mall').status, 404);
  assert.equal(c.campagneMaak('ZAAK', 'x', null).status, 409);
  assert.equal(c.campagneMaak('ZAAK', 'x', 'elders').status, 409);
  assert.equal(saves(), 0);
});

test('3. alleen een code van deze zaak telt, per soort, en niets anders', () => {
  const { c, db } = maak();
  const a = c.campagneMaak('A', 'Najaar', 'mall').campagne.code;
  const b = c.campagneMaak('B', 'Elders', 'mall').campagne.code;
  assert.equal(c.campagneTel('A', a, 'boeking').geteld, true);
  assert.equal(c.campagneTel('A', a, 'reservering').geteld, true);
  assert.equal(c.campagneTel('A', a, 'boeking').geteld, true);
  assert.equal(c.campagneTel('A', b, 'boeking').geteld, false, 'een code van een andere zaak');
  assert.equal(c.campagneTel('A', 'onbekend', 'boeking').geteld, false);
  assert.equal(c.campagneTel('A', undefined, 'boeking').geteld, false);
  assert.equal(c.campagneTel('A', a, 'bestelling').geteld, false, 'een onbekende soort');
  // de opslag telt echt en per soort; de zaak krijgt er hieronder niets van te zien
  const echt = (zaak, code) => { const m = db.data.marketingcampagnes[zaak][code]; return [m.boeking, m.reservering]; };
  assert.deepEqual([echt('A', a), echt('B', b)], [[2, 1], [0, 0]]);
  const l = c.campagneLijst('A');
  assert.deepEqual(l.campagnes.map((x) => [x.naam, x.boeking, x.reservering]), [['Najaar', null, null]]);
  assert.match(l.nietGemeten, /Wie boekte/);
  assert.equal(c.campagneLijst('B').campagnes[0].boeking, null);
  assert.equal(JSON.stringify(db.data).includes('customer'), false);
});

test('4. lezen schrijft niets, ook niet op een nieuwe dag', () => {
  const { c, db, saves, naDagen } = maak();
  const code = c.campagneMaak('A', 'x', 'mall').campagne.code;
  tel(c, 'A', code, 'boeking', 6);
  const voor = saves(), beeld = JSON.stringify(db.data);
  c.campagneLijst('A'); c.campagneLijst('B');
  naDagen(1);
  assert.deepEqual(getallen(c, 'A'), [[6, null]], 'de lezing kiest de stand, zij zet hem niet');
  assert.equal(saves(), voor);
  assert.equal(JSON.stringify(db.data), beeld);
  assert.deepEqual(c.campagneLijst('B').campagnes, []);
});

test('5. hooguit vijftig campagnes per zaak', () => {
  const { c } = maak();
  for (let i = 0; i < 50; i++) assert.equal(c.campagneMaak('A', 'c' + i, 'mall').ok, true);
  assert.equal(c.campagneMaak('A', 'een te veel', 'mall').status, 409);
  assert.equal(c.campagneMaak('B', 'andere zaak', 'mall').ok, true);
});

test('6. van 0 tot en met 4 staat er altijd hetzelfde, vanaf 5 het getal', () => {
  for (const n of [0, 1, 4]) {
    const { c, naDagen } = maak();
    const code = c.campagneMaak('A', 'Kerst', 'foodcourt').campagne.code;
    tel(c, 'A', code, 'reservering', n);
    naDagen(1);
    const [x] = c.campagneLijst('A').campagnes;
    assert.deepEqual([x.boeking, x.reservering, x.tekst], [null, null, NOG_NIET], n + ' reserveringen');
  }
  const { c, naDagen } = maak();
  const code = c.campagneMaak('A', 'Kerst', 'foodcourt').campagne.code;
  tel(c, 'A', code, 'reservering', 5);
  naDagen(1);
  const [x] = c.campagneLijst('A').campagnes;
  assert.deepEqual([x.boeking, x.reservering, x.tekst], [null, 5, 'nog geen 5 boekingen, 5 reserveringen']);
});

test('7. de zaak ziet de stand van gisteravond: naast een nieuwe reservering verspringt er niets', () => {
  const { c, naDagen } = maak();
  const code = c.campagneMaak('A', 'Kerst', 'foodcourt').campagne.code;
  const leeg = c.campagneLijst('A');
  tel(c, 'A', code, 'reservering', 1);
  assert.deepEqual(c.campagneLijst('A'), leeg, 'van 0 naar 1');
  tel(c, 'A', code, 'reservering', 5);
  assert.deepEqual(c.campagneLijst('A'), leeg, 'ook niet als de drempel vandaag wordt gehaald');
  naDagen(1);
  const morgen = c.campagneLijst('A');
  assert.deepEqual(getallen(c, 'A'), [[null, 6]]);
  tel(c, 'A', code, 'reservering', 1);
  assert.deepEqual(c.campagneLijst('A'), morgen, 'van 6 naar 7');
  tel(c, 'A', code, 'reservering', 1);
  assert.deepEqual(c.campagneLijst('A'), morgen, 'en van 7 naar 8');
  naDagen(2);
  assert.deepEqual(getallen(c, 'A'), [[null, 8]]);
  naDagen(9);
  assert.deepEqual(getallen(c, 'A'), [[null, 8]], 'een week zonder boeking verandert niets');
  tel(c, 'A', code, 'reservering', 1);
  assert.deepEqual(getallen(c, 'A'), [[null, 8]]);
  // een klok die teruggaat laat de stand van nu ook niet zien
  naDagen(3);
  assert.deepEqual(getallen(c, 'A'), [[null, 8]]);
});

test('8. het antwoord draagt geen echt getal onder de vijf, geen stand van nu en niet wie de link maakte', () => {
  const { c } = maak();
  const m = c.campagneMaak('A', 'Kerst', 'foodcourt', 'Yuki Tanaka');
  const velden = ['boeking', 'code', 'link', 'naam', 'op', 'reservering', 'tekst', 'waar'];
  assert.deepEqual(Object.keys(m.campagne).sort(), velden);
  assert.deepEqual([m.campagne.boeking, m.campagne.reservering, m.campagne.tekst], [null, null, NOG_NIET]);
  tel(c, 'A', m.campagne.code, 'reservering', 3);
  const l = c.campagneLijst('A');
  assert.deepEqual(Object.keys(l.campagnes[0]).sort(), velden);
  assert.match(l.uitleg, /stand van gisteravond/);
  assert.match(l.uitleg, /Onder de 5 noemen wij geen aantal/);
});

/* Een campagne van voor de dagstand (tot 22 december 2026). Niemand weet of haar
   getal van gisteren is of van net, dus het wordt niet genoemd voordat er een dag
   met een telling voorbij is. */
test('9. een oude campagne zonder dagstand: geen getal, en de eerste telling verspringt niet', () => {
  const oud = () => ({ naam: 'Oud', waar: 'foodcourt', op: '2026-12-20T10:00:00.000Z', door: 'M' });
  const { c, naDagen } = maak({ A: { weinig: { ...oud(), boeking: 0, reservering: 4 }, veel: { ...oud(), boeking: 3, reservering: 12 } } },
    { weinig: 'A', veel: 'A' });
  const zie = () => Object.fromEntries(c.campagneLijst('A').campagnes.map((x) => [x.code, [x.boeking, x.reservering, x.tekst]]));
  const toen = zie();
  assert.deepEqual(toen, { weinig: [null, null, NOG_NIET], veel: [null, null, 'nog geen 5 boekingen, 5 of meer reserveringen'] });
  tel(c, 'A', 'weinig', 'reservering', 1);
  tel(c, 'A', 'veel', 'reservering', 1);
  assert.deepEqual(zie(), toen, 'dezelfde dag verandert er niets');
  naDagen(1);
  assert.deepEqual(zie(), { weinig: [null, 5, 'nog geen 5 boekingen, 5 reserveringen'], veel: [null, 13, 'nog geen 5 boekingen, 13 reserveringen'] });
});
