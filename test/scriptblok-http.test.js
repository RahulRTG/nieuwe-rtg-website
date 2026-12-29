/* HET AFGESPLITSTE SCRIPTBLOK, OP DE ECHTE SERVER.

   Ruim honderdvijftig pagina's laden hun grote scriptblok als los bestand van
   /scriptblok.js (server/middleware/scriptafsplitsing.js). test/blokafsplitsing.test.js
   toetst die machine in het proces; hier staat de vraag die daar open blijft:
   krijgt een browser die de pagina ophaalt en het adres erin volgt, ook echt
   de code die in de bron staat? Gaat dat mis, dan doet geen knop het meer.

   Draai los: node --test test/scriptblok-http.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { startServer, stop } = require('./helper');

const PAGINA = '/apps/avond.html';
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-scriptblok-'));
let srv, base;
test.before(async () => { srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP } }); base = srv.base; });
test.after(() => { stop(srv && srv.child); fs.rmSync(TMP, { recursive: true, force: true }); });

test('de pagina verwijst naar haar scriptblok en de server levert precies die broncode', async () => {
  const html = await (await fetch(base + PAGINA)).text();
  const adres = (/<script\b[^>]*\bsrc="(\/scriptblok\.js\?[^"]+)"/.exec(html) || [])[1];
  assert.ok(adres, PAGINA + ' hoort haar grote scriptblok als los bestand te laden');
  const r = await fetch(base + adres.replace(/&amp;/g, '&'));
  assert.equal(r.status, 200);
  assert.match(r.headers.get('content-type'), /^application\/javascript/);
  assert.match(r.headers.get('cache-control'), /immutable/);
  const js = await r.text(), bron = fs.readFileSync(path.join(__dirname, '../public', PAGINA), 'utf8');
  assert.ok(js.length > 1000, 'er hoort code te komen, geen leeg antwoord');
  assert.ok(bron.includes(js), 'het blok hoort letterlijk in de bronpagina te staan');
  assert.ok(!html.includes(js), 'en niet ook nog in de uitgeleverde pagina, anders draait het twee keer');
});

test('een adres dat geen pagina heeft uitgegeven, levert niets', async () => {
  const f = Buffer.from(PAGINA).toString('base64url');
  assert.equal((await fetch(base + '/scriptblok.js')).status, 400, 'zonder pagina en nummer');
  assert.equal((await fetch(base + '/scriptblok.js?f=' + f + '&i=')).status, 400, 'een leeg nummer is niet het eerste blok');
  assert.equal((await fetch(base + '/scriptblok.js?f=' + f + '&i=499')).status, 404, 'een blok dat er niet is');
  const buiten = Buffer.from('/apps/../../server/server.html').toString('base64url');
  assert.equal((await fetch(base + '/scriptblok.js?f=' + buiten + '&i=0')).status, 400, 'buiten de webroot');
});
