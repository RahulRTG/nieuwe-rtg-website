'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const lees = bestand => fs.readFileSync(path.join(__dirname, '..', bestand), 'utf8');

test('WerkOS en het kantoor hebben ieder één centrale DS-presentatie', () => {
  const js = lees('public/shared/werkos.js');
  assert.doesNotMatch(js, /const CSS\s*=|createElement\(['"]style['"]\)|stijl\.textContent/);
  const ds = lees('public/ds/rtg-ds.css');
  assert.equal((ds.match(/@import url\("componenten\/werkos\.css"\)/g) || []).length, 1);
  for (const app of ['leverancier', 'personeel']) {
    const html = lees('public/apps/' + app + '.html');
    assert.equal((html.match(/\/ds\/rtg-ds\.css/g) || []).length, 1, app);
    assert.doesNotMatch(html, /\/ds\/componenten\/werkos\.css/, 'geen dubbele stijleigenaar: ' + app);
    assert.ok(html.indexOf('/ds/rtg-ds.css') < html.indexOf('/shared/werkos.js'), app);
  }
  const kantoor = lees('public/apps/backoffice.html');
  assert.match(kantoor, /ds-backoffice/);
  assert.equal((kantoor.match(/\/ds\/rtg-ds\.css/g) || []).length, 1);
  assert.match(ds, /@import url\("componenten\/backoffice\.css"\)/);
  assert.doesNotMatch(kantoor, /\/shared\/werkos\.js/);
  assert.ok(kantoor.indexOf('/ds/rtg-ds.css') < kantoor.indexOf('/apps/backoffice-panelen.js'));
});

test('WerkOS CSS bevat de werktafel, drie bedieningslagen, bordschil en reduced motion', () => {
  const js = lees('public/shared/werkos.js');
  const css = lees('public/ds/componenten/werkos.css');
  assert.match(css, /@layer rtg\.component/);
  assert.match(js, /classList\.add\('ds-werkos'/);
  for (const selector of ['.wos-grid', '.wos-rail', '.wos-top-context', '.wos-dock', '.wos-zoek', '.wos-bord'])
    assert.match(css, new RegExp(selector.replace('.', '\\.')));
  assert.match(css, /prefers-reduced-motion:no-preference/);
  assert.match(css, /safe-area-inset-bottom/);
});
