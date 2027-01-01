'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { laadBrowser } = require('./browser');
const { geenBrowser } = require('./helper');
const { meet, rijen } = require('../scripts/appwerkt');
const pw = laadBrowser();

test('APPWERKT start zijn echte navigatiemeter met een ingelezen proefkaart',
  { skip: geenBrowser(pw), timeout: 300000 }, async () => {
    const ingang = rijen().find(r => r.functie === 'link:navigatie');
    assert.ok(ingang);
    const resultaat = await meet([ingang]);
    assert.equal(resultaat.regels.length, 1);
    const rij = resultaat.regels[0];
    assert.ok(rij.gevonden > 0, 'de echte navigatiebediening is gevonden');
    assert.equal(rij.bewijzen.bedienbaar.status, 'BEWEZEN',
      'het vooraf beschikbare proefkaartpakket moet door de echte server zijn ingelezen: ' +
      rij.bewijzen.bedienbaar.reden);
    assert.equal(rij.geklikt, rij.gevonden, 'alle gevonden navigatiebediening is aangetikt');
  });
