'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const h = require('./helper'), { driver, fullScenario, grant } = require('./lib/library-fixture');
let srv; const tokens = {}, actors = [], called = new Set();
// The scenario below must traverse every Library route. Keeping the complete
// public paths here makes that claim reviewable and lets the route-coverage
// gate verify the same contract instead of guessing through helper strings.
const EXPECTED_LIBRARY_ROUTES = [
  '/api/library/work/create', '/api/library/context', '/api/library/work/list', '/api/library/work/get',
  '/api/library/revision/add', '/api/library/structure/reorder', '/api/library/contribution/invite',
  '/api/library/contribution/accept', '/api/library/agreement/propose', '/api/library/agreement/accept',
  '/api/library/agreement/conflict', '/api/library/rights/grant', '/api/library/rights/revoke',
  '/api/library/edition/create', '/api/library/edition/freeze', '/api/library/edition/get',
  '/api/library/edition/withdraw', '/api/library/edition/warn', '/api/library/publication/preview',
  '/api/library/publication/consent', '/api/library/publication/revoke-consent',
  '/api/library/publication/confirm', '/api/library/studio/workspace', '/api/library/feedback/create',
  '/api/library/feedback/list', '/api/library/feedback/decide', '/api/library/feedback/resolve',
  '/api/library/education/release', '/api/library/education/release-school',
  '/api/library/education/withdraw', '/api/library/education/get',
  '/api/library/reader/open', '/api/library/reader/state', '/api/library/reader/proof',
  '/api/library/reader/search', '/api/library/reader/progress', '/api/library/reader/bookmark',
  '/api/library/reader/bookmark/remove', '/api/library/reader/highlight', '/api/library/reader/highlight/remove',
  '/api/library/reader/note', '/api/library/reader/note/remove', '/api/library/proof'
];
async function request(path, body, actor) {
  const fullPath = '/api/library/' + path; called.add(fullPath);
  const r = await fetch(srv.base + fullPath, { method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(tokens[actor] ? { Authorization: 'Bearer ' + tokens[actor] } : {}) },
    body: JSON.stringify(body) });
  return { status: r.status, body: await r.json() };
}
test.before(async () => {
  srv = await h.startServer({ env: { RTG_STORE: 'sqlite', SMTP_URL: '', RTG_BETALEN_UIT: '1', RTG_AI_UIT: '1', VAPID_PUBLIC_KEY: '', VAPID_PRIVATE_KEY: '' } });
  for (const name of ['A', 'B', 'C']) {
    const r = await fetch(srv.base + '/api/auth/register', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Library ' + name, email: 'library-' + name + '@example.test', phone: '0612345678',
        password: 'VeiligWachtwoord123!', geboortedatum: '1990-01-01', tier: 'rtg' }) });
    const b = await r.json(); assert.equal(r.status, 200, JSON.stringify(b));
    // Derive the actor from the actual registration result, not a forged request field.
    const id = b.state?.user?.id;
    assert.ok(id, 'De aanmelding geeft een bestaande account-ID terug.');
    const actor = 'user-' + id; actors.push(actor); tokens[actor] = b.token;
  }
});
test.after(async () => { if (srv) await h.stop(srv.child); });
test('echte server: achttien stappen, uitgeschakelde optionele diensten en alle kernelroutes', async () => {
  assert.equal((await request('work/get', { workId: 'missing' })).status, 401);
  const raw = async (actor, action, input) => (await request(action.replace('.', '/'), input, actor)).body;
  const query = async (actor, kind, input) => (await request({ work: 'work/get', edition: 'edition/get', preview: 'publication/preview', proof: 'proof' }[kind], input, actor)).body;
  const d = driver(raw, query, actors[0], actors[1]); const s = await fullScenario(d);
  assert.equal((await request('context', {}, d.A)).body.actorRef, d.A);
  const list = await request('work/list', {}, d.A); assert.ok(list.body.works.some(w => w.id === s.workId));
  const workspace = await request('studio/workspace', { workId: s.workId }, d.A);
  assert.equal(workspace.body.workspace.nodes.length, 1);
  await d.command(d.A, 'structure.reorder', { nodeIds: [s.nodeId] });
  const readerOpen = await request('reader/open', { workId: s.workId, editionId: s.e2 }, d.B);
  assert.match(readerOpen.body.edition.nodes[0].revision.content, /gecorrigeerde datum/);
  assert.equal((await request('reader/search', { workId: s.workId, editionId: s.e2, query: 'datum' }, d.B)).body.matches.length, 1);
  let rr = 0, rn = 0;
  const readerWrite = async (path, data) => {
    const out = await request(path, { operationId: 'http_reader_operation_' + String(++rn).padStart(4, '0'),
      workId: s.workId, editionId: s.e2, expectedRevision: rr, data }, d.B);
    assert.equal(out.status, 200, JSON.stringify(out.body)); rr = out.body.revision; return out.body.result;
  };
  await readerWrite('reader/progress', { nodeId: s.nodeId, fraction: 0.4 });
  const bookmark = await readerWrite('reader/bookmark', { nodeId: s.nodeId, label: 'Voor gesprek' });
  const highlight = await readerWrite('reader/highlight', { nodeId: s.nodeId, start: 3, end: 14 });
  const note = await readerWrite('reader/note', { nodeId: s.nodeId, content: 'Bespreken met de auteur.' });
  await readerWrite('reader/bookmark/remove', { bookmarkId: bookmark.id });
  await readerWrite('reader/highlight/remove', { highlightId: highlight.id });
  await readerWrite('reader/note/remove', { noteId: note.id });
  const readerState = await request('reader/state', { workId: s.workId, editionId: s.e2 }, d.B);
  assert.equal(readerState.body.state.progress.fraction, 0.4);
  assert.equal((await request('reader/proof', { workId: s.workId, editionId: s.e2 }, d.B)).body.integrity, true);
  const feedback = await d.command(d.B, 'feedback.create', { editionId: s.e2, nodeId: s.nodeId,
    kind: 'clarity', message: 'Deze passage kan preciezer.', evidenceRefs: [] });
  await d.command(d.A, 'feedback.decide', { feedbackId: feedback.result.id, decision: 'accepted', reason: 'Terecht.' });
  const correction = await d.command(d.A, 'revision.add', { nodeId: s.nodeId, kind: 'chapter', title: 'De haven',
    content: 'De herinnering met gecorrigeerde datum en preciezere uitleg.', changeSummary: 'Verduidelijkt na feedback.' });
  await d.command(d.A, 'feedback.resolve', { feedbackId: feedback.result.id, revisionId: correction.result.id, summary: 'Passage verduidelijkt.' });
  assert.equal((await request('feedback/list', { workId: s.workId, editionId: s.e2 }, d.B)).body.feedback[0].status, 'resolved');
  for(const holder of [d.A,d.B])await d.command(holder,'rights.grant',grant(s.workId,holder,d.A,{
    scope:{type:'edition-nodes',id:s.e2,nodeIds:[s.nodeId]},actions:['education'],
    purpose:'education.internal:HTTPACADEMY:internal',conditions:{attributionRequired:true}}));
  const education=await d.command(d.A,'education.release',{editionId:s.e2,nodeIds:[s.nodeId],academyOrganization:'HTTPACADEMY',
    academyContext:'internal',citation:'Geschiedenis van IJmuiden, Edition 2.',attribution:'Library A en Library B'});
  const educationGet=await request('education/get',{workId:s.workId,releaseId:education.result.id},d.A);
  assert.equal(educationGet.body.educationRelease.currentVersion,1);
  const school={editionId:s.e2,nodeIds:[s.nodeId],schoolCode:'HTTP01',citation:'Editie 2.',attribution:'Library A en Library B'};
  assert.equal((await request('education/release-school',await d.input('education.release-school',school),d.A)).body.code,'EDUCATION_RIGHTS_MISSING');
  for(const holder of [d.A,d.B])await d.command(holder,'rights.grant',grant(s.workId,holder,d.A,{
    scope:{type:'edition-nodes',id:s.e2,nodeIds:[s.nodeId]},actions:['education'],purpose:'education.school:HTTP01',conditions:{attributionRequired:true}}));
  await d.command(d.A,'education.release-school',school);
  await d.command(d.A,'education.withdraw',{releaseId:education.result.id,reason:'HTTP withdrawal proof.'});
  assert.equal((await request('education/get',{workId:s.workId,releaseId:education.result.id},d.A)).body.educationRelease.currentVersion,2);
  assert.equal((await request('work/get', { workId: s.workId }, actors[2])).status, 404);
  const forged = await request('rights/grant', await d.input('rights.grant', { grantor: actors[1], actor: actors[0] }), actors[2]);
  assert.equal(forged.status, 404);
  await d.command(d.A, 'edition.warn', { editionId: s.e1, reason: 'Zie de verbeterde tweede editie.' });
  await d.command(d.A, 'edition.withdraw', { editionId: s.e1, reason: 'Geen nieuwe verspreiding van editie 1.' });
  const old = await query(d.A, 'edition', { workId: s.workId, editionId: s.e1 });
  assert.equal(old.available, false); assert.equal(JSON.stringify(old.edition.snapshot), s.bytes);
  await d.command(d.B, 'publication.revoke-consent', { editionId: s.e2, reason: 'Instemming ingetrokken.' });
  await d.command(d.B, 'rights.revoke', { grantId: s.grants[1], reason: 'Verlening ingetrokken.' });
  await d.command(d.B, 'agreement.conflict', { agreementId: s.agreementId, reason: 'Bespreek nieuwe verspreiding.' });
  assert.equal((await query(d.A, 'preview', { workId: s.workId, editionId: s.e2 })).code, 'BLOCKING_CONFLICT');
  assert.equal((await query(d.A, 'proof', { workId: s.workId })).integrity, true);
  assert.deepEqual(EXPECTED_LIBRARY_ROUTES.filter(path => !called.has(path)), [],
    'de echte HTTP-scenario-test moet iedere Library-route hebben doorlopen');
});
test('HTTP-organisatie: uitsluitend de bestaande Concern-eigenaar vertegenwoordigt een entiteit', async () => {
  const response = await fetch(srv.base + '/api/concern/entiteit/nieuw', { method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tokens[actors[0]] },
    body: JSON.stringify({ naam: 'Library testorganisatie', land: 'NL' }) });
  const body = await response.json(); assert.equal(response.status, 200, JSON.stringify(body));
  const id = body.entiteit?.id || body.id;
  assert.ok(id, JSON.stringify(body));
  const input = { operationId: 'organization_work_0001', data: { title: 'Organisatiewerk', type: 'manual', language: 'nl', responsible: 'entiteit:' + id } };
  assert.equal((await request('work/create', input, actors[1])).status, 403);
  const made = await request('work/create', input, actors[0]); assert.equal(made.status, 200, JSON.stringify(made.body));
  const work = await request('work/get', { workId: made.body.workId }, actors[0]);
  assert.equal(work.body.work.responsible, 'entiteit:' + id);
  assert.equal(Object.hasOwn(work.body.work, 'copyrightOwner'), false);
});
