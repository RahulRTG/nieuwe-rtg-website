/* Real PostgreSQL collection commits, separate processes and stale workers.
   Uses a fresh, uniquely named database; never resets the supplied database.
   DATABASE_URL must identify a test server whose role may create databases. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto'), { spawn } = require('node:child_process');
const path = require('node:path');
const { Pool } = require('../server/pgwire');
const { vereist } = require('./infra');
const { versie } = require('../server/kern/document-contracten');
const { FIXTURE } = require('../server/kern/bestanden-drop-contract');
const source = process.env.DATABASE_URL || process.env.PG_URL;
const skip = vereist('pg', !!source, 'Drop storage requires a real PostgreSQL test server');
const item = { id: 'synthetic', ref: 'fixed', mime: 'text/plain', gedeeldMet: [], weg: false };
const name = 'rtg_drop_' + randomUUID().replaceAll('-', '');
let admin, url, created = false;
const setup = `const {maakPg}=require('./server/pg');
const d=maakPg({url:process.env.DATABASE_URL,merge3:require('./server/db/merge').merge3,
 kluis:require('./server/kluis'),log:{warn(){}}});
const data={};const tx=(k,fn,opts)=>d.bewerkCollectie(k,data,fn,undefined,opts);
const C=require('./server/kern/bestanden-drop-contract');
const make=(transact=tx)=>require('./server/kern/bestanden-drop')({bewerkCollectie:(name,fn,opts)=>transact(name,all=>fn(all,()=>true),opts),store:'postgres',
 leesBytes:()=>Buffer.from(C.FIXTURE),keyVanCodenaam:key=>({key}),env:{RTG_DROP_PILOT:'1',RTG_DROP_REQUEST_PILOT:'1',NODE_ENV:'test'}});
const call=(key,action,b,transact)=>make(transact).execute(key,action,b,()=>true,key+'-session');
(async()=>{try{`;
function run(code) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['-e', setup + code + '}finally{await d.sluit()}})().catch(e=>{console.error(e);process.exitCode=1});'], {
      cwd: path.join(__dirname, '..'), env: { ...process.env, NODE_ENV: 'test', DATABASE_URL: url, PG_URL: url, RTG_ENC_KEY: '' } });
    let out = '', err = '';
    child.stdout.on('data', b => out += b); child.stderr.on('data', b => err += b);
    child.on('error', reject); child.on('exit', (code, signal) => {
      if (signal === 'SIGKILL') return resolve({ signal });
      if (code) return reject(Error(err || out));
      try { resolve(JSON.parse(out.trim().split('\n').at(-1))); } catch (e) { reject(e); }
    });
  });
}
const invocation = (key, action, body) => `call(${JSON.stringify(key)},${JSON.stringify(action)},${JSON.stringify(body)})`;
const execute = (key, action, body) => run('console.log(JSON.stringify(await ' + invocation(key, action, body) + '));');
test.before(async () => {
  if (skip) return;
  admin = new Pool({ connectionString: source });
  await admin.query('CREATE DATABASE ' + name); created = true;
  const u = new URL(source); u.pathname = '/' + name; url = u.toString();
  // Deliberately weak server default: domain commits must explicitly require durability.
  await admin.query('ALTER DATABASE ' + name + ' SET synchronous_commit = off');
  await run(`await d.schema();
    await d.pool.query('CREATE TABLE commit_settings (value text NOT NULL)');
    await d.pool.query("CREATE FUNCTION record_commit_setting() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN INSERT INTO commit_settings VALUES (current_setting('synchronous_commit')); RETURN NEW; END $$");
    await d.pool.query('CREATE TRIGGER record_commit AFTER INSERT OR UPDATE ON kv FOR EACH ROW EXECUTE FUNCTION record_commit_setting()');
    console.log('{}');`);
});
test.after(async () => {
  if (!admin) return;
  try { if (created) await admin.query('DROP DATABASE ' + name + ' WITH (FORCE)'); } finally { await admin.end(); }
});
async function fixture() {
  await run(`await d.pool.query('DELETE FROM kv');await d.pool.query('DELETE FROM commit_settings');
    await tx('bestanden',s=>{s['lid:owner']={items:[${JSON.stringify(item)}]}});console.log('{}');`);
  const p = await execute('owner', 'prepare', { operationId: 'synthetic-operation-1', id: item.id,
    expectedVersion: versie(item), recipient: 'recipient' });
  assert.equal(p.ok, true, JSON.stringify(p));
  const body = { intentId: p.intent.intentId, expectedVersion: 1, confirmationDigest: p.intent.confirmationDigest };
  assert.equal((await execute('owner', 'offer', body)).ok, true);
  return { ...body, expectedVersion: 2 };
}
test('Drop commits override an asynchronous PostgreSQL default, including revocation', { skip }, async () => {
  const body = await fixture();
  await run("await d.pool.query('DELETE FROM commit_settings');console.log('{}');");
  assert.equal((await execute('recipient', 'accept', body)).ok, true);
  assert.equal((await execute('recipient', 'accept', body)).ok, true);
  assert.equal((await execute('owner', 'revoke', { intentId: body.intentId })).ok, true);
  assert.equal((await execute('owner', 'close', { operationId: 'durable-close-001', recipient: 'recipient' })).ok, true);
  const settings = await run("console.log(JSON.stringify((await d.pool.query('SELECT value FROM commit_settings')).rows));");
  assert.ok(settings.length >= 5);
  assert.ok(settings.every(x => x.value === 'on'), JSON.stringify(settings));
});
test('separate PG processes resolve one receipt; revoked grants stay revoked after restart', { skip }, async () => {
  const body = await fixture();
  const results = await Promise.all([execute('recipient', 'accept', body), execute('recipient', 'accept', body)]);
  assert.ok(results.every(r => r.ok), JSON.stringify(results));
  assert.deepEqual(results[0].intent.receipt, results[1].intent.receipt);
  assert.ok(results.every(r => r.intent.version === 3 && r.intent.grantEpoch === 1));
  const id = { intentId: body.intentId };
  assert.equal((await execute('recipient', 'read', id)).text, FIXTURE);
  assert.equal((await execute('owner', 'revoke', id)).intent.grantEpoch, 2);
  assert.equal((await execute('recipient', 'accept', body)).code, 'drop_revoked');
  assert.equal((await execute('recipient', 'read', id)).code, 'drop_revoked');
  assert.deepEqual((await execute('recipient', 'inspect', id)).intent.receipt, results[0].intent.receipt);
});
test('PG process death before commit rolls back; lost response resolves original receipt', { skip }, async () => {
  const body = await fixture();
  const crash = await run(`await call('recipient','accept',${JSON.stringify(body)},(k,fn,opts)=>tx(k,s=>{fn(s);process.kill(process.pid,'SIGKILL')},opts));`);
  assert.equal(crash.signal, 'SIGKILL');
  const before = await execute('recipient', 'inspect', { intentId: body.intentId });
  assert.equal(before.intent.status, 'OFFERED'); assert.equal(before.intent.receipt, null);
  const after = await run(`const r=await ${invocation('recipient', 'accept', body)};if(!r.ok)throw Error(JSON.stringify(r));process.kill(process.pid,'SIGKILL');`);
  assert.equal(after.signal, 'SIGKILL');
  const retry = await execute('recipient', 'accept', body);
  assert.equal(retry.intent.version, 3); assert.equal(retry.intent.grantEpoch, 1);
  assert.deepEqual((await execute('recipient', 'accept', body)).intent.receipt, retry.intent.receipt);
});
test('PG accept versus revoke serializes; a stale worker cannot resurrect access', { skip }, async () => {
  const body = await fixture();
  const stale = await run("console.log(JSON.stringify(await d.laadAlles()));");
  const results = await Promise.all([execute('recipient', 'accept', body), execute('owner', 'revoke', { intentId: body.intentId })]);
  assert.ok(results[0].ok || results[0].code === 'drop_revoked'); assert.equal(results[1].ok, true);
  const read = await run(`Object.assign(data,${JSON.stringify(stale)});console.log(JSON.stringify(await ${invocation('recipient', 'read', { intentId: body.intentId })}));`);
  assert.equal(read.code, 'drop_revoked');
});
test('PG close reservation survives process death and excludes later offers', { skip }, async () => {
  const body = await fixture(), command = { operationId: 'close-operation-001', recipient: 'recipient' };
  const crash = await run(`let n=0;await call('owner','close',${JSON.stringify(command)},async(k,fn,opts)=>{
    const r=await tx(k,fn,opts);if(++n===1)process.kill(process.pid,'SIGKILL');return r;});`);
  assert.equal(crash.signal, 'SIGKILL');
  const later = await execute('owner', 'prepare', { operationId: 'synthetic-operation-2', id: item.id,
    expectedVersion: versie(item), recipient: 'recipient' });
  assert.equal(later.ok, true);
  const done = await execute('owner', 'close', command);
  assert.equal(done.ok, true); assert.equal(done.gesloten, 1); assert.equal(done.gedaan[0].id, body.intentId);
  const retry = await execute('owner', 'close', command);
  assert.equal(retry.herhaald, true); assert.deepEqual(retry.gedaan, done.gedaan);
  assert.equal(retry.snapshotDigest, done.snapshotDigest);
  assert.equal((await execute('owner', 'inspect', { intentId: later.intent.intentId })).intent.status, 'DRAFT');
});

test('PG source unavailability never serves a cached grant or content', { skip }, async () => {
  const body = await fixture();
  assert.equal((await execute('recipient', 'accept', body)).ok, true);
  const cached = await run("console.log(JSON.stringify(await d.laadAlles()));");
  let result;
  try {
    await admin.query('ALTER DATABASE ' + name + ' ALLOW_CONNECTIONS false');
    result = await run(`Object.assign(data,${JSON.stringify(cached)});
      console.log(JSON.stringify(await ${invocation('recipient', 'read', { intentId: body.intentId })}));`);
  } finally { await admin.query('ALTER DATABASE ' + name + ' ALLOW_CONNECTIONS true'); }
  assert.equal(result.status, 503); assert.equal(result.code, 'drop_outcome_unknown');
  assert.equal(result.text, undefined); assert.equal(result.intent, undefined);
});

async function requestFixture() {
  await run(`await d.pool.query('DELETE FROM kv');await d.pool.query('DELETE FROM commit_settings');
    await tx('bestanden',s=>{s['lid:recipient']={items:[${JSON.stringify(item)}]}});console.log('{}');`);
  const p = await execute('owner', 'prepare', { operationId: 'request-operation-1',
    verb: 'REQUEST', responseVerb: 'SHARE', recipient: 'recipient' });
  assert.equal(p.ok, true, JSON.stringify(p));
  const body = { intentId: p.intent.intentId, expectedVersion: 1, confirmationDigest: p.intent.confirmationDigest };
  assert.equal((await execute('owner', 'offer', body)).ok, true);
  return { ...body, expectedVersion: 2 };
}
async function requestAnswer(body) {
  assert.equal((await execute('recipient', 'accept', body)).ok, true);
  const p = await execute('recipient', 'prepare', { operationId: 'request-answer-1', verb: 'SHARE',
    inReplyTo: body.intentId, id: item.id, expectedVersion: versie(item), recipient: 'owner' });
  assert.equal(p.ok, true, JSON.stringify(p));
  const answer = { intentId: p.intent.intentId, expectedVersion: 1, confirmationDigest: p.intent.confirmationDigest };
  assert.equal((await execute('recipient', 'offer', answer)).ok, true);
  return { ...answer, expectedVersion: 2 };
}
test('REQUEST PG acknowledgement survives only committed process death and overrides asynchronous WAL defaults', { skip }, async () => {
  const body = await requestFixture();
  const crash = await run(`await call('recipient','accept',${JSON.stringify(body)},(k,fn,opts)=>tx(k,s=>{fn(s);process.kill(process.pid,'SIGKILL')},opts));`);
  assert.equal(crash.signal, 'SIGKILL');
  const before = await execute('recipient', 'inspect', { intentId: body.intentId });
  assert.equal(before.intent.status, 'OFFERED'); assert.equal(before.intent.receipt, null);
  const committed = await run(`const r=await ${invocation('recipient', 'accept', body)};if(!r.ok)throw Error(JSON.stringify(r));process.kill(process.pid,'SIGKILL');`);
  assert.equal(committed.signal, 'SIGKILL');
  const retry = await execute('recipient', 'accept', body);
  assert.equal(retry.intent.version, 3); assert.equal(retry.intent.grantEpoch, 0);
  assert.equal(retry.intent.receipt.capability, 'documents.drop.request');
  assert.deepEqual((await execute('recipient', 'accept', body)).intent.receipt, retry.intent.receipt);
  assert.equal((await execute('recipient', 'read', { intentId: body.intentId })).code, 'drop_request_no_content');
  const board = await run("console.log(JSON.stringify((await d.laadAlles()).bestanden['lid:owner']));");
  assert.equal(board.items.length, 0);
  const settings = await run("console.log(JSON.stringify((await d.pool.query('SELECT value FROM commit_settings')).rows));");
  // The fixture's first source write has no Drop durability contract; every
  // following prepare/offer/inspect/accept/read is the actual Drop path.
  assert.ok(settings.length >= 6);
  assert.ok(settings.slice(1).every(row => row.value === 'on'), JSON.stringify(settings));
});
test('REQUEST PG tombstone defeats a pending answer even in a restarted worker with an old snapshot', { skip }, async () => {
  const body = await requestFixture(), answer = await requestAnswer(body);
  const stale = await run("console.log(JSON.stringify(await d.laadAlles()));");
  assert.equal((await execute('owner', 'revoke', { intentId: body.intentId })).ok, true);
  const denied = await run(`Object.assign(data,${JSON.stringify(stale)});console.log(JSON.stringify(await ${invocation('owner', 'accept', answer)}));`);
  assert.equal(denied.code, 'drop_request_closed');
  const stored = await execute('owner', 'inspect', { intentId: answer.intentId });
  assert.equal(stored.intent.status, 'REQUEST_CLOSED'); assert.equal(stored.intent.receipt, null);
  assert.equal((await execute('recipient', 'accept', body)).code, 'drop_revoked');
});
test('REQUEST PG answer crash preserves its distinct receipt and own revocation', { skip }, async () => {
  const body = await requestFixture(), answer = await requestAnswer(body);
  const before = await run(`await call('owner','accept',${JSON.stringify(answer)},(k,fn,opts)=>tx(k,s=>{fn(s);process.kill(process.pid,'SIGKILL')},opts));`);
  assert.equal(before.signal, 'SIGKILL');
  assert.equal((await execute('owner', 'inspect', { intentId: answer.intentId })).intent.receipt, null);
  const after = await run(`const r=await ${invocation('owner', 'accept', answer)};if(!r.ok)throw Error(JSON.stringify(r));process.kill(process.pid,'SIGKILL');`);
  assert.equal(after.signal, 'SIGKILL');
  const retried = await execute('owner', 'accept', answer);
  assert.equal(retried.intent.receipt.inReplyTo, body.intentId);
  assert.equal(retried.intent.receipt.capability, 'documents.drop.view');
  await execute('owner', 'revoke', { intentId: body.intentId });
  assert.equal((await execute('owner', 'read', { intentId: answer.intentId })).text, FIXTURE);
  assert.deepEqual((await execute('owner', 'accept', answer)).intent.receipt, retried.intent.receipt);
  await execute('recipient', 'revoke', { intentId: answer.intentId });
  assert.equal((await execute('owner', 'read', { intentId: answer.intentId })).code, 'drop_revoked');
});
