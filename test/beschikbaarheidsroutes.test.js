'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const mount = require('../server/opzet/beschikbaarheidsroutes');

for (const omgeving of ['production', 'development', 'test']) {
  test('opzettelijke storingsroutes bestaan uitsluitend in test: ' + omgeving, t => {
    const oud = process.env.NODE_ENV;
    t.after(() => { if (oud === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = oud; });
    process.env.NODE_ENV = omgeving;
    const routes = [];
    mount({ app: { get: pad => routes.push(pad), post: pad => routes.push(pad) } });
    assert.deepEqual(routes.filter(pad => pad.startsWith('/api/test/')),
      omgeving === 'test' ? ['/api/test/bug', '/api/test/crash'] : []);
    assert.ok(routes.includes('/api/health') && routes.includes('/api/ready'));
  });
}
