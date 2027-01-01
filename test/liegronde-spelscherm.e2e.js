'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { laadBrowser } = require('./browser');
const { geenBrowser } = require('./helper');
const { meet } = require('../scripts/liegronde');
const { rijen } = require('../scripts/appwerkt');
const pw = laadBrowser();
test('de liegronde bereikt het echte gedeelde scherm en liegt zijn functionele antwoord leeg',
 {skip:geenBrowser(pw),timeout:120000},async()=>{
  const rij=rijen().find(r=>r.functie==='link:spelavond');
  const uit=await meet([rij]);
  assert.equal(uit.regels.length,1);
  const gemeten=uit.regels[0];
  assert.ok(gemeten.gelogen>0,'de proef bereikt het functionele antwoord achter de schermdeur');
  assert.equal(gemeten.status,'BEWEZEN',gemeten.reden);
  assert.equal(gemeten.proefcontext.synthetisch,true);
  assert.deepEqual(gemeten.klachten,[]);
  assert.ok(!JSON.stringify(uit).includes('SCREEN.'),'de schermsessie blijft buiten het meetrapport');
 });
