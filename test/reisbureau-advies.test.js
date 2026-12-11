'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const maakAdvies = require('../server/kern/reisbureau-advies');

const catalogus = [
  { id: 'gstaad', bestemming: 'Gstaad', titel: 'Weekend met vrienden', prijs: 100 },
  { id: 'rome', bestemming: 'Rome', titel: 'Stadsreis', prijs: 120 },
  { id: 'romeins', bestemming: 'Lissabon', titel: 'Rome met vrienden: Romeinse geschiedenis', prijs: 90 }
];

test('een expliciete bestemming wint van trefwoorden in een andere reis', async () => {
  const kern = maakAdvies({ reizen: () => structuredClone(catalogus) });
  const r = await kern.advies('weekend met vrienden', { bestemming: ' rOmE ', personen: 3, budget: 360 });
  assert.equal(r.reis.id, 'rome');
  assert.equal(r.totaal, 360);
  assert.deepEqual(r.uitgesloten.map(x => x.id), ['gstaad', 'romeins']);
  assert.equal(r.geboekt, false);
  assert.equal(r.ai, false);
  assert.equal(r.bron, 'regel');
  assert.deepEqual(r.nietGetoetst, ['beschikbaarheid', 'reisduur', 'vertrekdatum', 'bijkomende kosten']);
  assert.equal((await kern.advies('weekend', { bestemming: 'Rome', personen: 3, budget: 359.99 })).reis, null);
});

test('ontbrekende of verdwenen bestemming geeft geen andere stad terug', async () => {
  let reizen = structuredClone(catalogus);
  const kern = maakAdvies({ reizen: () => reizen });
  assert.equal((await kern.advies('weekend', { bestemming: 'Rome' })).reis.id, 'rome');
  reizen = reizen.filter(r => r.id !== 'rome');
  const r = await kern.advies('een weekend Rome met vrienden', { bestemming: 'Rome' });
  assert.equal(r.reis, null);
  assert.match(r.reden, /Geen reis naar Rome/);
  assert.equal(r.voorwaarden.bestemming, 'Rome');
  assert.equal(r.geboekt, false);
  assert.ok(r.nietGetoetst.includes('beschikbaarheid'));
  assert.equal((await kern.advies('weekend', { bestemming: 'Gsta' })).reis, null, 'geen deelnaam als bestemmingsbewijs');
});

test('bestemmingsvergelijking bewaart accenten en leest alleen de bestemmingsbron', async () => {
  const reizen = [{ id: 'een', bestemming: 'São Paulo', titel: 'Mexico', prijs: 1 }];
  const kern = maakAdvies({ reizen: () => reizen });
  assert.equal((await kern.advies('stad', { bestemming: 'Sa\u0303o   Paulo' })).reis.id, 'een');
  assert.equal((await kern.advies('stad', { bestemming: 'Sao Paulo' })).reis, null);
  assert.equal((await kern.advies('stad', { bestemming: 'Mexico' })).reis, null);
  assert.deepEqual(reizen, [{ id: 'een', bestemming: 'São Paulo', titel: 'Mexico', prijs: 1 }]);
});

test('ongeldige bestemming wordt geweigerd in plaats van genegeerd', async () => {
  const kern = maakAdvies({ reizen: () => catalogus });
  for (const bestemming of [null, 7, {}, [], '', '   ', '<Rome>', 'Rome\n', 'R'.repeat(61)])
    assert.equal((await kern.advies('weekend', { bestemming })).status, 400, JSON.stringify(bestemming));
  assert.equal((await kern.advies('weekend', { bestemming: 'Rome', beschikbaar: true })).status, 400);
});

test('voorkeurstaal alleen bewijst geen bestemming of beschikbaarheid', async () => {
  const kern = maakAdvies({ reizen: () => catalogus });
  const r = await kern.advies('een weekend Rome met vrienden');
  assert.equal(r.voorwaarden.bestemming, null);
  assert.ok(r.nietGetoetst.includes('bestemming'));
  assert.ok(r.nietGetoetst.includes('beschikbaarheid'));
  assert.equal(r.geboekt, false);
  assert.doesNotMatch(r.reden, /beschikbaar/);
});
