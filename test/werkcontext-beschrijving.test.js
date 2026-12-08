'use strict';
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
