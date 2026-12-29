'use strict';
// Real accounts and owner routes against an isolated production PostgreSQL
// server. Loopback with forwarded HTTPS is not a real TLS or device proof.
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { randomUUID } = require('node:crypto'), { startServer, stopHard } = require('./helper');
const B = require('../server/bedrijf/overdracht-bron');
const source = process.env.DATABASE_URL || process.env.PG_URL;
const skip = require('./infra').vereist('pg', !!source, 'HANDOFF account chain requires isolated PostgreSQL');
test('production HANDOFF binds the real account, recipient, current role and durable receipt', { skip, timeout: 180000 }, async t => {
  const iso = await require('./lib/living-world-pg-database')(source);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-handoff-account-'));
  let srv;
  t.after(async () => { try { if (srv) await stopHard(srv.child); } finally {
    await iso.close(); fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  } });
  const env = require('./lib/werkos-productie-env')(tmp, iso.url, 'https://rtg.voorbeeld.test');
  assert.deepEqual(require('../server/config').valideer({ ...process.env, ...env }).fouten, []);
  srv = await startServer({ env });
  const api = async (pad, body, token) => {
    const r = await fetch(srv.base + pad, { method: 'POST', headers: {
      'Content-Type': 'application/json', 'X-Forwarded-Proto': 'https',
      ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body || {}) });
    return { status: r.status, body: await r.json() };
  };
  const ok = r => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
  const account = async name => {
    const r = await api('/api/auth/register', { name, email: name.toLowerCase() + '@voorbeeld.test',
      phone: '0612345678', password: 'Geheim123!', geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' });
    assert.ok(r.body.token, JSON.stringify(r)); return r.body.token;
  };
  const owner = await account('Bron'), receiver = await account('Vervanger'), stranger = await account('Buitenstaander');
  const made = ok(await api('/api/bedrijf/werkruimte/maak', { naam: 'Overdrachtproef', idem: randomUUID() }, owner));
  const werkruimte = made.werkruimte;
  assert.equal(made.beheerToken, undefined);
  const call = (pad, body = {}, token = owner) => api('/api/bedrijf/' + pad, { werkruimte, ...body }, token);
  // Only tenant administration is a fixture. The existing typed PG owner
  // writes it in a separate process with the production at-rest configuration.
  // This does not qualify the tenant administrator UI or its authorization.
  const tenant = state => {
    const r = require('node:child_process').spawnSync(process.execPath, ['-e', `
      (async()=>{const pg=require('./server/pg').maakPg({url:process.env.DATABASE_URL,
        merge3:require('./server/db/merge').merge3,kluis:require('./server/kluis'),log:{warn(){}}});
        try{await pg.schema();const data=(await pg.laadAlles())||{};
          await pg.bewerkCollectie({tenants:'kaart'},data,v=>{
            v.tenants.HANDOFF={org:'HANDOFF',werkruimtes:[process.argv[1]],actief:process.argv[2]!=='closed',
              contract:{pakket:'proef',apiPerUur:1000}};
            delete v.tenants.HANDOFF_DUPLICATE;
            if(process.argv[2]==='ambiguous')v.tenants.HANDOFF_DUPLICATE={org:'HANDOFF_DUPLICATE',werkruimtes:[process.argv[1]]};
          },null,{duurzaam:true});
        }finally{await pg.sluit();}})().catch(e=>{console.error(e);process.exitCode=1;});
    `, werkruimte, state], { cwd: path.resolve(__dirname, '..'), env: { ...process.env, ...env }, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
  };
  const member = ok(await call('lid/aanmeld', { naam: 'Vervanger' }, receiver));
  assert.equal(member.lidToken, undefined);
  ok(await call('lid/besluit', { lidId: member.lidId, akkoord: true }));
  ok(await call('lid/rollen', { lidId: member.lidId, rollen: ['projectleider', 'verkoop'] }));
  const leden = ok(await call('leden')).leden, bron = leden.find(l => l.id !== member.lidId);
  assert.ok(bron, JSON.stringify(leden));
  const taak = ok(await call('taak/maak', { titel: 'Synthetische overdracht', wie: bron.naam, idem: randomUUID() })).taak;
  assert.equal(taak.wieId, bron.id);
  const vandaag = new Date().toISOString().slice(0, 10);
  const artikel = ok(await call('kennis/schrijf', { titel: 'Synthetische werkinstructie', tekst: 'Controleer samen de proefopstelling.',
    soort: 'procedure', geldigTot: B.dagNa(vandaag, 365) })).artikel;
  const rij = async (token = owner) => {
    const b = ok(await call('overdracht/beeld', {}, token));
    const r = [...b.taken, ...b.overdrachten].find(x => x.id === taak.id);
    assert.ok(r, JSON.stringify(b)); return r;
  };
  const invoer = async (handeling, token = owner) => {
    const r = await rij(token);
    return { handeling, taakId: taak.id, bron: r.bron, versie: r.versie, overdrachtId: r.overdracht?.id,
      confirmationDigest: r.overdracht?.bevestigingen?.[handeling], van: vandaag, tot: B.dagNa(vandaag, 27),
      naarId: member.lidId, artikelId: artikel.id, toelichting: 'Samen de synthetische proef uitgevoerd.',
      capaciteit: true, getest: true, akkoord: true, idem: randomUUID() };
  };
  ok(await call('overdracht/wijzig', await invoer('voorstellen')));
  const neem = await invoer('aannemen', receiver), before = await rij();
  assert.equal(before.wieId, bron.id, 'offering does not move responsibility');
  for (const token of [owner, stranger, null]) {
    const denied = await call('overdracht/wijzig', neem, token);
    assert.ok([401, 403, 404].includes(denied.status), JSON.stringify(denied));
    assert.deepEqual(await rij(), before);
  }
  const forged = await call('overdracht/wijzig', { ...neem, actorId: member.lidId, lidId: member.lidId }, stranger);
  assert.ok([403, 404].includes(forged.status), JSON.stringify(forged));
  const foreign = ok(await api('/api/bedrijf/werkruimte/maak', { naam: 'Andere werkruimte', idem: randomUUID() }, stranger));
  const otherSpace = await call('overdracht/wijzig', { ...neem, werkruimte: foreign.werkruimte }, receiver);
  assert.equal(otherSpace.status, 403, JSON.stringify(otherSpace));
  const legacy = await call('overdracht/wijzig', { ...neem, lidToken: 'oude-token-is-geen-bevoegdheid' }, receiver);
  assert.equal(legacy.status, 400); assert.equal(legacy.body.code, 'WORKOS_LEGACY_TOKEN_REJECTED');
  for (const stand of ['closed', 'ambiguous']) {
    tenant(stand);
    for (const pad of ['overdracht/beeld', 'overdracht/wijzig']) {
      const closed = await call(pad, neem, receiver);
      assert.equal(closed.status, 403, JSON.stringify(closed));
      assert.equal(closed.body.code, 'WORKOS_WORKSPACE_FORBIDDEN');
    }
    tenant('open');
    assert.deepEqual(await rij(), before, 'closed or ambiguous tenant cannot change the transfer');
  }
  const bon = ok(await call('overdracht/wijzig', neem, receiver));
  const accepted = await rij();
  assert.equal(accepted.wieId, member.lidId);
  assert.equal(accepted.historie.length, 2);
  await stopHard(srv.child); srv = await startServer({ env });
  assert.deepEqual(ok(await call('overdracht/wijzig', neem, receiver)), bon, 'restart retry resolves the same receipt');
  assert.deepEqual(await rij(), accepted, 'retry leaves one responsible member and no extra history');
  tenant('closed');
  assert.equal((await call('overdracht/wijzig', neem, receiver)).status, 403, 'closed tenant blocks an old receipt');
  tenant('open');
  ok(await call('lid/rollen', { lidId: member.lidId, rollen: [], reden: 'Synthetische intrekking' }));
  const denied = await call('overdracht/wijzig', neem, receiver);
  assert.equal(denied.status, 403, JSON.stringify(denied));
  assert.equal(denied.body.ok, undefined, 'no successful historical receipt after role revocation');
  assert.equal((await rij()).wieId, member.lidId, 'revocation never silently reassigns completed work');
  ok(await api('/api/logout', {}, receiver));
  const loggedOut = await call('overdracht/beeld', {}, receiver);
  assert.ok([401, 403].includes(loggedOut.status), JSON.stringify(loggedOut));
});
