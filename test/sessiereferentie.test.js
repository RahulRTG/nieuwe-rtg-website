/* Functionele controle met bestaande accounts en intrekkingsopslag. Een
   referentie vervangt nooit verifyToken en wordt niet uit clientinvoer gelezen. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-session-reference-'));
Object.assign(process.env, { RTG_DATA_DIR: dir, NODE_ENV: 'test', RTG_MAGNAAT_TEST: '1' });
delete process.env.DATABASE_URL; delete process.env.PG_URL; delete process.env.REDIS_URL;
const accounts = require('../server/accounts'); accounts.init();
const S = require('../server/accounts/state');
const signaal = require('../server/kern/intreksignaal');
let user;
test.before(async () => { user = await accounts.createUser({ email: 'sessiereferentie@voorbeeld.test',
  password: 'geheim1234', realName: 'Synthetische sessieproef', tier: 'rtg' }); });
test.after(() => { signaal._wis(); S.db.close(); fs.rmSync(dir, { recursive: true, force: true }); });
const fresh = () => {
  const token = accounts.issueToken(user.id);
  return { token, ref: accounts.maakSessiereferentie(token) };
};

test('uitsluitend een geldige sessie levert een interne referentie, zonder bearer token', async () => {
  const { token, ref } = fresh();
  assert.equal(ref.accountId, user.id); assert.equal(ref.sid, accounts.sessieVan(token));
  assert.equal(JSON.stringify(ref).includes(token), false);
  assert.equal(await accounts.controleerSessiereferentie(ref), true);
  assert.equal(accounts.verifyToken(JSON.stringify(ref)), null, 'referentie is geen credential');
  for (const bad of [null, '', 'ongeldig', accounts.issueToken(user.id, -1)])
    assert.equal(accounts.maakSessiereferentie(bad), null);
  for (const bad of [null, {}, { ...ref, sid: 'ongeldig' }, { ...ref, token }, { ...ref, accountId: '1' }])
    assert.equal(await accounts.controleerSessiereferentie(bad), false);
});

test('gewone tokenlogout en sluiten van de sessie maken beide de referentie ongeldig', async () => {
  const a = fresh(), b = fresh();
  await accounts.trekIn(a.token);
  assert.equal(await accounts.controleerSessiereferentie(a.ref), false);
  assert.equal(accounts.maakSessiereferentie(a.token), null);
  assert.equal(await accounts.controleerSessiereferentie(b.ref), true);
  await accounts.trekInSessie(b.ref.sid, b.ref.expiresAt);
  assert.equal(await accounts.controleerSessiereferentie(b.ref), false);
});

test('bestaande accountgrens, uitschakeling en verval worden opnieuw gelezen', async () => {
  const { ref } = fresh();
  S.db.prepare('UPDATE users SET actief = 0 WHERE id = ?').run(user.id);
  assert.equal(await accounts.controleerSessiereferentie(ref), false);
  S.db.prepare('UPDATE users SET actief = 1, sessies_vanaf = ? WHERE id = ?').run(ref.issuedAt + 1, user.id);
  assert.equal(await accounts.controleerSessiereferentie(ref), false);
  S.db.prepare('UPDATE users SET sessies_vanaf = 0 WHERE id = ?').run(user.id);
  assert.equal(await accounts.controleerSessiereferentie({ ...ref, issuedAt: 1, expiresAt: 2 }), false);
  assert.equal(await accounts.controleerSessiereferentie(ref), true);
});

test('duurzame lokale intrekking blijft gelden zonder het snelle signaal', async () => {
  const { token, ref } = fresh();
  await accounts.trekIn(token);
  const original = signaal.vingerIngetrokken;
  signaal.vingerIngetrokken = () => false;
  try { assert.equal(await accounts.controleerSessiereferentie(ref), false); }
  finally { signaal.vingerIngetrokken = original; }
});

test('een onbeschikbare gedeelde bron of Redis-leiding levert geen geldig oordeel', async () => {
  const { ref } = fresh(), original = signaal.controleerVingerGedeeld;
  process.env.DATABASE_URL = 'postgresql://synthetisch.invalid/proef';
  let queried = false;
  signaal.controleerVingerGedeeld = async (fingerprint, sid) => {
    queried = true; assert.equal(fingerprint, ref.fingerprint); assert.equal(sid, ref.sid);
    throw new Error('proefstoring');
  };
  try { assert.equal(await accounts.controleerSessiereferentie(ref), false); assert.equal(queried, true); }
  finally { delete process.env.DATABASE_URL; signaal.controleerVingerGedeeld = original; }
  process.env.REDIS_URL = 'redis://synthetisch.invalid';
  try { assert.equal(await accounts.controleerSessiereferentie(ref), false); }
  finally { delete process.env.REDIS_URL; }
});
