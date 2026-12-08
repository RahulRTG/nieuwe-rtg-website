'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), crypto = require('node:crypto');
function fixture() {
  const sctx = { app: { post() {} }, werkPoort() {}, dag: () => '2026-12-08',
    rollenVan: l => l.rollen || [], crypto };
  require('../server/bedrijf/start')(sctx);
  const g = { w: { code: 'W/A', naam: 'Werk', leden: {} },
    l: { id: 'L1', rtgKey: 'user-42', naam: 'Codenaam', rollen: ['projectleider'] },
    rechten: ['project'] };
  const verboden = () => { throw Error('persoonlijke bron mag niet worden gelezen'); };
  const p = require('../server/kern/experience/projections')({ crypto,
    kern: { neiging: { lees: verboden }, kantoorwereld: { werkdag: verboden } },
    contexten: { kies: verboden }, attention: { uit: verboden },
    manifesten: require('../server/kern/experience/manifesten') });
  return { g, view: () => sctx.startBeeld(g, 'werkruimte'),
    projection: () => p.projecteer({ key: 'user-42', world: 'work', workspaceView: sctx.startBeeld(g, 'werkruimte') }) };
}
test('werkstart, bonnen en Experience delen dezelfde actuele commando-inventaris', () => {
  const f = fixture(), voor = JSON.stringify(f.g);
  const a = f.projection();
  assert.deepEqual(a.view.command.actions, [{ id: 'taak.maak', wat: 'een taak aanmaken', recht: 'project' }]);
  let bon;
  require('../server/bedrijf/handeling-bonnen')({ werkPoort: () => f.g })({ body: {} }, { json: b => { bon = b; } });
  assert.deepEqual(a.view.command.actions, bon.kan);
  assert.deepEqual(f.view().commandHandelingen, bon.kan);
  assert.equal(a.view.command.entryPoint, '/apps/werk.html?werkruimte=W%2FA');
  assert.equal(a.view.command.owner, 'workos.command');
  assert.equal(a.view.command.confirmationRequired, true);
  assert.equal(a.view.command.brokerEnabled, false);
  assert.deepEqual(a.context.authorityScope, []);
  assert.equal(JSON.stringify(f.g), voor, 'ontdekken maakt geen plan of mutatie');
  a.view.command.actions[0].id = 'vervalst';
  assert.equal(f.projection().view.command.actions[0].id, 'taak.maak');
});
test('rechtenintrekking en alleen-lezen verwijderen acties en veranderen de projectiehash', () => {
  const f = fixture(), basis = f.projection();
  f.g.rechten = ['service'];
  const service = f.projection();
  assert.deepEqual(service.view.command.actions.map(a => a.id), ['ticket.maak']);
  assert.notEqual(service.snapshotHash, basis.snapshotHash);
  f.g.alleenLezen = true;
  const lezen = f.projection();
  assert.deepEqual(lezen.view.command.actions, []);
  assert.notEqual(lezen.snapshotHash, service.snapshotHash);
  f.g.alleenLezen = false; f.g.rechten = [];
  assert.deepEqual(f.projection().view.command.actions, []);
});
test('de gedeelde inventaris behoudt de directiegrens en weigert onvolledige toegang', () => {
  const { beschikbareHandelingen } = require('../server/bedrijf/handeling-lijst');
  assert.deepEqual(beschikbareHandelingen(null), []);
  assert.deepEqual(beschikbareHandelingen({ directie: true }), []);
  assert.deepEqual(beschikbareHandelingen({ directie: true, rechten: [], alleenLezen: true }), []);
  assert.deepEqual(beschikbareHandelingen({ directie: true, rechten: [] }).map(a => a.id),
    ['regel.zet', 'taak.maak', 'ticket.maak']);
});
