'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), crypto = require('node:crypto');
function stand() {
  const contexten = require('../server/kern/experience/contexts')({ kern: {}, crypto });
  const g = { w: { code: 'W', naam: 'Werk' }, l: { id: 'L', rtgKey: 'user-42', status: 'actief' }, rechten: ['project'] };
  return { contexten, g };
}
test('zakelijke scope behoudt de bestaande context-id maar nooit persoonlijke actierechten', () => {
  const { contexten: c, g } = stand(), prive = c.kies('user-42', 'work');
  const beschrijving = require('../server/kern/experience/contexts').werkruimteBeschrijving({ crypto,
    key: 'user-42', workspace: g.w, member: g.l, rights: g.rechten });
  const waarde = c.metWerkruimte('user-42', g, context => {
    assert.equal(context.id, beschrijving.id); assert.notEqual(context.id, prive.id);
    assert.equal(c.huidigeWerkruimte(), g);
    assert.deepEqual(c.voor('user-42', 'work'), [context]);
    assert.deepEqual(context.authorityScope, ['world.read', 'workos.command.execute']);
    assert.deepEqual(c.voor('user-42', 'living'), []);
    assert.deepEqual(c.voor('user-99', 'work'), []);
    assert.equal(c.kies('user-99', 'work'), null);
    return 'uitkomst';
  });
  assert.equal(waarde, 'uitkomst'); assert.equal(c.huidigeWerkruimte(), null);
  assert.deepEqual(c.kies('user-42', 'work'), prive);
  assert.equal(c.voor('user-42', 'work').some(x => x.authorityScope.includes('workos.command.execute')), false);
});
test('zonder actuele actorbinding geen scope; alleen-lezen geeft geen zakelijke actiemacht', () => {
  for (const wijzig of [g => { g.l.rtgKey = 'user-99'; }, g => { g.l.status = 'uitdienst'; },
    g => { g.directie = true; }, g => { g.rechten = null; }]) {
    const { contexten: c, g } = stand(); wijzig(g);
    assert.throws(() => c.metWerkruimte('user-42', g, () => assert.fail('geen callback')), /WorkOS-context/);
  }
  for (const wijzig of [g => { g.rechten = []; }, g => { g.alleenLezen = true; }]) {
    const { contexten: c, g } = stand(); wijzig(g);
    c.metWerkruimte('user-42', g, context => {
      assert.deepEqual(context.authorityScope, ['world.read']); assert.equal(context.brokerEnabled, false);
    });
  }
});
test('geneste scopes en asynchrone voortzettingen kunnen geen zakelijke context meenemen', async () => {
  const { contexten: c, g } = stand();
  c.metWerkruimte('user-42', g, () => {
    assert.throws(() => c.metWerkruimte('user-42', g, () => {}), /geneste/);
    assert.equal(c.huidigeWerkruimte(), g);
  });
  let vervolg;
  assert.throws(() => c.metWerkruimte('user-42', g, () => {
    vervolg = Promise.resolve().then(() => assert.throws(() => c.kies('user-42', 'work'), /gesloten/));
    return vervolg;
  }), /synchrone/);
  await vervolg;
  assert.equal(c.huidigeWerkruimte(), null);
  assert.throws(() => c.metWerkruimte('user-42', g, () => { throw Error('fout'); }), /fout/);
  assert.equal(c.huidigeWerkruimte(), null);
});

test('de echte zakelijke adapter werkt alleen binnen de serverafgeleide scope', () => {
  const { contexten: c, g } = stand(); g.l.naam = 'Pia';
  const werkCommand = require('../server/bedrijf/handeling')({ app: { post() {} }, kern: { bijeen() {} },
    crypto, rid: n => crypto.randomBytes(n).toString('hex'), nu: () => new Date().toISOString(),
    schoon: (v, n) => String(v || '').trim().slice(0, n), zetWie() {}, log() {},
    save() { assert.fail('geen losse schrijfactie'); } });
  const adapter = require('../server/kern/experience/action-workos')({ crypto,
    bedrijfVoor: () => ({ werkCommand }), werkContext: c.huidigeWerkruimte });
  let preview, context;
  c.metWerkruimte('user-42', g, ctx => {
    context = ctx;
    preview = adapter.prepare({ key: 'user-42', world: 'work', context,
      parameters: { bedoeling: 'maak taak Controle' } });
    assert.equal(preview.ok, true); assert.equal(g.w.taken, undefined);
  });
  assert.equal(adapter.execute({ key: 'user-42', context, preview }).status, 403);
  c.metWerkruimte('user-42', g, ctx => {
    assert.equal(ctx.id, context.id);
    const uit = adapter.execute({ key: 'user-42', context: ctx, preview });
    assert.equal(uit.ok, true); assert.equal(uit.result.actiebon.planId, preview.parameters.planId);
  });
  assert.equal(Object.keys(g.w.taken).length, 1);
});

function commitStand() {
  const req = { session: { key: 'user-42', account: { actief: 1 } }, documentAuthority: () => true };
  let vrij, aangekomen, writes = 0, calls = 0;
  const wacht = new Promise(r => { aangekomen = r; }), slot = new Promise(r => { vrij = r; });
  const commit = require('../server/bedrijf/experience-commit')({
    kern: { accounts: { isActief: a => a.actief === 1 } },
    werkPoort: () => ({ l: { rtgKey: 'user-42' } })
  }, { productie: true, metCollectieContext: (q, _r, _v, f) => f(q) },
  async (_vorm, fn) => { calls++; aangekomen(); await slot; return fn({ tenants: {}, werkruimtes: {} }); });
  return { req, vrij, wacht, run: () => commit(req, () => { writes++; return { ok: true }; }),
    telling: () => ({ calls, writes }) };
}
const ongeldigeBronnen = [undefined, null, false, () => false, () => ({}), () => 'ja', async () => true,
  () => { throw Error('bron onbereikbaar'); }];
for (const [i, bron] of ongeldigeBronnen.entries()) test('zakelijke commit weigert onbekend of niet expliciet gezag ' + i, async () => {
  const h = commitStand(); h.req.documentAuthority = bron; h.vrij();
  assert.equal((await h.run()).status, 401);
  assert.deepEqual(h.telling(), { calls: 0, writes: 0 }, 'geen opslagwerk zonder expliciete actuele bevoegdheid');
});
for (const [naam, wijzig] of [
  ['controle ontbreekt', q => { delete q.documentAuthority; }],
  ['nieuwe controle', q => { q.documentAuthority = () => true; }],
  ['nieuwe sessie', q => { q.session = structuredClone(q.session); }],
  ['andere sleutel', q => { q.session.key = 'user-99'; }],
  ['ander account', q => { q.session.account = { actief: 1 }; }]
]) test('zakelijke commit bindt oorspronkelijke bevoegdheid tijdens wachten: ' + naam, async () => {
  const h = commitStand(), uit = h.run(); await h.wacht; wijzig(h.req); h.vrij();
  assert.equal((await uit).status, 401);
  assert.deepEqual(h.telling(), { calls: 1, writes: 0 }, 'geen domeineffect na verwisselde bevoegdheid');
});
test('zakelijke commit behoudt expliciet gezag en heropent een geconstateerde intrekking niet', async () => {
  const h = commitStand(); h.vrij();
  assert.equal((await h.run()).body.ok, true); assert.equal(h.telling().writes, 1);
  let open = true; h.req.documentAuthority = () => open;
  const guard = require('../server/bedrijf/experience-commit').bindBevoegdheid(h.req);
  assert.equal(guard(), true); open = false; assert.equal(guard(), false);
  open = true; assert.equal(guard(), false);
});
