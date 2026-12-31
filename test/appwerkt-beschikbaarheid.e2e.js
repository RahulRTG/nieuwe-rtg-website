'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { browserOpties, geenBrowser } = require('./helper');
const { laadBrowser } = require('./browser');
const { bedien } = require('../scripts/appwerkt');
const pw = laadBrowser();
async function proef(inhoud) {
  const geraakt = [];
  const srv = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://fixture.invalid');
    if (url.pathname === '/geraakt') {
      geraakt.push(url.searchParams.get('naam')); res.end('ok'); return;
    }
    res.setHeader('content-type', 'text/html');
    res.end('<!doctype html><html data-ds="1"><body data-ds-ready="true"><main>' + inhoud + '</main></body></html>');
  });
  await new Promise(resolve => srv.listen(0, '127.0.0.1', resolve));
  let browser;
  try {
    browser = await pw.chromium.launch(browserOpties(pw));
    const ctx = await browser.newContext();
    const uit = await bedien(ctx, 'http://127.0.0.1:' + srv.address().port, '/apps/beschikbaarheid.html');
    await ctx.close();
    return { uit, geraakt };
  } finally {
    if (browser) await browser.close();
    await new Promise(resolve => srv.close(resolve));
  }
}
test('APPWERKT telt aria-disabled zoals native disabled en bedient de beschikbare actie', { skip: geenBrowser(pw) }, async () => {
  const { uit, geraakt } = await proef(
    '<button aria-disabled="true" onclick="fetch(\'/geraakt?naam=gesloten\')">Gesloten pas</button>' +
    '<button disabled onclick="fetch(\'/geraakt?naam=native\')">Native gesloten</button>' +
    '<button onclick="fetch(\'/geraakt?naam=beschikbaar\')">Beschikbare actie</button>');
  assert.equal(uit.gevonden, 1, 'semantisch gesloten bediening geldt niet als beschikbare actie');
  assert.equal(uit.geklikt, 1);
  assert.deepEqual(uit.nietKlikbaar, []);
  assert.deepEqual(geraakt, ['beschikbaar'], 'gesloten handelingen zijn niet geforceerd');
});
test('APPWERKT neemt later beschikbare bediening alsnog op en klikt haar werkelijk', { skip: geenBrowser(pw) }, async () => {
  const { uit, geraakt } = await proef(
    '<button id="vervolg" aria-disabled="true" onclick="fetch(\'/geraakt?naam=vervolg\')">Vervolgactie</button>' +
    '<button onclick="document.getElementById(\'vervolg\').setAttribute(\'aria-disabled\',\'false\');fetch(\'/geraakt?naam=open\')">Maak beschikbaar</button>');
  assert.equal(uit.gevonden, 2, 'later beschikbare bediening blijft in de noemer');
  assert.equal(uit.geklikt, 2, 'later beschikbare bediening wordt echt aangetikt');
  assert.deepEqual(uit.nietKlikbaar, []);
  assert.deepEqual(geraakt, ['open', 'vervolg']);
});
