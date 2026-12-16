/* Werving weigert een gewijzigde of ingetrokken personeelsclaim bij de
   dienstverbandcommit. De controle blijft bij de eigenaar van de bron. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const crypto = require('node:crypto');

test('werving toetst de opgeslagen claim, persoon, plek en oorspronkelijke werkgever onder het Concern-slot', async () => {
  const bearer = require('../server/kern/bearercode')({ crypto, namespace: 'supplier-staff-invite' });
  const doel = 'workos-personeelsuitnodiging', scope = ['supplier.staff.join'];
  const bron = { zaak: 'ZAAK', persoon: 'user-7', rol: 'Kok', van: '2026-12-12',
    entiteit: 'ent-1', vestiging: 'vest-1' };
  const inv = { id: 'sinv-1234567890abcdef', supplierCode: 'ZAAK', role: 'staff', func: 'Kok' };
  const rij = { ...inv, aanname: { sollicitatieId: 's-1', memberId: 7 },
    toegang: { doel, scope, expires_at: '2099-01-01', gebruik: 1, max_gebruik: 1 },
    claim: { memberId: 7, staffId: 9, status: 'voltooid', geactiveerd_at: '2026-12-12', dienstverbandBron: bron } };
  let controleer;
  const na = require('../server/routes/supplier/werving/uitnodiging-na')({
    kern: { dienstverbandUitAanname: a => { controleer = a.aanname.controleer; return { gemaakt: true }; } },
    herstelGeldig: r => bearer.reden(r.toegang, { doel, scope, negeerGebruik: true }) });
  await na.neveneffecten({ id: 7 }, { code: 'ZAAK' }, 'Kok', inv, bron, false, 9);
  const goed = { ZAAK: [rij] };
  const voor = structuredClone(goed);
  assert.equal(controleer(goed), true, 'een gebruikte maar geldige claim mag herstellen');
  for (const [naam, wijzig] of [
    ['intrekking', r => { bearer.intrekken(r.toegang, 'manager', 'uit dienst'); }],
    ['verloop', r => { r.toegang.expires_at = '2000-01-01'; }],
    ['ander lid', r => { r.claim.memberId = 8; }],
    ['andere sollicitant', r => { r.aanname.memberId = 8; }],
    ['andere plek', r => { r.claim.staffId = 10; }],
    ['andere zaak', r => { r.supplierCode = 'ELDERS'; }],
    ['andere rol', r => { r.role = 'manager'; }],
    ['geen activatie', r => { delete r.claim.geactiveerd_at; }],
    ['onvoltooid', r => { r.claim.status = 'bezig'; }],
    ['andere werkgever', r => { r.claim.dienstverbandBron.entiteit = 'ent-2'; }],
    ['geen bron', r => { delete r.claim.dienstverbandBron; }]
  ]) {
    const kopie = structuredClone(goed); wijzig(kopie.ZAAK[0]);
    assert.equal(controleer(kopie), false, naam);
  }
  assert.equal(controleer({}), false, 'verwijderde bron');
  assert.equal(controleer({ ZAAK: [] }), false, 'verwijderde claim');
  assert.deepEqual(goed, voor, 'een broncontrole schrijft niet');
});
