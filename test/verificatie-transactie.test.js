/* Een KYC-besluit bewaart status, scanverwijzing en dossier samen.
   Een echte SQLite-trigger weigert de tweede schrijfzin: ook de eerste zin
   moet dan terugrollen en een volgende poging moet weer kunnen slagen. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-kyctx-'));
process.env.RTG_DATA_DIR = TMP;
process.env.NODE_ENV = 'test';
process.env.RTG_MAGNAAT_TEST = '1';
delete process.env.DATABASE_URL;
delete process.env.PG_URL;
const accounts = require('../server/accounts');
accounts.init();
const S = require('../server/accounts/state');
const rij = id => S.db.prepare('SELECT verified, id_doc, member_state FROM users WHERE id = ?').get(id);
test.after(() => { S.db.close(); fs.rmSync(TMP, { recursive: true, force: true }); });

test('een fout in het dossier draait het hele besluit terug; herstel kan daarna slagen', async () => {
  const u = await accounts.createUser({ email: 'kyctx@voorbeeld.test', password: 'geheim1234', realName: 'Proef Lid', tier: 'rtg' });
  accounts.setVerification(u.id, 'pending', 'scan.png');
  accounts.saveMemberState(u.id, { geboren: '1990-03-03', selfie: 'selfie.png' });
  const voor = rij(u.id);
  S.db.exec("CREATE TRIGGER kyc_dossier_weigert BEFORE UPDATE OF member_state ON users BEGIN SELECT RAISE(ABORT, 'dossier onschrijfbaar'); END");
  try {
    assert.throws(() => accounts.wijzigVerificatie(u.id, { status: 'verified', docFilename: 'nieuwe-scan.png',
      memberState: { geboren: '2000-02-29', geborenBron: 'paspoort' } }), /dossier onschrijfbaar/);
    assert.deepEqual(rij(u.id), voor, 'geen gedeeltelijk besluit, ook niet in de versleutelde kolom');
  } finally { S.db.exec('DROP TRIGGER kyc_dossier_weigert'); }
  const md = { geboren: '2000-02-29', geborenBron: 'paspoort' };
  accounts.wijzigVerificatie(u.id, { status: 'verified', memberState: md });
  assert.equal(rij(u.id).verified, 'verified');
  assert.equal(rij(u.id).id_doc, 'scan.png', 'goedkeuring behoudt de ingediende scan');
  assert.deepEqual(accounts.getMemberState(u.id), md);
  accounts.wijzigVerificatie(u.id, { status: 'rejected', docFilename: null, memberState: md });
  assert.equal(rij(u.id).verified, 'rejected');
  assert.equal(rij(u.id).id_doc, null);
  assert.deepEqual(accounts.getMemberState(u.id), md);
});

test('een veranderd dossier kan niet met een eerder gezien bewijs worden afgewezen', async () => {
  const u = await accounts.createUser({ email: 'kycversie@voorbeeld.test', password: 'geheim1234', realName: 'Proef Lid', tier: 'rtg' });
  accounts.setVerification(u.id, 'pending', 'oude-scan.png');
  const verwacht = accounts.getUserById(u.id);
  accounts.setVerification(u.id, 'pending', 'nieuwe-scan.png');
  const nieuw = rij(u.id);
  assert.throws(() => accounts.wijzigVerificatie(u.id, { status: 'rejected', docFilename: null,
    memberState: { verificatieWiswerk: { id: 'oud' } }, verwacht }), e => e.code === 'KYC_DOSSIER_GEWIJZIGD' && e.status === 409);
  assert.deepEqual(rij(u.id), nieuw, 'het nieuwe bewijs en dossier blijven staan');
  accounts.wijzigVerificatie(u.id, { status: 'verified', verwacht: accounts.getUserById(u.id) });
  assert.equal(rij(u.id).verified, 'verified');
  assert.equal(rij(u.id).id_doc, 'nieuwe-scan.png');
});
