'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const link = require('../public/shared/webrecept-link');
const { render } = require('../server/kern/webdomein-html');
const pad = '/apps/mijnmall.html?recept=vakman&zaak=BOUW#meer';
test('vakmanlink opent alleen de vaste domeiningang, zonder vrije URL of token', () => {
  assert.equal(link(pad), pad);
  for (const fout of ['javascript:alert(1)', '//voorbeeld.test' + pad, pad + '&token=geheim', '/api/annuleer', pad.replace('zaak=BOUW', 'zaak=BOUW&zaak=ANDER')]) assert.equal(link(fout), null);
  assert.equal(link(pad, 'https://app.voorbeeld.test'), 'https://app.voorbeeld.test' + pad);
  assert.equal(link(pad, 'http://app.voorbeeld.test'), null);
  assert.equal(link(pad, 'https://naam@voorbeeld.test'), null);
});
test('eigen domein verwijst naar de geconfigureerde RTG-app; onbekende app is geen schijnknop', () => {
  const site = { titel: 'Vakman', blokken: [{ type: 'knop', tekst: 'Bespreek uw klus', href: pad }] };
  assert.match(render(site, '', 'https://app.voorbeeld.test'), /<a class="b-knop" href="https:\/\/app.voorbeeld.test\/apps\/mijnmall.html/);
  assert.doesNotMatch(render(site, '', ''), /<a class="b-knop"/);
  assert.match(render(site, '', ''), /aanvragen via de RTG leden-app/);
});
