/* Een Salon-post die is weggehaald, verborgen of gearchiveerd, staat ook niet meer als
   beeld op de openbare site. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { salonPromoFotos } = require('../server/kern/salonpromo');

const post = (naam, extra) => Object.assign({ partner: true, author: naam, photo: '/media/' + naam + '.jpg' }, extra);
const bronnen = posts => salonPromoFotos({ data: { posts } }).map(f => f.src);

test('een gewone partnerpost levert het beeld', () => {
  assert.ok(bronnen([post('blijft')]).includes('/media/blijft.jpg'));
});
for (const veld of ['weg', 'verborgen', 'archief']) {
  test('een post met "' + veld + '" levert geen beeld meer', () => {
    const uit = bronnen([post('oud', { [veld]: true }), post('blijft')]);
    assert.ok(!uit.includes('/media/oud.jpg'));
    assert.ok(uit.includes('/media/blijft.jpg'));
  });
}
