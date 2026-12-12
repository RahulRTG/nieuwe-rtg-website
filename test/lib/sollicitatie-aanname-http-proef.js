'use strict';
// De bestaande app-API: besluiten, herhalen en herstarten met echte accounts.
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { startServer, stopNet } = require('../helper');
const { registreerGratis } = require('../../scripts/lib/gratisaccount');

module.exports = async (t, databaseUrl = '') => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-aanname-http-'));
  let srv, manager, collega, managerId, werkgever, entiteit;
  const storing = path.join(tmp, 'activatie-storing');
  const brugStoring = path.join(tmp, 'dienstverband-storing');
  const env = { RTG_DATA_DIR: tmp, SMTP_URL: '', RTG_EXTERNE_AI_UIT: '1',
    DATABASE_URL: databaseUrl, PG_URL: '', REDIS_URL: '',
    RTG_STORE: databaseUrl ? 'postgres' : 'sqlite',
    RTG_ENC_KEY: '', RTG_VAULT_KEY: crypto.randomBytes(32).toString('hex'),
    RTG_SECRET_KEY: crypto.randomBytes(32).toString('hex'), RTG_AANNAME_STORING: storing,
    RTG_DIENSTVERBAND_STORING: brugStoring };
  let herstart = 0;
  const post = async (pad, body, token, base = srv.base) => {
    const r = await fetch(base + '/api/' + pad, { method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
      body: JSON.stringify(body || {}), signal: AbortSignal.any([t.signal, AbortSignal.timeout(20000)]) });
    return { status: r.status, body: await r.json() };
  };
  const ok = r => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
  const begin = async () => {
    t.signal.throwIfAborted();
    srv = await startServer({ env: { ...env, RTG_DATA_DIR: databaseUrl ? path.join(tmp, 'worker-' + herstart) : tmp },
      script: path.join(__dirname, '../fixtures/aanname-activatie-storing.cjs') });
    herstart++;
    const roster = ok(await post('supplier/roster', { code: 'KIKUNOI' }));
    managerId = roster.staff.find(x => x.role === 'manager').id;
    manager = ok(await post('supplier/login', { code: 'KIKUNOI', staffId: managerId, pin: '1234' })).token;
    const c = roster.staff.find(x => x.role !== 'manager');
    collega = ok(await post('supplier/login', { code: 'KIKUNOI', staffId: c.id, pin: '5678' })).token;
  };
  const staat = async () => ok(await post('supplier/state', {}, manager)).state;
  const besluit = (id, action, token = manager) => post('supplier/apply/decide', { id, action }, token);
  const herlaad = async () => { await stopNet(srv.child); srv = null; await begin(); };
  try {
    await begin();
    const inv = ok(await post('supplier/staff/invite', { name: 'Eigenaar', role: 'manager' }, manager));
    werkgever = ok(await post('auth/register', { name: 'Eigenaar', email: 'werkgever@fixture.test',
      phone: '0612345689', password: 'FixtureOnly123!', geboortedatum: '1980-01-01', tier: 'guest' })).token;
    ok(await post('supplier/staff/join', { bedrijf: inv.bedrijf, kassacode: inv.invite.kassacode,
      login: 'werkgever@fixture.test', password: 'FixtureOnly123!' }));
    entiteit = ok(await post('concern/entiteit/nieuw', { naam: 'Werkgever BV', land: 'NL' }, werkgever)).entiteit.id;
    const v = ok(await post('concern/vestiging/nieuw', { entiteit, naam: 'Werkplek' }, werkgever)).vestiging.id;
    ok(await post('concern/vestiging/zaak', { vestiging: v, code: 'KIKUNOI' }, werkgever));
    const wie = await registreerGratis(srv.base);
    ok(await post('supplier/apply', { code: 'KIKUNOI', name: 'Aanname Proef', func: 'Keuken', contact: 'proef@example.test' }, wie.token));
    const a = (await staat()).applications.find(x => x.name === 'Aanname Proef');
    assert.ok(a);
    await t.test('onbekende opdracht en onbevoegde collega veranderen geen besluit', async () => {
      assert.equal((await besluit(a.id, 'aannemen', collega)).status, 403);
      assert.equal((await besluit(a.id, 'typfout')).status, 400);
      assert.equal((await staat()).applications.find(x => x.id === a.id).status, 'nieuw');
    });
    let eerste, employment;
    await t.test('activatiefout geeft geen aangenomen-status; een nieuwe poging herstelt', async () => {
      fs.writeFileSync(storing, 'eenmalig');
      assert.equal((await besluit(a.id, 'aannemen')).status, 503);
      assert.equal((await staat()).applications.find(x => x.id === a.id).status, 'nieuw');
      assert.ok(!(await staat()).staff.some(x => x.name === 'Aanname Proef'));
      await stopNet(srv.child); srv = null;
      await begin();
    });
    await t.test('storing na teamactivatie blijft zichtbaar; herstart kan het dienstverband afmaken', async () => {
      fs.writeFileSync(brugStoring, 'voor');
      const r = ok(await besluit(a.id, 'aannemen'));
      assert.equal(r.direct.dienstverband.gemaakt, false);
      assert.equal(r.direct.dienstverband.herstelbaar, true);
      assert.equal(ok(await post('concern/mijnwerk', {}, wie.token)).werkplekken.length, 0);
      assert.equal((await staat()).applications.find(x => x.id === a.id).status, 'aangenomen');
      await stopNet(srv.child); srv = null; await begin();
    });
    await t.test('verloren antwoord na dienstverbandcommit laat precies één arbeidsrelatie achter', async () => {
      fs.writeFileSync(brugStoring, 'na');
      const r = ok(await besluit(a.id, 'aannemen'));
      assert.equal(r.direct.dienstverband.herstelbaar, true);
      const werk = ok(await post('concern/mijnwerk', {}, wie.token)).werkplekken;
      assert.equal(werk.length, 1);
      employment = werk[0].employment;
      await stopNet(srv.child); srv = null; await begin();
    });
    await t.test('aannemen en herhalen levert dezelfde personeelsplek zonder code', async () => {
      let ander, dubbel;
      try {
        if (databaseUrl) ander = await startServer({ env: { ...env, RTG_DATA_DIR: path.join(tmp, 'tegelijk') } });
        dubbel = await Promise.all([besluit(a.id, 'aannemen'),
          post('supplier/apply/decide', { id: a.id, action: 'aannemen' }, manager, ander ? ander.base : srv.base)]);
      } finally { if (ander) await stopNet(ander.child); }
      assert.ok(dubbel.every(r => [200, 409].includes(r.status)), JSON.stringify(dubbel));
      eerste = ok(dubbel.find(r => r.status === 200) || dubbel[0]);
      assert.ok(eerste.direct.staffId);
      const tweede = ok(await besluit(a.id, 'aannemen'));
      assert.equal(tweede.direct.staffId, eerste.direct.staffId);
      assert.equal(tweede.herhaald, true);
      assert.equal(tweede.direct.dienstverband.employment, employment);
      assert.equal(tweede.direct.dienstverband.herhaald, true);
      assert.equal('invite' in tweede, false);
      assert.equal('link' in tweede, false);
      assert.equal((await staat()).staff.filter(x => x.name === 'Aanname Proef').length, 1);
    });
    await t.test('beëindigd dienstverband wordt door herhaling nooit opnieuw geopend', async () => {
      ok(await post('concern/mens/uitdienst', { employment }, werkgever));
      const r = ok(await besluit(a.id, 'aannemen'));
      assert.equal(r.direct.dienstverband.employment, employment);
      assert.equal(r.direct.dienstverband.beeindigd, true);
      const mensen = ok(await post('concern/mensen', { entiteit, ookOud: true }, werkgever)).mensen;
      assert.equal(mensen.length, 1);
      assert.ok(mensen[0].tot);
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
    await t.test('verwijderen of intrekken tijdens aannameherstel verhindert een nieuw dienstverband', async () => {
      let ander;
      try {
        if (databaseUrl) ander = await startServer({ env: { ...env, RTG_DATA_DIR: path.join(tmp, 'intrekking') } });
        await require('./aanname-dienstverband-intrekking')({ post, ok, staat, besluit,
          registreer: () => registreerGratis(srv.base), manager, vlag: brugStoring,
          base: ander ? ander.base : srv.base });
      } finally { if (ander) await stopNet(ander.child); }
    });
    if (databaseUrl) await t.test('echte SQL-schrijffout rolt dienstverband en bewijs terug; andere worker herstelt',
      () => require('./aanname-dienstverband-schrijffout')({ databaseUrl, post, ok, staat, besluit,
        registreer: () => registreerGratis(srv.base), herlaad }));
  } finally {
    if (srv) await stopNet(srv.child);
    fs.rmSync(tmp, { recursive: true, force: true });
  }
};
