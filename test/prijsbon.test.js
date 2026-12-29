/* DE BON ACHTER EEN PRIJSMELDING, en wat er van een melding blijft na het wissen.
   De eigenlijke bewering: wat er betaald is komt van de bon, en een prijs op de
   kaart kan hier alleen omlaag. Draai: node --test test/prijsbon.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const maakBon = require('../server/kern/commercie/prijsbon');
const { maakPrijsmeldingen } = require('../server/kern/commercie/prijsmelding');

const ORDERS = [
  { ref: 'O1', supplierCode: 'Z', customerKey: 'user-7', paid: true, items: [{ id: 'a', name: 'Soep', qty: 2, price: 10 }, { id: 'b', name: 'Vis', qty: 1, price: 20 }], regieKorting: 4 },
  { ref: 'O2', supplierCode: 'Z', customerKey: 'user-7', paid: true, refunded: true, items: [{ id: 'a', name: 'Soep', qty: 1, price: 10 }] },
  { ref: 'O3', supplierCode: 'Z', customerKey: 'user-7', paid: false, items: [{ id: 'a', name: 'Soep', qty: 1, price: 10 }] },
  { ref: 'O4', supplierCode: 'Z', customerTier: 'rtg', paid: true, items: [{ id: 'a', name: 'Soep', qty: 1, price: 10 }] }
];
const BOEKINGEN = [{ ref: 'B1', supplierCode: 'Z', customerKey: 'user-7', paid: true, price: 95, regieKorting: 5, service: { name: 'Massage' } }];
const zoek = (rij) => (ref) => rij.find((x) => x.ref === ref) || null;
const bon = maakBon({ orderMetRef: zoek(ORDERS), boekingMetRef: zoek(BOEKINGEN) });

test('het betaalde bedrag komt van de bon, met de korting eraf', () => {
  const p = bon.post('user-7', { ref: 'O1', itemId: 'a' });
  assert.deepEqual(p, { ref: 'O1', supplierCode: 'Z', itemId: 'a', naam: 'Soep', aantal: 2, betaaldCenten: 1800 });
  assert.equal(bon.post('user-7', { ref: 'B1' }).betaaldCenten, 9000);
  assert.equal(bon.post('user-7', { ref: 'B1' }).naam, 'Massage');
  assert.equal(bon.post('rtg', { ref: 'O4' }).itemId, 'a', 'een product op de bon: dat is het dan');
});

test('een vreemde, onbetaalde of teruggestorte bon geeft geen recht', () => {
  for (const [key, vraag, status] of [['user-70', { ref: 'O1', itemId: 'a' }, 404], [null, { ref: 'O1', itemId: 'a' }, 404],
    ['user-7', {}, 404], ['user-7', { ref: 'O2', itemId: 'a' }, 409], ['user-7', { ref: 'O3', itemId: 'a' }, 409],
    ['user-7', { ref: 'O1' }, 400], ['user-7', { ref: 'O1', itemId: 'x' }, 400]])
    assert.equal(bon.post(key, vraag).status, status, JSON.stringify([key, vraag]));
  assert.equal(bon.teruggestort('O2'), true);
  assert.equal(bon.teruggestort('O1'), false);
  assert.equal(bon.teruggestort(null), false);
});

test('erkennen verlaagt de prijs op de kaart en verhoogt hem nooit', () => {
  const zaak = { menu: [{ id: 'a', publiekePrijs: 12, price: 10 }] };
  assert.equal(bon.pasPrijsAan(zaak, 'a', 1500), false);
  assert.deepEqual(zaak.menu[0], { id: 'a', publiekePrijs: 12, price: 10 });
  assert.equal(bon.pasPrijsAan(zaak, 'a', 1100), true);
  assert.deepEqual(zaak.menu[0], { id: 'a', publiekePrijs: 11, price: 10 }, 'de ledenprijs was al lager');
  assert.equal(bon.pasPrijsAan(zaak, 'a', 900), true);
  assert.deepEqual(zaak.menu[0], { id: 'a', publiekePrijs: 9, price: 9 });
  for (const [z, id, c] of [[zaak, 'weg', 100], [zaak, null, 100], [zaak, 'a', 0], [null, 'a', 100]]) assert.equal(bon.pasPrijsAan(z, id, c), false);
});

test('wissen: een geboekt bedrag blijft zonder persoon, de rest gaat weg', () => {
  const db = { data: {} };
  const p = maakPrijsmeldingen({ db, save() {}, nu: () => 1000 });
  assert.equal(p.vergeet('user-7', 'Anemoon'), 0);
  const meld = (key, codenaam, itemId) => p.meld({ key, codenaam, supplierCode: 'Z', omschrijving: 'Soep', ref: 'O1', itemId, betaaldCenten: 500, gezienCenten: 300, bewijs: 'aan de deur' });
  const geboekt = meld('user-7', 'Anemoon', 'a').melding.id;
  p.vind(geboekt).boekingRef = 'boek-1';
  assert.equal(meld('user-7', 'Anemoon', 'a').status, 409, 'een product op een bon telt een keer');
  meld('user-7', 'Anemoon', 'b');
  const ander = meld('user-70', 'Anemoon', 'c').melding.id;
  assert.equal(p.vergeet('user-7', 'Anemoon'), 2);
  assert.deepEqual(db.data.prijsmeldingen.map((m) => m.id).sort(), [geboekt, ander].sort());
  const over = p.vind(geboekt);
  assert.deepEqual([over.key, over.codenaam, over.bewijs, over.ref, over.verschilCenten], [null, null, null, null, 200]);
  assert.equal(p.vind(ander).bewijs, 'aan de deur');
});
