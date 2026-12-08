'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const { inventaris, selectie } = require('../scripts/lib/schermbronnen');
const root = path.join(__dirname, '..');

test('iedere bron blijft benoemd, ook buiten de appmap en in een kleiner deelbereik', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-schermbronnen-'));
  try {
    for (const bron of ['index.html','explore/index.html','public/apps/nieuw.html','public/site/404.html','public/ds/voorbeeld.html','public/dist/kopie.html']) {
      fs.mkdirSync(path.dirname(path.join(tmp, bron)), { recursive: true });
      fs.writeFileSync(path.join(tmp, bron), '<!doctype html>');
    }
    const all = inventaris(tmp), apps = selectie('app-documenten', tmp);
    assert.equal(all.documenten.length, 5);
    assert.deepEqual(all.documenten.map(x=>x.route).sort(), ['/', '/apps/nieuw.html', '/ds/voorbeeld.html', '/explore/', '/site/404.html']);
    assert.equal(apps.documenten.length, 1);
    assert.equal(apps.verantwoording.totaal, 5);
    assert.equal(apps.verantwoording.nietGeselecteerd.length, 4);
    assert.ok(apps.verantwoording.nietGeselecteerd.every(x=>x.id&&x.bron&&x.reden));
    assert.deepEqual(all.bronuitsluitingen, [{ bron: 'public/dist', reden: 'gegenereerde buildkopie, geen bron' }]);
    const id = apps.documenten[0].id;
    fs.writeFileSync(path.join(tmp, 'public/apps/tweede.html'), 'nieuw');
    assert.equal(selectie('app-documenten', tmp).verantwoording.totaal, 6);
    assert.equal(selectie('app-documenten', tmp).documenten.find(x=>x.route==='/apps/nieuw.html').id, id);
    assert.throws(()=>selectie('alleen-wat-groen-is', tmp), /Onbekend schermbereik/);
    fs.symlinkSync(path.join(tmp, 'public/apps'), path.join(tmp, 'public/kring'));
    assert.throws(()=>inventaris(tmp), /symlink/);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('de bestaande vier consumenten gebruiken dezelfde fysieke bron en verklaarde deelbereiken', () => {
  const all = selectie('html-bronnen', root), apps = selectie('app-documenten', root), interfaces = selectie('app-interfaces', root);
  const routes = s => s.documenten.map(x=>x.route).sort();
  assert.deepEqual(require('../scripts/schermen').alleSchermen(), routes(apps));
  assert.deepEqual(require('../scripts/lib/experience/subjects').screenInventory(root).map(x=>x.route).sort(), routes(apps));
  assert.deepEqual(require('../scripts/lib/experience/compiler').inventory(root).map(x=>x.route).sort(), routes(interfaces));
  const ds = require('../scripts/ontwerpsysteem').meet();
  assert.deepEqual(Object.keys(ds.paginas).sort(), all.documenten.map(x=>x.bron).sort());
  assert.deepEqual(ds.broninventaris, all.verantwoording);
  for (const s of [all, apps, interfaces]) {
    assert.equal(s.verantwoording.totaal, all.documenten.length);
    const ids = s.documenten.map(x=>x.id).concat(s.verantwoording.nietGeselecteerd.map(x=>x.id));
    assert.equal(ids.length, all.documenten.length);
    assert.equal(new Set(ids).size, ids.length);
  }
});
