'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const h = require('./helper');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-experience-network-'));
let srv, token;
async function post(path, body, auth = token) {
  const r = await fetch(srv.base + path, { method: 'POST', headers: { 'Content-Type': 'application/json',
    ...(auth ? { Authorization: 'Bearer ' + auth } : {}) }, body: JSON.stringify(body) });
  return { status: r.status, headers: r.headers, body: await r.json() };
}
test.before(async () => {
  srv = await h.startServer({ env: { RTG_DATA_DIR: TMP, SMTP_URL: '', RTG_AI_UIT: '1' } });
  token = (await post('/api/auth/register', { name: 'Netwerkproef', email: 'network@rtg.test',
    phone: '0612345678', password: 'geheim123', geboortedatum: '1990-01-01', tier: 'rtg' }, null)).body.token;
  assert.ok(token);
  h.maakBetaaldRtgTestaccount(TMP, 'network@rtg.test');
});
test.after(async () => {
  await h.stopHard(srv && srv.child);
  fs.rmSync(TMP, { recursive: true, force: true });
});
const body = { world: 'living', intent: { goal: 'Mijn plan', needs: ['product', 'verblijf'] } };
test('één HTTP-contract bedient vier werelden; antwoorden zijn niet cachebaar', async () => {
  for (const world of ['living', 'travel', 'work', 'foundation']) {
    const r = await post('/api/experience/network', { ...body, world });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.headers.get('cache-control'), 'private, no-store');
    assert.equal(r.body.proposal.needs.length, 2);
    assert.equal(r.body.completeness.status, 'COMPLETE', JSON.stringify(r.body.completeness));
  }
});
test('onbevoegde, gratis gast en vreemde context krijgen geen graaf', async () => {
  assert.equal((await post('/api/experience/network', body, null)).status, 401);
  const guest = (await post('/api/login', { tier: 'guest', pasApp: 'rtg' }, null)).body.token;
  assert.ok(guest);
  assert.equal((await post('/api/experience/network', body, guest)).status, 403);
  assert.equal((await post('/api/experience/network', { ...body, contextId: 'other-user' })).status, 403);
});
test('alle persoonlijke Experience-antwoorden en toegangsfouten verbieden caching', async () => {
  const routes = ['bootstrap', 'projection', 'network', 'resume', 'intent/preview', 'intent/execute', 'evidence']
    .map(p => '/api/experience/' + p).concat('/api/living-world/view');
  for (const route of routes) {
    const r = await post(route, {}, null);
    assert.equal(r.status, 401, route);
    assert.equal(r.headers.get('cache-control'), 'private, no-store', route);
  }
  for (const world of ['living', 'travel', 'work', 'foundation']) {
    for (const route of ['bootstrap', 'projection']) {
      const r = await post('/api/experience/' + route, { world });
      assert.equal(r.status, 200, JSON.stringify(r.body));
      assert.equal(r.headers.get('cache-control'), 'private, no-store');
    }
  }
  for (const route of ['projection', 'resume']) {
    const r = await post('/api/experience/' + route, { world: 'work', contextId: 'andermans-context' });
    assert.equal(r.status, 403);
    assert.equal(r.headers.get('cache-control'), 'private, no-store');
  }
});
test('werkelijke broker -> domeinlijst -> zelfstandig bewijs; dubbele POST schrijft eenmaal', async () => {
  const r = await post('/api/experience/network', body);
  const choices = r.body.proposal.needs.flatMap(n => n.options.slice(0, 1)).map(o => ({ id: o.id, revision: o.revision }));
  assert.equal(choices.length, 2);
  const p = await post('/api/experience/intent/preview', { world: 'living', intent: 'network.plan.save', version: 1,
    parameters: { title: 'Mijn netwerkplan', choices } });
  assert.equal(p.status, 200, JSON.stringify(p.body));
  assert.equal(p.headers.get('cache-control'), 'private, no-store');
  const execute = { previewId: p.body.preview.id, idempotencyKey: 'network-http-001', confirmed: true };
  const replies = await Promise.all([post('/api/experience/intent/execute', execute), post('/api/experience/intent/execute', execute)]);
  assert.ok(replies.every(r => r.status === 200), JSON.stringify(replies.map(r => r.body)));
  assert.ok(replies.every(r => r.headers.get('cache-control') === 'private, no-store'), JSON.stringify(replies.map(r => r.headers.get('cache-control'))));
  assert.equal(replies[0].body.list.id, replies[1].body.list.id);
  const lists = await post('/api/mall/lijsten', {});
  assert.equal(lists.body.lijsten.filter(l => l.naam === 'Mijn netwerkplan').length, 1);
  const proof = await post('/api/experience/evidence', {});
  assert.equal(proof.headers.get('cache-control'), 'private, no-store');
  assert.equal(proof.body.evidence.filter(e => e.intent.id === 'network.plan.save').length, 1);
  assert.equal(proof.body.integrity.valid, true);
});
