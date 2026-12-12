'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

// Handlerproef: echte geldkern, geen HTTP-montagebewijs (horeca-rekening doet dat).
function wereld(rekeningen) {
  const db = { data: { horeca: { ZAAK: { rekeningen, instel: {}, wachtrij: [] } } } };
  const horeca = require('../server/kern/horeca')({ db, crypto });
  const routes = new Map(); let saves = 0;
  require('../server/routes/supplier/horeca/schuif')({
    app: { post: (pad, ...handlers) => routes.set(pad, handlers.at(-1)) },
    horeca, save: () => saves++, schoon: v => String(v || ''), supplierAuth: () => {},
    logActivity: () => {}, sseToSupplier: () => {},
    horecaRekVan: req => rekeningen[req.body.rekeningId], horecaPubliek: r => r
  });
  return { db, horeca, saves: () => saves, doe(actie, body) {
    let status = 200, antwoord;
    const res = { status(n) { status = n; return this; }, json(v) { antwoord = v; } };
    routes.get('/api/supplier/horeca/rekening/' + actie)({
      body, supplier: { code: 'ZAAK' }, actor: { name: 'bediening' }
    }, res);
    return { status, body: antwoord };
  } };
}
const rekening = (id, regels, kortingen = []) => ({ id, status: 'open', tafel: id,
  kanaal: 'tafel', regels, kortingen, betalingen: [] });
const regel = (id, centen, extra = {}) => ({ id, centen, aantal: 1, ...extra });

test('deelregels bewaren bron en narekenbare verdeling nadat de bronbon is leeggemaakt', () => {
  const w = wereld({ r: rekening('r', [regel('a', 1000)]) });
  const uit = w.doe('splits', { rekeningId: 'r', perPersoon: 3, bron: 'rtg' });
  assert.equal(uit.status, 200);
  const opslag = JSON.parse(JSON.stringify(w.db.data.horeca.ZAAK.rekeningen));
  assert.deepEqual(opslag.r.regels, []);
  for (const [i, deel] of uit.body.delen.entries()) {
    const rij = opslag[deel.id].regels[0];
    assert.equal(rij.bron, 'horecarekening:r');
    assert.deepEqual(rij.verdeling, { soort: 'personen', nettoVoor: 1000, delen: 3, deel: i + 1, basis: 333, rest: 1 });
    assert.equal(rij.centen, rij.verdeling.basis + (i < rij.verdeling.rest ? 1 : 0));
    assert.equal(require('../scripts/doorbelasting').deelIn(rij).klasse, 'onbekend');
  }
});

test('kortingsaandelen bewaren de cumulatieve rekenstap en oorspronkelijke bon', () => {
  const w = wereld({ r: rekening('r', [regel('a', 1), regel('b', 1), regel('c', 1)], [{ centen: 2 }]) });
  const uit = w.doe('splits', { rekeningId: 'r', delen: [['a'], ['b'], ['c']] });
  assert.equal(uit.status, 200);
  const opslag = JSON.parse(JSON.stringify(w.db.data.horeca.ZAAK.rekeningen));
  for (const deel of uit.body.delen) for (const k of opslag[deel.id].kortingen) {
    assert.equal(k.bron, 'horecarekening:r');
    assert.equal(k.verdeling.soort, 'producten');
    assert.equal(k.verdeling.brutoVoor, 3);
    assert.equal(k.verdeling.kortingVoor, 2);
    const v = k.verdeling;
    assert.equal(k.centen, Math.round(v.kortingVoor * v.brutoTotHier / v.brutoVoor) - v.kortingAlVerdeeld);
  }
});

test('vastgezette korting bewaart eigen bronkorting en het resterende plafond', () => {
  const w = wereld({ a: rekening('a', [regel('a1', 1000)], [{ id: 'k1', procent: 100 }, { id: 'k2', centen: 500 }]),
    b: rekening('b', [regel('b1', 500)]) });
  const uit = w.doe('voeg-samen', { rekeningId: 'a', metId: 'b' });
  assert.equal(uit.status, 200);
  const kortingen = JSON.parse(JSON.stringify(uit.body.rekening.kortingen));
  assert.deepEqual(kortingen.map(k => k.bron), ['horecarekening:a', 'horecarekening:a']);
  assert.deepEqual(kortingen.map(k => k.verdeling.kortingId), ['k1', 'k2']);
  assert.deepEqual(kortingen.map(k => k.verdeling.plafondVoor), [1000, 0]);
  for (const k of kortingen) assert.equal(k.centen, Math.min(k.verdeling.plafondVoor, k.verdeling.eigenKorting));
});

test('ongeldige splitsdelen worden geweigerd zonder schrijven of werpen', () => {
  for (const delen of [null, 'geen lijst', [], [null, ['a']], [[], ['a']]]) {
    const w = wereld({ r: rekening('r', [regel('a', 1000)]) });
    const voor = JSON.stringify(w.db.data);
    const uit = w.doe('splits', { rekeningId: 'r', delen });
    assert.equal(uit.status, 400);
    assert.equal(w.saves(), 0);
    assert.equal(JSON.stringify(w.db.data), voor);
  }
});

