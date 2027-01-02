/* HET PRODUCT BEPAALT DE BTW EN NIET DE BAR. Nederland kent 9% voor eten en dranken zonder
   alcohol en 21% voor alcohol; landen met een tarief voor alle dranken merken er niets van. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const T = require('../server/kern/fiscaal/tarief');
const { productCat } = require('../server/kern/fiscaal/productcat');
const bar = (cat, name, meer) => ({ cat, name, desc: '', station: 'bar', alcohol: true, ...meer });
const zaak = (land, menu) => ({ type: 'restaurant', settings: { land }, menu });

test('koffie, water en hapjes van de bar zijn geen alcohol; twijfel blijft op het hoge tarief', () => {
  for (const [m, cat] of [
    [bar('Koffie', 'Flat white'), 'fris'], [bar('Frisdranken', 'Cola'), 'fris'], [bar('Dranken', 'Virgin Colada', { alcohol: false }), 'fris'],
    [bar('Koffie', 'Irish coffee'), 'drank'], [bar('Koffie', 'Koffie speciaal', { desc: 'Met amaretto.' }), 'drank'],
    [bar('Thee', 'Long Island iced tea'), 'drank'], [bar('Dranken', 'Huisdrank'), 'drank'], [bar('Cocktails', 'Mojito'), 'drank'],
    [bar('Tapas', 'Patatas bravas'), 'eten'], [{ cat: 'Soep', name: 'Ramen', station: 'keuken' }, 'eten']])
    assert.equal(productCat(m), cat, m.cat + ' / ' + m.name);
});

test('per land: NL en FR kennen een eigen tarief zonder alcohol, BE, DE en ES niet', () => {
  for (const [land, fris, drank] of [['NL', 9, 21], ['FR', 10, 20], ['BE', 21, 21], ['ES', 10, 10]]) {
    assert.equal(T.tariefVan(zaak(land), 'fris'), fris, land + ' fris');
    assert.equal(T.tariefVan(zaak(land), 'drank'), drank, land + ' drank');
  }
  assert.equal(T.tariefVan(zaak('DE'), 'fris'), T.tariefVan(zaak('DE'), 'drank'));
});

test('een verkochte regel houdt zijn eigen soort; wat al verkocht was verschuift niet', () => {
  const s = zaak('NL', [bar('Koffie', 'Flat white')]);
  assert.equal(T.catVanItem(s, 'Flat white', 'eten'), 'fris', 'een nieuwe factuur volgt het product');
  assert.equal(T.catVanItem(s, 'Flat white', 'eten', { station: 'bar', btwCat: 'fris' }), 'fris');
  assert.equal(T.catVanItem(s, 'Flat white', 'eten', { station: 'bar' }), 'drank', 'een bon van voor deze regel blijft staan');
  assert.equal(T.catVanItem(s, 'Flat white', 'eten', { name: 'Flat white' }), 'drank');
  assert.equal(T.catVanItem({ ...s, menu: [] }, 'Flat white', 'eten', { station: 'bar', btwCat: 'fris' }), 'fris', 'ook als het van de kaart is');
  assert.equal(T.catVanItem(s, 'Flat white', 'jet', { btwCat: 'fris' }), 'jet');
});

test('logies in Nederland: 9% tot en met 2025, 21% vanaf 2026', () => {
  const LANDEN = JSON.parse(JSON.stringify(require('../server/kern/fiscaal/landen').LANDEN));
  const { regelwacht } = require('../server/kern/fiscaal/regelwacht')({ db: { data: {} }, save() {}, LANDEN, peiljaar: 2025, nu: () => '2026-09-14T09:00:00.000Z' });
  regelwacht.laadMeegeleverd();
  const op = dag => regelwacht.jaargangen.tariefOp('NL', 'logies', dag);
  assert.deepEqual([op('2025-12-31'), op('2026-01-01')], [9, 21]);
  assert.equal(regelwacht.jaargangen.tariefOp('NL', 'eten', '2026-06-01'), 9);
});
