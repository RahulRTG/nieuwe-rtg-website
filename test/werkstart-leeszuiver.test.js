'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const crypto = require('node:crypto');
const maakBedrijf = require('../server/bedrijf');
const { RECHTEN } = require('../server/bedrijf/rollen-register');

// Alle echte startbronnen samen: een gegooide schrijffout mag ook niet door
// startBeeld als een onbeschikbare bron worden verstopt.
function bewaak(waarde, pogingen, pad = 'werkruimte', cache = new WeakMap()) {
  if (!waarde || typeof waarde !== 'object') return waarde;
  if (cache.has(waarde)) return cache.get(waarde);
  const stop = (_, veld) => { pogingen.push(pad + '.' + String(veld)); throw Error('Leesbron schrijft'); };
  const proxy = new Proxy(waarde, {
    get: (o, k) => bewaak(o[k], pogingen, pad + '.' + String(k), cache),
    set: stop, deleteProperty: stop, defineProperty: stop
  });
  cache.set(waarde, proxy); return proxy;
}
function stand() {
  const routes = new Map();
  const kern = { app: { use() {}, post: (pad, fn) => routes.set(pad, fn) },
    db: { data: {} }, crypto, schoon: (v, n) => String(v || '').trim().slice(0, n),
    save: () => { throw Error('Startbron vraagt opslag'); } };
  kern.bedrijf = maakBedrijf(kern);
  return kern.bedrijf;
}
test('een lege uitgavenlijst creëert geen financiële administratie', () => {
  const routes = new Map(), origineel = {}, pogingen = [];
  const w = bewaak(origineel, pogingen);
  require('../server/bedrijf/uitgave')({ app: { post: (pad, fn) => routes.set(pad, fn) },
    werkPoort: () => ({ w }), startBron() {},
    betaalwijze: () => ({ wijze: 'extern' }), tekenwijze: () => ({ wijze: 'versmallen' }), zaakLeest: () => ({ stand: 'uit' }), entiteitKeuze: () => null,
    save: () => { throw Error('Lezen vraagt opslag'); } });
  let antwoord;
  routes.get('/api/bedrijf/uitgaven')({ body: {} }, { json: b => { antwoord = b; } });
  assert.deepEqual(antwoord.uitgaven, []);
  assert.equal(antwoord.aantal, 0);
  assert.deepEqual(pogingen, []); assert.deepEqual(origineel, {});
});
for (const gevuld of [false, true]) test('alle startbronnen lezen zonder mutatie; project aanwezig=' + gevuld, () => {
  const bedrijf = stand(), pogingen = [];
  const lid = { id: 'L', naam: 'Pia', status: 'actief', rollen: [{ id: 'directie' }], functie: 'Manager', afdeling: 'Werk' };
  const origineel = { code: 'WTEST', naam: 'Werk', leden: { L: lid } };
  if (gevuld) origineel.projecten = { P: { id: 'P', naam: 'Project zonder taken', status: 'loopt', mijlpalen: [] } };
  const voor = JSON.stringify(origineel), w = bewaak(origineel, pogingen);
  const g = { w, l: w.leden.L, rechten: RECHTEN, directie: false, alleenLezen: false };
  for (const beeld of ['persoonlijk', 'werkruimte']) {
    const uit = bedrijf.startBeeld(g, beeld);
    assert.deepEqual(pogingen, [], 'geen bron mag schrijven, ook niet achter try/catch');
    assert.deepEqual(uit.nietGemeten.filter(x => x.stand === 'onbeschikbaar'), []);
    assert.equal(uit.blokken.taken.aantal, 0);
    assert.equal(uit.blokken.projecten.aantal, gevuld ? 1 : 0);
    assert.equal(uit.blokken.mensen.inDienstNietAf, 1);
  }
  assert.equal(JSON.stringify(origineel), voor);
});

test('indienstlezing blijft vluchtig; een bevestigde mensenstap wordt wel opgeslagen', () => {
  const routes = {}, lid = { id: 'L', naam: 'Pia', status: 'actief', rollen: [] };
  const w = { leden: { L: lid } }, g = { w, l: lid };
  let saves = 0, body, status;
  const res = { status(n) { status = n; return this; }, json(b) { body = b; return this; } };
  require('../server/bedrijf/indienst')({ app: { post: (pad, fn) => { routes[pad] = fn; } },
    rollenVan: l => require('../server/bedrijf/rollen-beleid').rollenVan(l, '2026-12-08'),
    startBron() {}, werkPoort: () => g, save: () => { ++saves; }, nu: () => '2026-12-08T10:00:00Z',
    schoon: (v, n) => String(v || '').slice(0, n), eigenVeld: (o, k) => Object.hasOwn(o, k) ? o[k] : null,
    log() {}, APPARATEN: () => { throw Error('leespad mag geen apparaten aanmaken'); } });
  const roep = (pad, b = {}) => { status = 200; routes['/api/bedrijf/' + pad]({ body: b }, res); return body; };
  const eerste = roep('indienst');
  assert.equal(eerste.nietKlaar, 1); assert.equal(w.indienst, undefined); assert.equal(saves, 0);
  roep('indienst/stap', { lidId: 'L', stap: 'welkomstgesprek gevoerd', notitie: 'Samen besproken' });
  assert.equal(status, 200); assert.equal(saves, 1);
  const bewaard = JSON.stringify(w);
  const gelezen = roep('indienst');
  assert.equal(saves, 1); assert.equal(JSON.stringify(w), bewaard);
  const stap = gelezen.indienst[0].stappen.find(s => s.stap === 'welkomstgesprek gevoerd');
  assert.equal(stap.gedaan, true); assert.equal(stap.notitie, 'Samen besproken');
  roep('indienst/stap', { lidId: 'L', stap: 'welkomstgesprek gevoerd' });
  assert.equal(status, 409); assert.equal(saves, 1);
});
