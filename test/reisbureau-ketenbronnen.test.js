'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const maak = require('../server/kern/reisbureau-ketenbronnen');
function huis() {
  const p = { id: 'dienst:SPA:1', bron: 'dienstenplein', type: 'dienst', titel: 'Persoonlijk advies',
    aanbieder: { soort: 'zaak', code: 'SPA' }, prijs: { bedrag: 25, valuta: 'EUR', eenheid: 'per uur' },
    beschikbaar: { tekst: 'Op aanvraag', hard: false }, werkwoorden: ['vraag'],
    klant: { geheim: 'NIET-TONEN' }, prijsvraag: { basis: { opties: [{ id: 'a', centen: 2500 }] } } };
  let r = { ok: true, volledig: true, koopbaren: [p] }, actief = true;
  const bron = maak({ commerceVan: () => ({ aanbod: () => r }), toegang: { leverancier: code => actief && code === 'SPA'
    ? { org: 'SPA-ORG', supplierCode: code, naam: 'Eigen spa' } : { error: 'gesloten' } } });
  return { p, bron, stand: v => { r = v; }, sluit: () => { actief = false; } };
}
test('bron leest telkens opnieuw, whitelists en bindt aan actieve zaak', () => {
  const h = huis(), p = h.bron.lees().aanbiedingen[0];
  assert.equal(p.klant, undefined); assert.equal(p.prijsvraag, undefined);
  assert.equal(p.org, 'SPA-ORG'); assert.equal(p.prijs.bedrag, 25);
  h.sluit(); assert.deepEqual(h.bron.lees().aanbiedingen, []);
});
test('verdwenen bron en gewijzigde prijsoptie blokkeren, ook als vanafprijs gelijk blijft', () => {
  const h = huis(), p = h.bron.lees().aanbiedingen[0], deel = { productRef: p.id, supplierCode: p.supplierCode, catalogus: { id: p.id, hash: p.hash } };
  assert.equal(h.bron.selecteer(deel).ok, true);
  h.p.prijsvraag.basis.opties[0].centen = 2600;
  assert.equal(h.bron.selecteer(deel).status, 409);
  h.stand({ ok: true, volledig: true, koopbaren: [] });
  assert.equal(h.bron.controle({ onderdelen: [deel] }).status, 409);
});
test('onvolledige, ambigue en ontbrekende bronnen geven geen actuele selecties', () => {
  const h = huis();
  for (const r of [null, {}, { ok: true, volledig: false, koopbaren: [h.p] },
    { ok: true, volledig: true, koopbaren: [h.p, h.p] }]) {
    h.stand(r); assert.equal(h.bron.lees().beschikbaar, false); assert.deepEqual(h.bron.lees().aanbiedingen, []);
  }
  const uitval = maak({ commerceVan() { throw new Error('test'); }, toegang: {} });
  assert.equal(uitval.lees().beschikbaar, false);
  assert.equal(uitval.controle({ onderdelen: [{ catalogus: { id: 'x', hash: 'y' } }] }).status, 503);
  assert.equal(uitval.controle({ onderdelen: [{ productRef: 'eigen-opgave' }] }).ok, true);
});
test('particuliere en RTG-brede catalogusrijen worden geen toegelaten zakelijke leverancier', () => {
  const h = huis();
  for (const soort of ['lid', 'rtg']) {
    h.p.aanbieder.soort = soort; assert.deepEqual(h.bron.lees().aanbiedingen, []);
  }
});
