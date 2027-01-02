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

for (const [afwijzen, bevestigen] of [['Niet opzeggen', 'Opzeggen per einddatum'], ['Opzegging laten staan', 'Ja, ik blijf lid']])
test('APPWERKT bedient de afwijzende keuze ' + afwijzen + ' voor de bevestiging', { skip: geenBrowser(pw) }, async () => {
  const html = '<!doctype html><html data-ds="1"><body data-ds-ready="true"><main>' +
    '<button id="open" type="button" aria-controls="keuze" onclick="document.getElementById(\'keuze\').hidden=false">Opzegvoorbeeld</button>' +
    '<section id="keuze" hidden><button id="bevestig" type="button" onclick="document.getElementById(\'keuze\').hidden=true">' + bevestigen + '</button>' +
    '<button id="laat" type="button" onclick="document.getElementById(\'keuze\').hidden=true">' + afwijzen + '</button></section>' +
    '</main></body></html>';
  const srv = http.createServer((req, res) => {
    res.setHeader('content-type', 'text/html'); res.end(html);
  });
  await new Promise(resolve => srv.listen(0, '127.0.0.1', resolve));
  let browser;
  try {
    browser = await pw.chromium.launch(browserOpties(pw));
    const ctx = await browser.newContext();
    const r = await bedien(ctx, 'http://127.0.0.1:' + srv.address().port, '/apps/keuze.html');
    assert.equal(r.gevonden, 3);
    assert.equal(r.geklikt, 3, 'beide keuzes blijven in de noemer en worden werkelijk aangetikt');
    assert.deepEqual(r.aangeraakt, ['Opzegvoorbeeld', afwijzen, bevestigen],
      'de afwijzende keuze gaat voor de onomkeerbare bevestiging');
    await ctx.close();
  } finally {
    if (browser) await browser.close();
    await new Promise(resolve => srv.close(resolve));
  }
});

test('APPWERKT bedient Terug voor een expliciete Ja-bevestiging', { skip: geenBrowser(pw) }, async () => {
  const html = '<!doctype html><html data-ds="1"><body data-ds-ready="true"><main>' +
    '<button id="open" type="button" aria-controls="keuze" onclick="document.getElementById(\'keuze\').hidden=false">Giftvoorbeeld</button>' +
    '<section id="keuze" hidden><button id="bevestig" type="button" onclick="document.getElementById(\'keuze\').hidden=true">Ja, geef dit bedrag</button>' +
    '<button id="laat" type="button" onclick="document.getElementById(\'keuze\').hidden=true">Terug</button></section>' +
    '</main></body></html>';
  const srv = http.createServer((req, res) => {
    res.setHeader('content-type', 'text/html'); res.end(html);
  });
  await new Promise(resolve => srv.listen(0, '127.0.0.1', resolve));
  let browser;
  try {
    browser = await pw.chromium.launch(browserOpties(pw));
    const ctx = await browser.newContext();
    const r = await bedien(ctx, 'http://127.0.0.1:' + srv.address().port, '/apps/keuze.html');
    assert.equal(r.gevonden, 3);
    assert.equal(r.geklikt, 3, 'beide keuzes blijven in de noemer en worden werkelijk aangetikt');
    assert.deepEqual(r.aangeraakt, ['Giftvoorbeeld', 'Terug', 'Ja, geef dit bedrag'],
      'de terugweg gaat voor de expliciete Ja-bevestiging');
    await ctx.close();
  } finally {
    if (browser) await browser.close();
    await new Promise(resolve => srv.close(resolve));
  }
});
