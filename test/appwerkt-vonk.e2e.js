'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { laadBrowser } = require('./browser');
const { geenBrowser } = require('./helper');
const { meet, meetRij, rijen } = require('../scripts/appwerkt');
const pw = laadBrowser();
test('APPWERKT bereikt Vonk met een afzonderlijk gekeurd volwassen proeflid',
  { skip: geenBrowser(pw), timeout: 240000 }, async () => {
    const ingang = rijen().find(r => r.functie === 'link:vonk');
    const uit = await meet([ingang]);
    const rij = uit.regels[0];
    assert.ok(rij.gevonden > 0, 'de Vonk-proefcontext bereikt de eigen bediening');
    assert.equal(rij.bewijzen.bedienbaar.status, 'BEWEZEN', rij.bewijzen.bedienbaar.reden);
    assert.equal(rij.geklikt, rij.gevonden);
    assert.equal(rij.proefcontext.synthetisch, true);
  });

test('een mislukte vereiste proefcontext valt niet terug op een ongeschikt basislid', async () => {
  const ingang = rijen().find(r => r.functie === 'link:vonk');
  const contexten = { 'link:vonk': null, lid: { newPage() { throw new Error('de verkeerde basiscontext werd gebruikt'); } } };
  const uit = await meetRij(ingang, 'http://127.0.0.1:1', contexten, ['lid']);
  assert.equal(uit.bewijzen.bereikbaar.status, 'NIET_GETEST');
  assert.equal(uit.bewijzen.bedienbaar.status, 'NIET_GETEST');
});
