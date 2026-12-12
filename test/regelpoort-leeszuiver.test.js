'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
function omgeving(w) {
  const routes = new Map(); let status, body;
  const s = { app: { post: (pad, fn) => routes.set(pad, fn) },
    werkPoort: () => ({ w, l: { id: 'L' }, rechten: ['geld', 'recht', 'besluit'] }),
    eigenVeld: (o, k) => Object.hasOwn(o, k) ? o[k] : null,
    basisEis: soort => soort === 'uitgave' ? ['geld.goedkeuren'] : [],
    bestuurOntbreekt: () => [],
    save: () => { throw Error('Onverwachte opslag'); } };
  Object.assign(s, require('../server/bedrijf/regels')(s));
  Object.assign(s, require('../server/bedrijf/regelpoort')(s));
  const res = { status(n) { status = n; return this; }, json(b) { body = b; return this; } };
  return (pad, b) => { status = 200; routes.get('/api/bedrijf/' + pad)({ body: b }, res); return { status, body }; };
}
test('ontbrekende keuringsobjecten maken geen collecties, onbekende soorten blijven gesloten', () => {
  const w = Object.freeze({}), roep = omgeving(w);
  for (const pad of ['keuring', 'keur']) {
    for (const soort of ['contract', 'uitgave', 'besluit'])
      assert.equal(roep(pad, { soort, id: 'ontbreekt' }).status, 404);
    for (const soort of ['constructor', 'toString', '__proto__', 'onbekend'])
      assert.equal(roep(pad, { soort, id: 'ontbreekt' }).status, 400);
  }
  assert.deepEqual(w, {});
});
test('keuring zonder regels blijft leeszuiver en behoudt de financiële basiseis', () => {
  const w = Object.freeze({ uitgaven: Object.freeze({ U: Object.freeze({ id: 'U', waardeCenten: 50001 }) }) });
  const uit = omgeving(w)('keuring', { soort: 'uitgave', id: 'U' });
  assert.equal(uit.status, 200);
  assert.deepEqual(uit.body.eist, ['geld.goedkeuren']);
  assert.deepEqual(uit.body.nietVanToepassing, []);
  assert.equal(w.regels, undefined);
});
test('ontbrekende scope toont uitsluitend regels van het geraadpleegde domein', () => {
  const w = { uitgaven: { U: { id: 'U', waardeCenten: 60000 } }, regels: {
    C: { id: 'C', soort: 'contract', bovenCenten: 50000, land: 'NL', eist: ['recht'] },
    U: { id: 'U', soort: 'uitgave', bovenCenten: 50000, land: 'NL', eist: ['recht'] }
  } };
  const voor = structuredClone(w), uit = omgeving(w)('keuring', { soort: 'uitgave', id: 'U' });
  assert.deepEqual(uit.body.nietVanToepassing.map(r => r.id), ['U']);
  assert.match(uit.body.nietVanToepassing[0].reden, /deze uitgave heeft geen land/);
  assert.deepEqual(w, voor);
});
