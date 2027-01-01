/* De Adaptive Workspace bewaart compositie en niets anders. Dit toetst zowel de
   pure grens als de twee accountwegen die Continuity gebruikt. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { normaliseer } = require('../server/kern/workspace-voorkeur');
const workspaceAudit = require('../server/kern/workspace-audit');
const { startServer, stop } = require('./helper');

test('workspace-voorkeur laat alleen de canonieke compositie door', () => {
  const r = normaliseer({ version: 99, order: ['messages', 'travel', 'messages'], hidden: ['travel'],
    active: 'messages', density: 'compact', token: 'hoort-niet-mee', moduleData: { bericht: 'ook niet' } },
  '2026-08-29T12:00:00.000Z');
  assert.deepEqual(r, { version: 2, order: ['messages', 'travel'], hidden: ['travel'], active: 'messages',
    density: 'compact', updatedAt: '2026-08-29T12:00:00.000Z' });
  assert.equal(normaliseer({ order: ['GOED-NIET'] }).status, 400, 'vrije ids worden niet als opslagpad geaccepteerd');
  assert.equal(normaliseer({ order: ['travel'], hidden: ['travel'], active: 'travel' }).status, 400,
    'een verborgen module kan niet tegelijk actief zijn');
});

test('workspace-audit bewaart alleen brokermetadata en geen vrije detailpayload', () => {
  const md = {};
  const r = workspaceAudit.noteer(md, { action: 'travel.driver.attach', owner: 'travel', phase: 'completed',
    workspaceId: 'dubai', detail: { chauffeur: 'hoort niet in dit spoor' } }, 'member-1', '2026-08-29T12:00:00.000Z');
  assert.equal(r.ok, true); assert.equal(workspaceAudit.lees(md)[0].detail, undefined);
  assert.equal(workspaceAudit.noteer(md, { action: 'vrije actie', owner: 'travel', phase: 'completed' }, 'member-1').status, 400);
});

test.describe('workspace-accountwegen', () => {
  let srv, base, token;
  const api = (pad, body) => fetch(base + pad, { method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: JSON.stringify(body || {}) }).then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));

  test.before(async () => {
    srv = await startServer({ env: { SMTP_URL: '' } }); base = srv.base;
    const u = Date.now().toString().slice(-8);
    const r = await api('/api/auth/register', { name: 'Workspace Lid', email: 'workspace-' + u + '@toets.example',
      phone: '06' + u, password: 'geheim123', geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' });
    token = r.body.token; assert.ok(token, 'registratie gaf geen accounttoken');
  });
  test.after(() => stop(srv && srv.child));

  test('workspace-compositie volgt het account zonder moduledata mee te nemen', async () => {
  const gezet = await api('/api/ik/workspace/zet', { workspace: {
    order: ['messages', 'travel', 'safety'], hidden: ['safety'], active: 'messages', density: 'compact',
    conversation: ['mag niet mee'], authorization: 'mag ook niet mee'
  } });
  assert.equal(gezet.status, 200, JSON.stringify(gezet.body));
  assert.deepEqual(gezet.body.workspace.order, ['messages', 'travel', 'safety']);
  assert.equal(gezet.body.workspace.conversation, undefined);
  assert.equal(gezet.body.workspace.authorization, undefined);
  assert.match(gezet.body.workspace.updatedAt, /^\d{4}-\d\d-\d\dT/);

  const gelezen = await api('/api/ik/workspace', {});
  assert.equal(gelezen.status, 200);
  assert.deepEqual(gelezen.body.workspace, gezet.body.workspace, 'dezelfde canonieke compositie komt terug');
  });

  test('muterende brokeractions krijgen een begrensd accountauditspoor', async () => {
    const gezet = await api('/api/ik/workspace/audit/noteer', { action: 'travel.driver.attach', owner: 'travel',
      phase: 'completed', workspaceId: 'dubai', detail: { kenteken: 'niet bewaren' } });
    assert.equal(gezet.status, 200, JSON.stringify(gezet.body));
    const gelezen = await api('/api/ik/workspace/audit', {});
    assert.equal(gelezen.status, 200); assert.equal(gelezen.body.audit[0].action, 'travel.driver.attach');
    assert.equal(gelezen.body.audit[0].detail, undefined);
  });

  test('world widget preferences remain account-bound and independent of the command workspace', async () => {
    const original = await api('/api/ik/workspace', {});
    for (const scope of ['living', 'travel', 'work', 'foundation']) {
      const saved = await api('/api/ik/workspace/zet', { scope, workspace: { order: [scope + '.agenda'], token: 'never-store' } });
      assert.equal(saved.status, 200);
      const read = await api('/api/ik/workspace', { scope });
      assert.deepEqual(read.body.workspace.order, [scope + '.agenda']);
      assert.equal(read.body.workspace.token, undefined);
    }
    assert.deepEqual((await api('/api/ik/workspace', {})).body.workspace, original.body.workspace);
    assert.equal((await api('/api/ik/workspace', { scope: '__proto__' })).status, 400);
    assert.equal((await api('/api/ik/workspace/zet', { scope: 'other-account', workspace: { order: ['agenda'] } })).status, 400);
  });
});


test('Edge bewaart alleen de begrensde tweevlaksindeling, nooit inhoud of vrije velden', () => {
  const W = require('../server/kern/workspace-voorkeur'), md = {};
  W.zet(md, { order: ['living', 'travel'], active: 'living', companion: 'travel', ratio: '50',
    messages: ['privé'], title: 'niet opslaan', token: 'geheim' }, 'nu', 'edge');
  const saved = W.lees(md, 'edge');
  assert.equal(saved.companion, 'travel'); assert.equal(saved.ratio, '50');
  for (const key of ['messages', 'title', 'token']) assert.equal(saved[key], undefined);
  W.zet(md, { order: ['living'], active: 'living', companion: 'living', ratio: '900' }, 'nu', 'edge');
  assert.equal(W.lees(md, 'edge').companion, null); assert.equal(W.lees(md, 'edge').ratio, '65');
  W.zet(md, { order: ['living'], active: 'living', companion: '__proto__' }, 'nu', 'edge');
  assert.equal(W.lees(md, 'edge').companion, null);
});
