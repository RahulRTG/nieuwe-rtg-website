'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const versie = require('../server/kern/office/werkstroomversie');
function omgeving() {
  const d = { id: 'D', key: 'eigenaar', soort: 'tekst', titel: 'Contract', inhoud: { tekst: 'Eerste inhoud' },
    fase: 'beoordeling', gewijzigd: '2026-12-08T12:00:00.000Z' };
  let saves = 0, audits = 0;
  const w = require('../server/kern/office/workflow')({ save: () => ++saves, sseToCustomer() {} }, {
    nu: () => d.gewijzigd, docMet: () => d, naamVan: k => k,
    magSchrijven: () => true, magLezen: () => true, faseVan: d => d.fase,
    schrijfAudit: () => ++audits
  });
  return { d, doe: b => w.officeFase('eigenaar', 'D', b), effecten: () => [saves, audits] };
}
test('goedkeuring vraagt een inhoudsgebonden versie, ook bij identieke tijdstempels', () => {
  const s = omgeving(), oud = versie(s.d);
  assert.equal(s.doe({ naar: 'goedgekeurd', mens: true }).status, 428);
  s.d.inhoud.tekst = 'Nieuwe verplichting';
  const voor = structuredClone(s.d);
  const nee = s.doe({ naar: 'goedgekeurd', mens: true, werkstroomVersie: oud });
  assert.equal(nee.status, 409); assert.equal(nee.code, 'VERSIECONFLICT');
  assert.deepEqual(s.d, voor); assert.deepEqual(s.effecten(), [0, 0]);
  const ja = s.doe({ naar: 'goedgekeurd', mens: true, werkstroomVersie: versie(s.d) });
  assert.equal(ja.status, 200); assert.equal(ja.werkstroomVersie, versie(s.d));
  assert.deepEqual(s.effecten(), [1, 1]);
  assert.equal(s.doe({ naar: 'goedgekeurd', mens: true, werkstroomVersie: oud }).status, 409,
    'een gelijke fase mag geen verse versie voor ongeziene inhoud teruggeven');
});
test('archivering bindt eveneens aan de beoordeelde versie en vervangt geen menselijke bevestiging', () => {
  const s = omgeving(); s.d.fase = 'goedgekeurd';
  const oud = versie(s.d); s.d.beheer = { classificatie: 'strikt' };
  assert.equal(s.doe({ naar: 'archief', mens: true, werkstroomVersie: oud }).status, 409);
  assert.equal(s.doe({ naar: 'archief', werkstroomVersie: versie(s.d) }).status, 409);
  assert.equal(s.doe({ naar: 'archief', mens: true, bron: 'ai', werkstroomVersie: versie(s.d) }).status, 403);
  assert.deepEqual(s.effecten(), [0, 0]);
  assert.equal(s.doe({ naar: 'archief', mens: true, werkstroomVersie: versie(s.d) }).status, 200);
});
