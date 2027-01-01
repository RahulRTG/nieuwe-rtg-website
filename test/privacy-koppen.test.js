'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
let middleware;
require('../server/opzet/koppen')({ app: { use(fn) { middleware = fn; } } });
for (const path of ['/api/privacy/export', '/api/member/find', '/api/supplier/metier/naam',
  '/api/pay/status', '/api/care/intake', '/api/rtgid/wie', '/api/onbekend', '/API/Member/Find']) {
  test('API krijgt vóór routering een private no-store standaard: ' + path, () => {
    const koppen = {}; let verder = false;
    middleware({ method: 'POST', path }, { set(k, v) { koppen[k] = v; } }, () => { verder = true; });
    assert.equal(koppen['Cache-Control'], 'private, no-store');
    assert.equal(verder, true);
  });
}
test('statische bestanden behouden hun afzonderlijke cachebeleid', () => {
  const koppen = {};
  middleware({ method: 'GET', path: '/shared/interface.js' }, { set(k, v) { koppen[k] = v; } }, () => {});
  assert.equal(koppen['Cache-Control'], undefined);
});
