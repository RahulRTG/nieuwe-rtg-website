'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const express = require('../server/web');
const { maakRelaties } = require('../server/kern/consent-relaties');
const deferred = () => { let resolve; const promise = new Promise(r => resolve = r); return { promise, resolve }; };
for (const mutationPath of ['/api/toestemming/intrek', '/api/toestemming/relatie/sluit'])
test('real Consent HTTP pending replay stops during owner wait: ' + mutationPath, async t => {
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
  const post = () => fetch('http://127.0.0.1:' + server.address().port + mutationPath, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'Idempotency-Key': 'legacy-operation-1', Authorization: 'Bearer synthetic' },
    body: JSON.stringify(mutationPath.endsWith('/intrek') ? { laag: 'legacy', id: 'a' } : { partij: 'rtg' }) });
  const first = post(); await entered.promise;
  const second = post(); await waiting.promise;
  active = false; release.resolve();
  assert.equal((await first).status, 401); assert.equal((await second).status, 401);
  assert.equal(effects, 1);
});

test('both legacy mutation routes retain configured four-key windows and recheck authority', async t => {
  const originalNow = Date.now; let now = originalNow(), active = true, granted = true;
  Date.now = () => now;
  t.after(() => { Date.now = originalNow; });
  const app = express(); app.use(express.json());
  const consentVan = () => ({ ok: true, toestemmingen: granted ?
    [{ id: 'a', laag: 'legacy', partij: 'rtg', intrekbaar: true }] : [] });
  const consentIntrek = () => { granted = false; return { ok: true }; };
  require('../server/routes/consent')({ app, consentVan, consentIntrek,
    ...maakRelaties({ consentVan, consentIntrek }),
    auth: (req, res, next) => {
      if (!active) return res.status(401).json({ error: 'revoked' });
      req.session = { key: 'synthetic-owner' }; req.documentSessionBinding = 'synthetic-session';
      req.documentAuthority = () => active; next();
    }
  });
  const server = await new Promise(resolve => { const s = app.listen(0, () => resolve(s)); });
  t.after(() => new Promise(resolve => server.close(resolve)));
  for (const route of ['/api/toestemming/intrek', '/api/toestemming/relatie/sluit']) {
    for (const mode of ['header', 'idem', 'idempotentieSleutel', 'idempotencyKey']) {
      const start = now += 2 * 86400000, ttl = mode === 'idempotencyKey' ? 600000 : 86400000;
      const key = 'clock-operation-' + mode + '-' + route, content = route.endsWith('/intrek') ?
        { laag: 'legacy', id: 'a' } : { partij: 'rtg' };
      const post = async changed => {
        const r = await fetch('http://127.0.0.1:' + server.address().port + route, {
          method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer synthetic',
            ...(mode === 'header' ? { 'Idempotency-Key': key } : {}) },
          body: JSON.stringify({ ...content, ...(changed || {}), ...(mode === 'header' ? {} : { [mode]: key }) }) });
        return { status: r.status, body: await r.json() };
      };
      granted = true; assert.equal((await post()).status, 200); assert.equal(granted, false);
      now = start + ttl - 1; granted = true;
      const retry = await post(); assert.equal(retry.status, 200); assert.equal(retry.body.herhaald, true);
      assert.equal(granted, true, route + ' ' + mode + ' must preserve later grant inside window');
      const different = await post(route.endsWith('/intrek') ? { id: 'b' } : { partij: 'other' });
      assert.equal(different.status, 409); assert.equal(granted, true);
      active = false; assert.equal((await post()).status, 401); assert.equal(granted, true); active = true;
      now = start + ttl + 1;
      assert.equal((await post()).status, 200); assert.equal(granted, false, 'expired legacy command executes anew');
    }
  }
});

