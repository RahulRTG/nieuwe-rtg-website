'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { lokaal, tabel, verwijderHtmlCommentaar } = require('../scripts/premium-inventaris');
const { selectie } = require('../scripts/lib/schermbronnen');
const root = path.resolve(__dirname, '..');
test('lokale assets volgen de webroot en relatieve bron; externe assets blijven buiten', () => {
  assert.equal(lokaal('/ds/rtg-ds.css?v=1', 'public/apps/app.html'), 'public/ds/rtg-ds.css');
  assert.equal(lokaal('./public/site/start/start.js', 'index.html'), 'public/site/start/start.js');
  assert.equal(lokaal('../shared/a.js', 'public/apps/a.html'), 'public/shared/a.js');
  assert.equal(lokaal('https://example.com/a.js', 'index.html'), null);
  assert.equal(lokaal('#paneel', 'index.html'), null);
});
test('rapporttabel houdt celgrenzen intact', () => {
  assert.match(tabel(['A'], [['x|y\nz']]), /x\\\|y z/);
});
test('rapporttabel escaped backslashes voordat markdown-tekens worden beschermd', () => {
  assert.match(tabel(['A'], [['x\\y|z']]), /x\\\\y\\\|z/);
});
test('HTML-commentaar wordt volledig verwijderd zonder opnieuw ontstane commentaaropeners', () => {
  assert.equal(verwijderHtmlCommentaar('a<!-- eerste -->b<!-- tweede -->c'), 'abc');
  assert.equal(verwijderHtmlCommentaar('a<!-- <!-- genest -->b'), 'ab');
  assert.equal(verwijderHtmlCommentaar('a<!-- onaf'), 'a');
});
test('gegenereerde inventaris bevat elke niet-genegeerde HTML-bron precies eenmaal', () => {
  const r = JSON.parse(fs.readFileSync(path.join(root, 'docs/rtg-premium-inventaris.json')));
  const files = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { cwd: root, encoding: 'utf8' }).split('\0');
  const html = [...new Set(files.filter(f => /\.html$/i.test(f) && fs.existsSync(path.join(root, f))))].sort();
  assert.deepEqual(r.paginas.map(x => x.bestand).sort(), html);
  assert.equal(new Set(r.manifest.map(x => x.bestand)).size, r.manifest.length);
  const bronnen = selectie('html-bronnen', root);
  assert.equal(r.broninventaris.bron, 'scripts/lib/schermbronnen.js');
  assert.equal(r.broninventaris.geselecteerd, bronnen.documenten.length);
  for (const bron of bronnen.documenten) {
    const pagina = r.paginas.find(x => x.bestand === bron.bron);
    assert.ok(pagina, bron.bron + ' mag niet uit het premiumonderzoek verdwijnen');
    assert.equal(pagina.schermId, bron.id);
    assert.equal(pagina.url, bron.route);
  }
  assert.equal(r.paginas.find(x => x.bestand === 'explore/index.html').url, '/explore/');
  assert.deepEqual(r.broninventaris.overigeHtml.map(x => x.bron).sort(),
    html.filter(f => !bronnen.documenten.some(x => x.bron === f)));
  assert.ok(r.broninventaris.overigeHtml.every(x => x.reden));
  for (const bestand of html.filter(f => f.startsWith('storeapps/'))) {
    const pagina = r.paginas.find(x => x.bestand === bestand);
    const bron = r.broninventaris.overigeHtml.find(x => x.bron === bestand);
    assert.equal(bron.soort, 'isolated-app-package', 'een eigen appbundel is productscope, geen fixture');
    assert.equal(pagina.groep, 'Geïsoleerde apppakketten');
    assert.match(pagina.behandeling, /sandbox/);
    assert.doesNotMatch(pagina.behandeling, /Migreren naar bestaande DS-compositie/);
    assert.equal(pagina.url, null, 'een pakket krijgt geen verzonnen RTG-webroute');
  }
  assert.ok(r.router.routes.some(x => x.pad === '/'));
  assert.equal(r.router.aantal, r.router.routes.length);
  assert.equal(r.telling.dsGemigreerd, r.paginas.filter(x => x.volledigDs).length);
  const hotels = r.paginas.find(x => x.bestand === 'public/apps/hotels.html');
  assert.deepEqual(hotels.schermtypen, ['collectie']);
  assert.equal(hotels.wereld, 'travel');
  assert.ok(r.paginas.every(x => x.bewijs.actueelDoorlopen === false));
});
