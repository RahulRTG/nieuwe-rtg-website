'use strict';
/* WerkOS-contextidentiteit blijft gelijk bij het losmaken van de broker.
   De vaste ids bewaken bestaande previews; de laadproef bewijst de grens. */
const test = require('node:test'), assert = require('node:assert/strict'), crypto = require('node:crypto');
const contexts = require('../server/kern/experience/contexts');
const invoer = () => ({ crypto, key: 'user-42', workspace: { code: 'WALFA', naam: 'Alfa' },
  member: { id: 'lid-1', lidToken: 'nooit-meesturen' }, roles: ['projectleider'], rights: ['project', 'kennis'] });
test('werkcontext bindt actor, werkruimte en lidmaatschap zonder privé-actierechten', () => {
  const p = invoer(), a = contexts.werkruimteBeschrijving(p);
  assert.equal(a.world, 'work'); assert.deepEqual(a.authorityScope, []);
  assert.equal(a.authorizationClaim, false); assert.equal(a.brokerEnabled, false);
  assert.doesNotMatch(JSON.stringify(a), /user-42|nooit-meesturen/);
  for (const wijzig of [{ key: 'user-43' }, { workspace: { code: 'WBRAVO' } }, { member: { id: 'lid-2' } }])
    assert.notEqual(contexts.werkruimteBeschrijving({ ...p, ...wijzig }).id, a.id);
  const prive = contexts({ crypto, kern: {} }).voor(p.key, 'work')[0];
  assert.notEqual(a.id, prive.id);
  assert.notEqual(contexts({ crypto, kern: {} }).kies(p.key, 'work', a.id).id, a.id,
    'een beschrijving wordt niet stilzwijgend een geactiveerde brokercontext');
});
test('naam verandert de identiteit niet; actuele rechten en leesmodus veranderen de revisie', () => {
  const p = invoer(), a = contexts.werkruimteBeschrijving(p);
  const naam = contexts.werkruimteBeschrijving({ ...p, workspace: { ...p.workspace, naam: 'Nieuwe naam' } });
  assert.equal(naam.id, a.id); assert.equal(naam.authorityRevision, a.authorityRevision);
  assert.equal(contexts.werkruimteBeschrijving({ ...p, rights: ['kennis', 'project', 'project'] }).authorityRevision, a.authorityRevision);
  for (const wijzig of [{ roles: [] }, { rights: [] }, { readOnly: true }]) {
    const b = contexts.werkruimteBeschrijving({ ...p, ...wijzig });
    assert.equal(b.id, a.id); assert.notEqual(b.authorityRevision, a.authorityRevision);
  }
  assert.equal(contexts.werkruimteBeschrijving({ ...p, key: null }), null);
  assert.equal(contexts.werkruimteBeschrijving({ ...p, member: {} }), null);
});
test('het WerkOS-startscherm kan laden zonder een Experience-brokerdomein', () => {
  const { spawnSync } = require('node:child_process');
  const uit = spawnSync(process.execPath, ['-e', `
    const Module = require('node:module'), laden = Module._load;
    Module._load = function(naam, parent, main) {
      const pad = Module._resolveFilename(naam, parent);
      if (pad.includes('/server/kern/experience/')) throw Error('Startscherm leunt op Experience: ' + pad);
      return laden.call(this, naam, parent, main);
    };
    require('./server/bedrijf/start');
  `], { cwd: require('node:path').join(__dirname, '..'), encoding: 'utf8' });
  assert.equal(uit.status, 0, uit.stderr);
});
test('de echte startprojectie en bestaande privéscope behouden hun contextidentiteit', () => {
  const p = invoer(), g = { w: p.workspace, l: { ...p.member, rtgKey: p.key }, rechten: p.rights };
  const sctx = { app: { post() {} }, werkPoort: () => g, dag: () => '2026-12-09',
    rollenVan: () => p.roles, crypto };
  require('../server/bedrijf/start')(sctx);
  const c = sctx.startBeeld(g).context;
  assert.deepEqual(c, { id: 'ctx_7f5e7c7bd0051b7c4eee', world: 'work', type: 'workspace', label: 'Alfa',
    bindings: { workspace: { domain: 'work', type: 'workspace', id: 'WALFA' },
      membership: { domain: 'work', type: 'membership', id: 'lid-1' } },
    authorityScope: [], authorizationClaim: false, brokerEnabled: false,
    authoritySource: 'workos.roles', authorityRevision: 'a_143421c2f67b75d34c09' });
  assert.deepEqual(c, contexts.werkruimteBeschrijving(p));
  assert.equal(contexts({ crypto, kern: {} }).voor(p.key, 'living')[0].id, 'ctx_60376e7702bc82eb19bf');
});
test('de bestaande hashtekst behoudt weglaten van undefined velden en null in arrays', () => {
  const { tekst } = require('../server/kern/experience/canon');
  assert.equal(tekst({ z: undefined, a: [undefined, NaN, null, { b: 2, a: 1 }], tekst: 'é' }),
    '{"a":[null,null,null,{"a":1,"b":2}],"tekst":"é"}');
});
