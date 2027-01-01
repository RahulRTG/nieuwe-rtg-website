'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { laadBrowser } = require('./browser');
const { geenBrowser } = require('./helper');
const { meet, rijen } = require('../scripts/appwerkt');
const pw = laadBrowser();
test('APPWERKT meet Buurtruil en Geven in een expliciet synthetische geopende Foundation-wereld',
  { skip: geenBrowser(pw), timeout: 240000 }, async () => {
    const ingangen = rijen().filter(r => ['link:buurtruil','link:geven'].includes(r.functie));
    assert.equal(ingangen.length, 2);
    const uit = await meet(ingangen);
    for (const rij of uit.regels) {
      assert.ok(rij.gevonden > 0, 'de synthetische Foundation-wereld opent de eigen bediening: ' + rij.functie);
      assert.equal(rij.bewijzen.bedienbaar.status, 'BEWEZEN', rij.functie + ': ' + rij.bewijzen.bedienbaar.reden);
      assert.equal(rij.geklikt, rij.gevonden);
    }
    assert.equal(uit.foundationProefwereld.synthetisch, true);
    assert.match(uit.foundationProefwereld.grens, /geen productie/);
  });
