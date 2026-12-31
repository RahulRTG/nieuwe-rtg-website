'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { browserOpties, geenBrowser } = require('./helper');
const { laadBrowser } = require('./browser');
const { bedien } = require('../scripts/appwerkt');
const pw = laadBrowser();

test('APPWERKT bedient zichtbaar formuliervervolg voordat andere navigatie het verbergt', { skip: geenBrowser(pw) }, async () => {
  const html = '<!doctype html><html><body><main>' +
    '<button id="open" type="button" data-rtg-adaptive-control="app" aria-controls="formulier" onclick="document.getElementById(\'formulier\').hidden=false">Nieuw doel</button>' +
    '<button id="meer" type="button" data-rtg-adaptive-control="app" data-tab="meer" onclick="document.getElementById(\'formulier\').hidden=true">Meer</button>' +
    '<form id="formulier" hidden><button type="button" id="vervolg">Vervolg toetsen</button></form>' +
    '</main></body></html>';
  const srv = http.createServer((req, res) => {
    res.setHeader('content-type', 'text/html'); res.end(html);
  });
  await new Promise(resolve => srv.listen(0, '127.0.0.1', resolve));
  let browser;
  try {
    browser = await pw.chromium.launch(browserOpties(pw));
    const ctx = await browser.newContext();
    const r = await bedien(ctx, 'http://127.0.0.1:' + srv.address().port, '/apps/formulier.html');
    assert.equal(r.gevonden, 3, 'opener, vervolg en andere navigatie blijven in de noemer');
    assert.equal(r.geklikt, 3, 'alle drie worden werkelijk bediend');
    assert.deepEqual(r.aangeraakt, ['Nieuw doel', 'Vervolg toetsen', 'Meer'],
      'werk eerst het geopende formulier af voordat navigatie het verbergt');
    await ctx.close();
  } finally {
    if (browser) await browser.close();
    await new Promise(resolve => srv.close(resolve));
  }
});
