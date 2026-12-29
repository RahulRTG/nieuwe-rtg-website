'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
for (const staff of [false, true]) test((staff ? 'staff' : 'lid') + ': herbevestiging gebruikt eigen sessie en wacht op opslag', async () => {
  const routes = new Map(), antwoorden = []; let args, vrij;
  const ctx = { app: { post(p, ...f) { routes.set(p, f.at(-1)); } }, auth() {}, supplierAuth() {}, ervaringLid: {}, idGeverifieerd: () => false,
    fluister: { fluisterVergeet: (...a) => { args = a; return new Promise(r => { vrij = r; }); } } };
  require(staff ? '../server/routes/staff/dienst-fluister' : '../server/routes/member/persoonlijk')(ctx);
  const id = '1c2b93a8-8087-4a80-8c30-6f6b9f4dc507';
  const p = routes.get('/api/' + (staff ? 'staff/' : '') + 'fluister/vergeet')({ session: { key: 'user-17' }, supplier: { code: 'TEST' }, actor: { staffId: '17' },
    body: { key: 'ander', wat: 'bevestig', wisOntvangst: id } }, { status() { return this; }, json(v) { antwoorden.push(v); } });
  assert.deepEqual(args, [staff ? 'staff:TEST:17' : 'user-17', 'bevestig', undefined, id]);
  assert.deepEqual(antwoorden, []); vrij({ ok: true, herbevestigd: true }); await p;
  assert.deepEqual(antwoorden, [{ ok: true, herbevestigd: true }]);
});
