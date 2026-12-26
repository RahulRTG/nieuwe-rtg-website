/* De Call Tracker (server/kern/marketing/campagnes.js, MARKETING.md par. 6.6a):
   boekingen per campagne, alleen totalen. Draai: node --test test/marketing-campagnes.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const maak = () => { const db = { data: {} }; let n = 0; return { db, saves: () => n, c: require('../server/kern/marketing/campagnes')({ db, save: () => { n++; } }) }; };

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
  const l = c.campagneLijst('A');
  assert.deepEqual(l.campagnes.map((x) => [x.naam, x.boeking, x.reservering]), [['Najaar', 2, 1]]);
  assert.match(l.nietGemeten, /Wie boekte/);
  assert.equal(c.campagneLijst('B').campagnes[0].boeking, 0);
  assert.equal(JSON.stringify(db.data).includes('customer'), false);
});

test('4. lezen schrijft niets', () => {
  const { c, saves } = maak();
  c.campagneMaak('A', 'x', 'mall');
  const voor = saves();
  c.campagneLijst('A'); c.campagneLijst('B');
  assert.equal(saves(), voor);
  assert.deepEqual(c.campagneLijst('B').campagnes, []);
});

test('5. hooguit vijftig campagnes per zaak', () => {
  const { c } = maak();
  for (let i = 0; i < 50; i++) assert.equal(c.campagneMaak('A', 'c' + i, 'mall').ok, true);
  assert.equal(c.campagneMaak('A', 'een te veel', 'mall').status, 409);
  assert.equal(c.campagneMaak('B', 'andere zaak', 'mall').ok, true);
});