test('Consent adapter boundary table keeps normalized keys and owner classification consistent', async t => {
  const app = express(); app.use(express.json());
  let effects = 0, dropEffects = 0, mixed = false;
  const { consentIntrek } = require('../server/kern/consent')({ kern: {
    toestelIntrek: () => ({ ok: true, effect: ++effects }),
    bestanden: { drop: { execute: () => ({ ok: true, effect: ++dropEffects }) } }
  } });
  const consentVan = () => ({ ok: true, toestemmingen: [
    { id: 'a', laag: 'toestel', partij: 'rtg', intrekbaar: true },
    ...(mixed ? [{ id: 'd', laag: 'rtg-drop', partij: 'rtg', intrekbaar: true }] : [])
  ] });
  require('../server/routes/consent')({ app, consentVan, consentIntrek,
    ...maakRelaties({ consentVan, consentIntrek }),
    auth: (req, res, next) => {
      req.session = { key: 'synthetic-owner' }; req.documentSessionBinding = 'synthetic-session';
      req.documentAuthority = () => true; next();
    }
  });
  const server = await new Promise(resolve => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
  t.after(() => new Promise(resolve => server.close(resolve)));
  async function post(route, content, mode, key) {
    const r = await fetch('http://127.0.0.1:' + server.address().port + route, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer synthetic',
        ...(mode === 'header' ? { 'Idempotency-Key': key } : {}) },
      body: JSON.stringify({ ...content, ...(mode === 'header' ? {} : { [mode]: key }) }) });
    return { status: r.status, body: await r.json() };
  }
  await t.test('normalized key aliases', async () => {
  for (const route of ['/api/toestemming/intrek', '/api/toestemming/relatie/sluit']) {
    const content = route.endsWith('/intrek') ? { laag: 'toestel', id: 'a' } : { partij: 'rtg' };
    for (const firstMode of ['header', 'idem', 'idempotentieSleutel', 'idempotencyKey']) {
      const key = 'normalized-operation-' + firstMode + '-' + effects;
      assert.equal((await post(route, content, firstMode, ' ' + key + ' ')).status, 200);
      const before = effects;
      for (const mode of ['header', 'idem', 'idempotentieSleutel', 'idempotencyKey']) {
        const replay = await post(route, content, mode, key);
        assert.equal(replay.status, 200, 'normalized alias must replay');
        assert.equal(replay.body.herhaald, true, 'normalized alias must reuse receipt');
        assert.equal(effects, before, 'alias retry must not repeat owner effect');
        const changed = route.endsWith('/intrek') ? { ...content, id: 'b' } : { partij: 'other' };
        assert.equal((await post(route, changed, mode, key)).status, 409, 'changed content must conflict');
        assert.equal(effects, before);
      }
    }
  }
  });
  await t.test('source classification including mixed relationships', async () => {
  for (const laag of ['rtg-drop', ['rtg-drop'], 'toestel', ['toestel'], null]) {
    const key = 'classification-operation-' + JSON.stringify(laag);
    const before = dropEffects;
    const first = await post('/api/toestemming/intrek', { laag, id: 'a' }, 'header', key);
    const second = await post('/api/toestemming/intrek', { laag, id: 'a' }, 'header', key);
    assert.equal(first.status, laag === null ? 404 : 200);
    assert.equal(second.status, first.status);
    if (String(laag || '') === 'rtg-drop') {
      assert.equal(dropEffects, before + 2, 'every Drop retry must reach source owner');
      assert.equal(second.body.herhaald, undefined, 'Drop must bypass legacy cache');
    } else if (laag !== null) assert.equal(second.body.herhaald, true);
  }
  // Prime a legacy receipt, then add a Drop grant for that same relationship.
  const key = 'mixed-classification-operation';
  assert.equal((await post('/api/toestemming/relatie/sluit', { partij: 'rtg' }, 'header', key)).status, 200);
  mixed = true;
  const before = effects + dropEffects;
  for (const partij of ['rtg', ['rtg'], null]) {
    const result = await post('/api/toestemming/relatie/sluit', { partij }, 'header', partij === null ? key + '-null' : key);
    assert.equal(result.status, partij === null ? 404 : 409);
    assert.equal(result.body.herhaald, undefined, 'mixed relationship must not replay legacy receipt');
    assert.equal(effects + dropEffects, before, 'mixed relationship must stop before effects');
  }
  });
});
