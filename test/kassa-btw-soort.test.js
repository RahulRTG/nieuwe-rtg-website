/* EEN EIGEN ARTIKEL VAN DE KASSA HEEFT EEN EIGEN BTW-SOORT. Een glas wijn als sneltoets stond op
   het etenstarief, omdat de btw alleen op de menukaart keek. Factuur en boekhouding moeten bovendien
   hetzelfde zeggen: zij lezen allebei wat de bon draagt. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const T = require('../server/kern/fiscaal/tarief');
const { productVeld } = require('../server/kern/fiscaal/productcat');
const { bonregels } = require('../server/kern/kassa/bonregels');
const zaak = artikelen => ({ type: 'restaurant', settings: { land: 'NL' }, menu: [{ name: 'Flat white', cat: 'Koffie', station: 'bar' }], kassa: { artikelen },
  bezorg: { producten: [{ name: 'Fles rood', alcohol: true }, { name: 'Gember Bier', alcohol: false }, { name: 'Pak rijst' }] } });
const s = zaak([{ naam: 'Glas wijn' }, { naam: 'Bier 0,0%' }, { naam: 'Gemberport taart', soort: 'eten' }, { naam: 'Huisdrankje', soort: 'drank' },
  { naam: 'Spa', soort: 'fris' }, { naam: 'Kaas', soort: 'eten', perKg: true }, { naam: 'Wijn los', perKg: true }, { naam: 'Tosti' }]);

test('de keuze van de zaak wint, anders telt een alcoholwoord, en de rest volgt de zaak', () => {
  for (const [naam, cat] of [['Glas wijn', 'drank'], ['Bier 0,0%', undefined], ['Gemberport taart', 'eten'], ['Huisdrankje', 'drank'], ['Spa', 'fris'], ['Tosti', undefined],
    ['Kaas 0,75 kg', 'eten'], ['Wijn los 1,5 kg', 'drank'], ['Fles rood', 'drank'], ['Gember Bier', undefined], ['Pak rijst', undefined], ['Flat white', 'fris'], ['Onbekend', undefined]])
    assert.equal(productVeld(s, naam).btwCat, cat, naam);
  assert.deepEqual(productVeld(null, 'x'), {});
});

test('de factuur volgt de bon, ook als het artikel daarna van de kassa gaat', () => {
  const db = { capsVan: () => [] }, btw = require('../server/kern/facturatie/btw')({ db });
  const items = ['Glas wijn', 'Spa', 'Tosti'].map(name => ({ name, qty: 1, price: 10, ...productVeld(s, name) }));
  const regels = bonregels(items, 30);
  for (const nu of [s, zaak([])]) assert.deepEqual(btw.verwerkRegels(regels, 9, nu).regels.map(r => r.btw), [21, 9, 9]);
  assert.deepEqual(btw.verwerkRegels([{ omschrijving: 'Glas wijn', aantal: 1, stuk: 10 }], 9, s).regels.map(r => r.btw), [21], 'een losse factuur vindt het artikel op naam');
});

test('een bon van voor deze regel verschuift niet', () => {
  assert.equal(T.catVanItem(s, 'Glas wijn', 'eten', { name: 'Glas wijn' }), 'eten');
  assert.equal(T.catVanItem(s, 'Glas wijn', 'eten'), 'drank');
  assert.equal(T.catVanItem(s, 'Glas wijn', 'standaard'), 'standaard', 'een winkel zonder keuken houdt zijn eigen tarief');
});
