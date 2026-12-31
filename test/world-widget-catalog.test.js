'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const widget = require('../scripts/world-widgets');
const identity = require('../public/shared/rtg-world-identity');
test('widget titles decode each HTML entity exactly once', () => {
  assert.equal(widget.clean('<b>Life&nbsp;&amp; Work</b>'), 'Life & Work');
  assert.equal(widget.clean('&amp;nbsp; &amp;amp;'), '&nbsp; &amp;');
});
test('widget catalog stays derived, covers the approved atlas and points only to existing app routes', () => {
  assert.equal(fs.readFileSync(widget.DOEL, 'utf8'), widget.bouw());
  const apps = widget.gegevens();
  assert.ok(apps.length >= Object.values(identity.MANIFEST).flat().length - identity.REDIRECTS.length);
  assert.equal(new Set(apps.map(a => a.id)).size, apps.length);
  for (const app of apps) {
    assert.ok(fs.existsSync(path.join(__dirname, '../public', app.url.split(/[?#]/)[0])), app.url);
    assert.ok(identity.VALUES.includes(app.world), app.url);
    assert.equal(app.maturity, 'L0', 'catalog availability does not imply native domain integration');
  }
  for (const url of Object.keys(require('../scripts/world-widget-design.json'))) assert.ok(apps.some(a => a.url === url), url);
});

test('iedere catalogusingang valt onder hetzelfde contract en de bestaande domeineigenaar', () => {
  const catalog = JSON.parse(fs.readFileSync(widget.DOEL, 'utf8'));
  const owners = require('../SCHERMEIGENAAR.json');
  assert.deepEqual(catalog.livingWidget, { version: 1, required: true, runtime: 'RTGModuleSDK', qualification: require('../experience-architecture/coverage-contract.json').livingWidgetChecks, requirements: [
    'owner-data', 'owner-actions', 'work-continuity', 'access-boundary',
    'rahul-context-consent', 'bounded-background-work', 'adaptive-surface', 'candidate-evidence'
  ] });
  for (const app of catalog.apps) {
    const source = owners.schermen[app.url.split(/[?#]/)[0].slice(1)];
    assert.equal(app.owner.capability, source.capability, app.id);
    assert.equal(app.owner.url, '/' + owners.capabilities[source.capability], app.id);
    assert.equal(app.owner.role, source.rol, app.id);
    assert.equal(app.maturity, 'L0', 'eigenaarschap is geen bewijs van een complete widget');
  }
  assert.throws(() => widget.eigenaar({ schermen: {}, capabilities: {} }, '/apps/nieuw.html'), /Missing living-widget owner/);
  assert.throws(() => widget.eigenaar({ schermen: { 'apps/nieuw.html': { capability: 'unknown' } }, capabilities: {} }, '/apps/nieuw.html'), /Missing living-widget owner/);
});
