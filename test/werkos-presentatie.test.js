'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const lees = bestand => fs.readFileSync(path.join(__dirname, '..', bestand), 'utf8');

test('Werkhosts laden hun statische presentatie vóór hun eigen bediening', () => {
  const js = lees('public/shared/werkos.js');
  assert.doesNotMatch(js, /const CSS\s*=|createElement\(['"]style['"]\)|stijl\.textContent/);
  for (const app of ['backoffice', 'leverancier', 'personeel']) {
    const html = lees('public/apps/' + app + '.html');
    const volledig = require('../scripts/ontwerpsysteem').dsBereik(html, []).ds;
    const stijl = volledig ? '/ds/rtg-ds.css' : '/ds/componenten/werkos.css';
    assert.equal(html.split(stijl).length - 1, 1, app);
    const bediening = app === 'backoffice' ? '/apps/backoffice-panelen.js' : '/shared/werkos.js';
    assert.equal(html.split(bediening).length - 1, 1, app);
    assert.ok(html.indexOf(stijl) < html.indexOf(bediening), app);
    if (app === 'backoffice') {
      assert.ok(!html.includes('/shared/werkos.js'), 'backoffice heeft één paneeleigenaar');
      assert.ok(html.indexOf(bediening) < html.indexOf('/apps/backoffice.js'));
      assert.match(lees('public/apps/backoffice.js'), /RTGBackofficePanelen\.start\(/);
    }
    if (volledig) {
      assert.equal((lees('public/ds/rtg-ds.css').match(/@import url\("componenten\/werkos\.css"\)/g)||[]).length,1);
      assert.ok(!html.includes('/ds/componenten/werkos.css'), 'geen dubbele componentimport');
    }
  }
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
