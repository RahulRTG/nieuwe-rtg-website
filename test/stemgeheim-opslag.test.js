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
const { afleidSleutel, signMet } = require('../server/accounts/kluis');
const { legErtussen, schud } = require('../server/lib/losvolgorde');
const maakOvergang = require('../server/opzet/stemgeheim-overgang');

const DAG = /^\d{4}-\d{2}-\d{2}T00:00:00\.000Z$/;
const AANTAL = 60;
const reeks = (n, f) => Array.from({ length: n }, (_, i) => f(i));
/* Dezelfde functies als op de server, met een sleutel van deze toets. */
const merk = (doel, tekst) => signMet(afleidSleutel('sleutel van deze toets', doel), tekst);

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
  maakOvergang({ db: { data }, merk, veeg: () => true, log: { info() {}, warn() {} }, ...hulp,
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