test('productsplitsing verdeelt korting over betaalbare regels, niet gecorrigeerde regels', () => {
  const w = wereld({ r: rekening('r', [regel('a', 1000), regel('b', 1000, { gecorrigeerd: true }), regel('c', 1000)],
    [{ procent: 10 }]) });
  const uit = w.doe('splits', { rekeningId: 'r', delen: [['a', 'b'], ['c']] });
  assert.equal(uit.status, 200);
  assert.deepEqual(uit.body.delen.map(d => d.totalen.netto), [900, 900]);
  assert.equal(w.saves(), 1);
});

test('samenvoegen zet percentagekorting vast volgens dezelfde gecorrigeerde geldwaarde', () => {
  const w = wereld({ a: rekening('a', [regel('a1', 1000), regel('a2', 1000, { gecorrigeerd: true })], [{ procent: 10 }]),
    b: rekening('b', [regel('b1', 500)]) });
  const uit = w.doe('voeg-samen', { rekeningId: 'a', metId: 'b' });
  assert.equal(uit.status, 200);
  assert.equal(w.horeca.waarde(uit.body.rekening), 1400);
  assert.equal(w.saves(), 1);
});

test('begrensde korting verhuist nooit naar de andere rekening', () => {
  const w = wereld({ a: rekening('a', [regel('a1', 1000)], [{ procent: 100 }, { centen: 500 }]),
    b: rekening('b', [regel('b1', 500)]) });
  const uit = w.doe('voeg-samen', { rekeningId: 'a', metId: 'b' });
  assert.equal(uit.status, 200);
  assert.equal(w.horeca.waarde(uit.body.rekening), 500);
  assert.equal(w.saves(), 1);
});

test('afronding kan geen negatieve restkorting of geld op een gecorrigeerd deel zetten', () => {
  const w = wereld({ r: rekening('r', [regel('a', 1), regel('b', 1), regel('c', 1), regel('d', 100, { gecorrigeerd: true })],
    [{ centen: 2 }]) });
  const uit = w.doe('splits', { rekeningId: 'r', delen: [['a'], ['b'], ['c'], ['d']] });
  assert.equal(uit.status, 200);
  assert.equal(uit.body.delen.reduce((som, d) => som + d.totalen.netto, 0), 1);
  assert.equal(uit.body.delen[3].totalen.netto, 0);
  for (const r of Object.values(w.db.data.horeca.ZAAK.rekeningen))
    for (const k of r.kortingen) assert.ok(k.centen >= 0);
});

test('een weigering van de somcontrole schrijft niets en geeft geen actiebevestiging', () => {
  const r = rekening('r', [regel('a', 1000)]);
  const w = wereld({ r });
  // Deze proef injecteert de afwijking vóór montage van de echte handler.
  const routes = new Map(); let saves = 0;
  require('../server/routes/supplier/horeca/schuif')({
    app: { post: (pad, ...h) => routes.set(pad, h.at(-1)) },
    horeca: { ...w.horeca, controleerSom: () => false, H: () => assert.fail('opslag vóór geldcontrole') },
    save: () => saves++, schoon: String, supplierAuth: () => {},
    logActivity: () => assert.fail('geen actie'), sseToSupplier: () => assert.fail('geen sync'),
    horecaRekVan: () => r, horecaPubliek: x => x
  });
  const voor = JSON.stringify(r); let status, body;
  routes.get('/api/supplier/horeca/rekening/splits')({ body: { perPersoon: 3 }, actor: { name: 'bediening' } },
    { status(n) { status = n; return this; }, json(v) { body = v; } });
  assert.equal(status, 500);
  assert.match(body.error, /niets gewijzigd/);
  assert.equal(saves, 0);
  assert.equal(JSON.stringify(r), voor);
});

test('het rekenvoorstel bewaart iedere cent en verandert geen bron bij kleine bedragen', () => {
  const w = wereld({});
  const voorstel = require('../server/kern/horeca/schuifvoorstel')(w.horeca);
  for (let a = 0; a <= 7; a++) for (let b = 0; b <= 7; b++) for (let korting = 0; korting <= a + b; korting++) {
    const r = rekening('r', [regel('a', a), regel('b', b), regel('c', 99, { gecorrigeerd: true })], [{ centen: korting }]);
    const voor = JSON.stringify(r);
    const { nieuw, error } = voorstel.splitsen(r, { delen: [['a'], ['b'], ['c']] }, 'bediening');
    assert.equal(error, undefined);
    assert.equal(nieuw.reduce((som, deel) => som + w.horeca.waarde(deel), 0), a + b - korting);
    for (const deel of nieuw) for (const k of deel.kortingen) assert.ok(k.centen >= 0);
    assert.equal(w.horeca.waarde(nieuw[2]), 0);
    assert.equal(JSON.stringify(r), voor);
  }
});
