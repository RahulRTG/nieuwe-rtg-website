// @rtg-registercontrole
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs');
const { sourceMap, reconcile, build, controleerStructuur } = require('../scripts/widget-afbouw');
function fixture() {
  const app = { id: 'reisboek', name: 'Reisboek', url: '/apps/reisboek.html', world: 'travel', worlds: ['travel'], type: 'travel' };
  const owners = { capabilities: { reis: 'apps/reisboek.html' }, schermen: { 'apps/reisboek.html': { capability: 'reis', rol: 'eigenaar', doel: 'Mijn reis vervolgen', doelgroep: 'lid' } } };
  const experience = { candidateCommit: 'voorbeeld', logicalApps: [], screens: [{ route: app.url, id: 'screen:' + app.url,
    qualificationPlan: { qualification: 'PROVEN' }, signature: { value: { humanTasks: ['Vervolg de reis'] } } }] };
  const baseline = { apps: [app] }, catalog = { apps: [{ ...app }] };
  return { baseline, catalog, owners, experience, run: (exists = () => true) => reconcile(baseline, catalog, owners, experience, { reisboek: '/api/reisboek' }, exists) };
}
test('een verdwenen ingang blijft onderdeel van de oorspronkelijke scope', () => {
  const f = fixture(); f.catalog.apps = [];
  const r = f.run(); assert.equal(r.summary.union, 1); assert.equal(r.summary.removed, 1);
  assert.ok(r.apps[0].blockers.includes('CATALOG_ENTRY_REMOVED')); assert.equal(r.apps[0].compactSource, null);
  assert.deepEqual(r.unmappedCompactSources, ['reisboek']);
});
test('verplaatsen en nieuwe ingangen worden zichtbaar zonder historische identiteit te overschrijven', () => {
  const f = fixture(); f.catalog.apps[0].url = '/apps/ander.html'; f.catalog.apps.push({ ...f.baseline.apps[0], id: 'extra', url: '/apps/extra.html' });
  const r = f.run(); assert.equal(r.summary.added, 1); assert.equal(r.summary.changed, 1);
  const moved = r.apps.find(x => x.id === 'reisboek'); assert.equal(moved.previousUrl, '/apps/reisboek.html');
  assert.ok(moved.blockers.includes('ENTRY_MOVED_REVIEW')); assert.ok(moved.blockers.includes('OWNER_REVIEW'));
});
test('deelapps erven nooit hoofdtaak of groen bewijs van het hoofdscherm', () => {
  const f = fixture(); f.catalog.apps.push({ ...f.baseline.apps[0], id: 'reisboek-deel', url: '/apps/reisboek.html#deel' });
  const r = f.run(), sub = r.apps.find(x => x.id === 'reisboek-deel');
  assert.equal(sub.parentTask, 'Mijn reis vervolgen'); assert.equal(sub.mainTask, null); assert.equal(sub.compactSource, null);
  assert.deepEqual(sub.declaredBrowserTasks, []); assert.ok(sub.blockers.includes('SUBAPP_TASK_REVIEW'));
  assert.equal(sub.evidenceReferences.screenQualification, 'PROVEN'); assert.equal(sub.evidenceReferences.inheritsScreenQualification, false);
  assert.ok(r.apps.every(x => x.widgetQualification === 'NOT_AUDITED'));
});
test('ontbrekende bronnen en dubbele identiteit kunnen geen volledige inventaris suggereren', () => {
  const f = fixture(); f.experience.screens = []; const r = f.run(() => false);
  assert.ok(r.apps[0].blockers.includes('SCREEN_MISSING')); assert.ok(r.apps[0].blockers.includes('OWNER_REVIEW'));
  assert.ok(r.apps[0].blockers.includes('SCREEN_EVIDENCE_MISSING'));
  f.catalog.apps.push(f.catalog.apps[0]); assert.throws(() => f.run(), /dubbele identiteit/);
});
test('bronkaartwijzigingen falen expliciet in plaats van verbindingen stil weg te tellen', () => {
  assert.deepEqual(sourceMap("var sources = {reisboek: '/api/reisboek'}; var family = {'foundation-agenda': '/api/gezin'};"), { reisboek: '/api/reisboek', 'foundation-agenda': '/api/gezin' });
  assert.throws(() => sourceMap("var sources = {reisboek: kies()}; var family = {'foundation-agenda': '/api/gezin'};"), /onbekende vorm/);
  assert.throws(() => sourceMap('const sources = {};'), /niet herkenbaar/);
});
test('de actuele inventaris blijft afgeleid en bewaart de historische nulmeting', () => {
  const original = JSON.parse(fs.readFileSync('docs/widget-inventaris.json', 'utf8')), text = build(), built = JSON.parse(text);
  const { afbouw, ...baseline } = built, { afbouw: previous, ...old } = original;
  controleerStructuur(afbouw, baseline);
  assert.deepEqual(baseline, old); assert.equal(new Set(afbouw.apps.map(x => x.id)).size, afbouw.apps.length);
  assert.equal(fs.readFileSync('docs/widget-inventaris.json', 'utf8'), text,
    'Widgetinventaris is verouderd; draai npm run experience:coverage:write voor beide afhankelijke registers.');
  for (const row of afbouw.apps) assert.ok(row.nextAudit && row.widgetQualification === 'NOT_AUDITED');
});

test('structurele ratel weigert verdwenen schermen en nieuwe ononderzochte deelapps', () => {
  const f = fixture();
  assert.doesNotThrow(() => controleerStructuur(f.run(), f.baseline));
  assert.throws(() => controleerStructuur(f.run(() => false), f.baseline), /SCREEN_MISSING/);
  f.catalog.apps.push({ ...f.baseline.apps[0], id:'nieuw-deel', url:'/apps/reisboek.html#nieuw' });
  assert.throws(() => controleerStructuur(f.run(), f.baseline), /SUBAPP_TASK_REVIEW/);
  const historical = { ...f.catalog.apps[1] }; f.baseline.apps.push(historical);
  assert.doesNotThrow(() => controleerStructuur(f.run(), f.baseline));
  f.catalog.apps = [];
  assert.throws(() => controleerStructuur(f.run(), f.baseline), /CATALOG_ENTRY_REMOVED/);
});
