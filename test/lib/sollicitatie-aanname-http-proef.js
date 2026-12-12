'use strict';
// De bestaande app-API: besluiten, herhalen en herstarten met echte accounts.
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { startServer, stopNet } = require('../helper');
const { registreerGratis } = require('../../scripts/lib/gratisaccount');

module.exports = async (t, databaseUrl = '') => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-aanname-http-'));
  let srv, manager, collega, managerId;
  const storing = path.join(tmp, 'activatie-storing');
  const env = { RTG_DATA_DIR: tmp, SMTP_URL: '', RTG_EXTERNE_AI_UIT: '1',
    DATABASE_URL: databaseUrl, PG_URL: '', REDIS_URL: '',
    RTG_STORE: databaseUrl ? 'postgres' : 'sqlite',
    RTG_ENC_KEY: '', RTG_VAULT_KEY: crypto.randomBytes(32).toString('hex'),
    RTG_SECRET_KEY: crypto.randomBytes(32).toString('hex'), RTG_AANNAME_STORING: storing };
  let herstart = false;
  const post = async (pad, body, token) => {
    const r = await fetch(srv.base + '/api/' + pad, { method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
      body: JSON.stringify(body || {}) });
    return { status: r.status, body: await r.json() };
  };
  const ok = r => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
  const begin = async () => {
    srv = await startServer({ env: { ...env, RTG_DATA_DIR: databaseUrl && herstart ? path.join(tmp, 'worker-b') : tmp },
      script: path.join(__dirname, '../fixtures/aanname-activatie-storing.cjs') });
    herstart = true;
    const roster = ok(await post('supplier/roster', { code: 'KIKUNOI' }));
    managerId = roster.staff.find(x => x.role === 'manager').id;
    manager = ok(await post('supplier/login', { code: 'KIKUNOI', staffId: managerId, pin: '1234' })).token;
    const c = roster.staff.find(x => x.role !== 'manager');
    collega = ok(await post('supplier/login', { code: 'KIKUNOI', staffId: c.id, pin: '5678' })).token;
  };
  const staat = async () => ok(await post('supplier/state', {}, manager)).state;
  const besluit = (id, action, token = manager) => post('supplier/apply/decide', { id, action }, token);
  try {
    await begin();
    const wie = await registreerGratis(srv.base);
    ok(await post('supplier/apply', { code: 'KIKUNOI', name: 'Aanname Proef', func: 'Keuken', contact: 'proef@example.test' }, wie.token));
    const a = (await staat()).applications.find(x => x.name === 'Aanname Proef');
    assert.ok(a);
    await t.test('onbekende opdracht en onbevoegde collega veranderen geen besluit', async () => {
      assert.equal((await besluit(a.id, 'aannemen', collega)).status, 403);
      assert.equal((await besluit(a.id, 'typfout')).status, 400);
      assert.equal((await staat()).applications.find(x => x.id === a.id).status, 'nieuw');
    });
    let eerste;
    await t.test('activatiefout geeft geen aangenomen-status; een nieuwe poging herstelt', async () => {
      fs.writeFileSync(storing, 'eenmalig');
      assert.equal((await besluit(a.id, 'aannemen')).status, 503);
      assert.equal((await staat()).applications.find(x => x.id === a.id).status, 'nieuw');
      assert.ok(!(await staat()).staff.some(x => x.name === 'Aanname Proef'));
      await stopNet(srv.child); srv = null;
      await begin();
    });
    await t.test('aannemen en herhalen levert dezelfde personeelsplek zonder code', async () => {
      const dubbel = await Promise.all([besluit(a.id, 'aannemen'), besluit(a.id, 'aannemen')]);
      assert.ok(dubbel.every(r => [200, 409].includes(r.status)), JSON.stringify(dubbel));
      eerste = ok(dubbel.find(r => r.status === 200) || dubbel[0]);
      assert.ok(eerste.direct.staffId);
      const tweede = ok(await besluit(a.id, 'aannemen'));
      assert.equal(tweede.direct.staffId, eerste.direct.staffId);
      assert.equal(tweede.herhaald, true);
      assert.equal('invite' in tweede, false);
      assert.equal('link' in tweede, false);
      assert.equal((await staat()).staff.filter(x => x.name === 'Aanname Proef').length, 1);
    });
    await t.test('een aangenomen sollicitatie kan niet per ongeluk worden afgewezen', async () => {
      assert.equal((await besluit(a.id, 'afwijzen')).status, 409);
      assert.equal((await besluit(a.id, 'uitnodigen')).status, 409);
      assert.equal((await staat()).applications.find(x => x.id === a.id).status, 'aangenomen');
    });
    await t.test('na serverherstart blijft herhaling veilig; ontslag blijft van kracht', async () => {
      await stopNet(srv.child); srv = null;
      await begin();
      const r = ok(await besluit(a.id, 'aannemen'));
      assert.equal(r.direct.staffId, eerste.direct.staffId);
      ok(await post('supplier/staff/remove', { staffId: eerste.direct.staffId }, manager));
      assert.equal((await besluit(a.id, 'aannemen')).status, 403);
      assert.ok(!(await staat()).staff.some(x => x.id === eerste.direct.staffId));
    });
  } finally {
    if (srv) await stopNet(srv.child);
    fs.rmSync(tmp, { recursive: true, force: true });
  }
};
