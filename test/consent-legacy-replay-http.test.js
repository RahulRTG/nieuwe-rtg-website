'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const express = require('../server/web');
const { maakRelaties } = require('../server/kern/consent-relaties');
const deferred = () => { let resolve; const promise = new Promise(r => resolve = r); return { promise, resolve }; };
test('real Consent HTTP pending replay stops when session authority is revoked during owner wait', async t => {
  const app = express(); app.use(express.json());
  const entered = deferred(), waiting = deferred(), release = deferred();
  let active = true, effects = 0, requests = 0;
  const consentVan = () => ({ ok: true, toestemmingen: [{ id: 'a', laag: 'legacy', partij: 'rtg', intrekbaar: true }] });
  const consentIntrek = async () => { effects++; entered.resolve(); await release.promise; return { ok: true }; };
  require('../server/routes/consent')({ app, consentVan, consentIntrek,
    ...maakRelaties({ consentVan, consentIntrek }),
    auth: (req, res, next) => {
      if (!active) return res.status(401).json({ error: 'revoked' });
      const ordinal = ++requests;
      req.session = { key: 'synthetic-owner' }; req.documentSessionBinding = 'synthetic-session';
      req.documentAuthority = () => { if (ordinal === 2) waiting.resolve(); return active; }; next();
    }
  });
  const server = await new Promise(resolve => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
  t.after(() => new Promise(resolve => server.close(resolve)));
  const post = () => fetch('http://127.0.0.1:' + server.address().port + '/api/toestemming/relatie/sluit', {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'Idempotency-Key': 'legacy-operation-1', Authorization: 'Bearer synthetic' },
    body: JSON.stringify({ partij: 'rtg' }) });
  const first = post(); await entered.promise;
  const second = post(); await waiting.promise;
  active = false; release.resolve();
  assert.equal((await first).status, 401); assert.equal((await second).status, 401);
  assert.equal(effects, 1);
});
