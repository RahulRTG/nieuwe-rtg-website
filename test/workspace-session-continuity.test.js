/* De Workspace Identity Runtime geeft modules alleen een continuiteitsvraag.
   Het credential zelf blijft binnen de bestaande hostgrens. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

test('sessiecontinuiteit verandert bij accountwissel zonder credentialprojectie', () => {
  const opslag = new Map([['rtg_member_token', 'sessie-a']]);
  const window = { localStorage: { getItem: k => opslag.get(k) || null }, navigator: { onLine: true },
    addEventListener() {}, removeEventListener() {} };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../public/shared/interface/workspace-session.js'), 'utf8'), { window });
  const identity = window.RTGIdentityRuntime();
  assert.equal(identity.authenticated(), true);
  assert.equal(identity.sameSession(), true);
  assert.deepEqual(Object.keys(identity).sort(), ['actor', 'authenticated', 'headers', 'request', 'sameSession']);
  opslag.set('rtg_member_token', 'sessie-b');
  assert.equal(identity.authenticated(), true);
  assert.equal(identity.sameSession(), false);
  assert.equal(identity.headers().Authorization, undefined);
  assert.doesNotMatch(JSON.stringify(identity), /sessie-[ab]/);
});


test('native workspace-aanvragen blijven gebonden aan de startsessie en valideren het antwoord', async () => {
  let token = 'a', calls = 0, respond;
  const window = { localStorage: { getItem: () => token }, fetch: () => { calls++; return new Promise(r => { respond = r; }); } };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../public/shared/interface/workspace-session.js'), 'utf8'), { window });
  const identity = window.RTGIdentityRuntime();
  const old = identity.request('/api/notities/vink', {}); token = 'b'; respond({ ok: true, json: async () => ({ ok: true }) });
  await assert.rejects(old, e => e.status === 401 && e.outcome === 'unknown');
  await assert.rejects(identity.request('/api/notities/vink', {}), e => e.outcome === 'blocked'); assert.equal(calls, 1);
  const current = window.RTGIdentityRuntime(), malformed = current.request('/api/notities/vink', {});
  respond({ ok: true, json: async () => { throw new SyntaxError('invalid-json'); } });
  await assert.rejects(malformed, /invalid-json/);
});
