'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
test('iedere snelle actie van de server heeft een bestaande schermingang; onbekende routes blijven dicht', () => {
  let route, response;
  const rechten = ['project', 'kennis', 'klant', 'service', 'bouw', 'mens', 'geld', 'recht', 'besluit', 'it'];
  const g = { rechten, l: { naam: 'Test' }, w: { code: 'WTEST', naam: 'Test', leden: {} } };
  require('../server/bedrijf/start')({ app: { post: (pad, fn) => { route = fn; } },
    werkPoort: () => g, dag: () => '2026-12-08', rollenVan: () => [] });
  route({}, { json: body => { response = body; } });
  const window = { RTGWerk: { esc: String, poort: () => false }, RTGWerkModules: { MODULES: {} } };
  const context = vm.createContext({ window, document: {} });
  for (const naam of ['actieregister', 'acties', 'uitgaven', 'startacties'])
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../public/apps/werk/' + naam + '.js'), 'utf8'), context);
  assert.equal(response.snelleActies.length, 10);
  for (const actie of response.snelleActies)
    assert.ok(window.RTGWerkStartActies.vind(actie.pad), actie.naam + ' heeft geen echte ingang');
  assert.equal(window.RTGWerkStartActies.vind('/api/bedrijf/onbekend'), null);
  assert.equal(window.RTGWerkStartActies.vind('https://extern.example/taak/maak'), null);
  assert.equal(window.RTGWerkStartActies.open('/api/bedrijf/taak/maak'), false, 'uitgelogd opent geen formulier');
  g.alleenLezen = true; route({}, { json: body => { response = body; } });
  assert.equal(response.snelleActies.length, 0);
  g.alleenLezen = false; g.rechten = ['project']; route({}, { json: body => { response = body; } });
  assert.deepEqual(response.snelleActies.map(a => a.naam), ['Nieuwe taak']);
});
