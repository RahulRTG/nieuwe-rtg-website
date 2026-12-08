'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const versie = require('../server/kern/office/werkstroomversie');
function omgeving() {
  const d = { id: 'D', key: 'eigenaar', soort: 'tekst', titel: 'Contract',
    inhoud: { tekst: 'Nu' }, fase: 'goedgekeurd', gewijzigd: '2026-12-08T12:00:00.000Z',
    versies: [{ om: 'eerder', door: 'eigenaar', inhoud: { tekst: 'Oud' } }] };
  let saves = 0, audits = 0;
  const w = require('../server/kern/office/delen')({ save: () => ++saves }, {
    nu: () => d.gewijzigd, docMet: () => d, naamVan: k => k,
    magLezen: (d, k) => k === d.key, faseVan: d => d.fase, schrijfAudit: () => ++audits
  });
  return { d, w, token: () => w.officeVersies('eigenaar', 'D').herstelVersie,
    effecten: () => [saves, audits] };
}
test('herstellen weigert een verschoven geschiedenis ook bij dezelfde tijd en inhoud', () => {
  const s = omgeving(), oud = s.token();
  assert.equal(s.w.officeTerug('eigenaar', 'D', 0).status, 428);
  s.d.versies.unshift({ om: 'eerder', door: 'eigenaar', inhoud: { tekst: 'Tussenstand' } });
  const voor = structuredClone(s.d);
  assert.equal(s.w.officeTerug('eigenaar', 'D', 0, oud).code, 'VERSIECONFLICT');
  assert.deepEqual(s.d, voor); assert.deepEqual(s.effecten(), [0, 0]);
  const r = s.w.officeTerug('eigenaar', 'D', 1, s.token());
  assert.equal(r.status, 200); assert.equal(r.inhoud.tekst, 'Oud');
  assert.equal(s.d.fase, 'concept'); assert.equal(r.werkstroomVersie, versie(s.d));
  assert.deepEqual(s.effecten(), [1, 1]);
  assert.equal(s.w.officeTerug('eigenaar', 'D', 1, oud).status, 409);
});
test('herstellen vereist eigenaar en een exact geldig indexnummer zonder bijwerkingen', () => {
  const s = omgeving(), token = s.token(), voor = structuredClone(s.d);
  assert.equal(s.w.officeVersies('ander', 'D').status, 403);
  assert.equal(s.w.officeTerug('ander', 'D', 0, token).status, 403);
  for (const nr of [null, true, '', ' ', -1, 0.4, '0.4', {}, [], Infinity, 1e30])
    assert.equal(s.w.officeTerug('eigenaar', 'D', nr, token).status, 400);
  assert.equal(s.w.officeTerug('eigenaar', 'D', 99, token).status, 404);
  assert.deepEqual(s.d, voor); assert.deepEqual(s.effecten(), [0, 0]);
  assert.equal(s.w.officeTerug('eigenaar', 'D', '0', token).status, 200);
});
