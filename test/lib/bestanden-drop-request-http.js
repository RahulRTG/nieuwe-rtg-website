/* Synthetic HTTP proof: REQUEST conveys no content; its answer is a separate,
   doubly confirmed owner contract. Closing it blocks only unfinished answers. */
'use strict';
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { FIXTURE } = require('../../server/kern/bestanden-drop-contract');
module.exports = async function requestHttp(env, beforeAccept) {
  const { startServer, stopNet } = require('../helper');
  const srv = await startServer({ env: { ...env,
    RTG_DROP_PILOT: '1', RTG_DROP_COPY_PILOT: '1', RTG_DROP_REQUEST_PILOT: '1',
    RTG_ENC_KEY: '', REDIS_URL: '', SMTP_URL: '', RTG_AI_UIT: '1', RTG_PUSH_UIT: '1' } });
  try {
    const api = async (path, body, token, status = 200) => {
      const r = await fetch(srv.base + path, { method: 'POST', headers: {
        'Content-Type': 'application/json', Authorization: 'Bearer ' + (token || ''),
        ...require('./drop-request-header')(path, body) }, body: JSON.stringify(body) });
      const data = await r.json(); assert.equal(r.status, status, JSON.stringify(data)); return data;
    };
    const tokens = [];
    for (const n of [1, 2]) tokens.push((await api('/api/auth/register', {
      name: 'Drop Request ' + n, email: 'droprequest' + n + '@example.test', phone: '061246700' + n,
      password: 'drop-request-123', geboortedatum: '1990-01-01', tier: 'rtg' })).token);
    const [requester, responder] = tokens;
    await require('./drop-connected-members')(srv.base, requester, responder);
    const names = await Promise.all(tokens.map(async token => (await api('/api/state', {}, token)).state.user.codename));
    const confirm = intent => ({ intentId: intent.intentId, expectedVersion: intent.version,
      confirmationDigest: intent.confirmationDigest });
    const drop = async (action, body, token, status) => api('/api/bestanden/drop/' + action, body, token, status);
    const draft = (await drop('prepare', { verb: 'REQUEST', responseVerb: 'COPY', recipient: names[1],
      operationId: randomUUID() }, requester)).intent;
    const offered = (await drop('offer', confirm(draft), requester)).intent;
    const code = await api('/api/link/cap/maak', { handeling: 'bestanden.inspectie', ...confirm(offered) }, requester);
    const inspected = await api('/api/link/los', { tekst: code.token, idem: 'drop-request-inspection' }, responder);
    assert.match(JSON.stringify(inspected), /zonder gegevensverstrekking/);
    const acceptRequest = status => drop('accept', confirm(offered), responder, status);
    if (beforeAccept) await beforeAccept({ phase: 'request', accept: acceptRequest, srv });
    const acceptedRequests = await Promise.all([acceptRequest(), acceptRequest()]);
    const accepted = acceptedRequests[0].intent;
    assert.deepEqual(acceptedRequests[1].intent.receipt, accepted.receipt);
    assert.equal(accepted.receipt.capability, 'documents.drop.request'); assert.equal(accepted.grantEpoch, 0);
    assert.equal((await api('/api/bestanden/mijn', {}, requester)).items.length, 0);
    await drop('read', { intentId: offered.intentId }, responder, 409);
    const upload = await api('/api/bestanden/upload', { naam: 'synthetic.txt',
      dataUrl: 'data:text/plain;base64,' + Buffer.from(FIXTURE).toString('base64') }, responder);
    const file = (await api('/api/bestanden/mijn', {}, responder)).items.find(x => x.id === upload.id);
    const reply = async () => (await drop('prepare', { verb: 'COPY', inReplyTo: offered.intentId,
      operationId: randomUUID(), id: file.id, expectedVersion: file.documentVersion, recipient: names[0] }, responder)).intent;
    const answer = await reply(); await drop('accept', confirm(answer), requester, 404);
    const answerOffer = (await drop('offer', confirm(answer), responder)).intent;
    const acceptAnswer = status => drop('accept', confirm(answerOffer), requester, status);
    if (beforeAccept) await beforeAccept({ phase: 'answer', accept: acceptAnswer, srv });
    const answers = await Promise.all([acceptAnswer(), acceptAnswer()]);
    const delivered = answers[0].intent;
    assert.deepEqual(answers[1].intent.receipt, delivered.receipt);
    assert.equal(delivered.receipt.inReplyTo, offered.intentId);
    assert.equal(delivered.receipt.requestDigest, offered.confirmationDigest);
    assert.equal((await api('/api/bestanden/mijn', {}, requester)).items.length, 1);
    const pending = await reply();
    await drop('revoke', { intentId: offered.intentId }, requester);
    await drop('offer', confirm(pending), responder, 410);
    const retry = (await drop('accept', confirm(answerOffer), requester)).intent;
    assert.deepEqual(retry.receipt, delivered.receipt);
    const read = await api('/api/bestanden/haal', { id: delivered.receipt.object.id }, requester);
    assert.equal(Buffer.from(read.dataUrl.split(',')[1], 'base64').toString(), FIXTURE);
    assert.equal((await api('/api/bestanden/mijn', {}, requester)).items.length, 1);
    return { request: accepted, answer: delivered };
  } finally { await stopNet(srv.child, 10000); }
};
