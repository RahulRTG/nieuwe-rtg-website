'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { spawn } = require('node:child_process');
const { versie } = require('../server/kern/document-contracten');
const item = { id: 'synthetic', ref: 'fixed', mime: 'text/plain', gedeeldMet: [], weg: false };
const setup = `const d=require('./server/db');d.load();
const C=require('./server/kern/bestanden-drop-contract');
const make=(tx=d.bewerkCollectie)=>require('./server/kern/bestanden-drop')({bewerkCollectie:(name,fn,opts)=>tx(name,all=>fn(all,()=>true),opts),store:'sqlite',
 leesBytes:()=>Buffer.from(C.FIXTURE),keyVanCodenaam:()=> ({key:'recipient'}),env:{RTG_DROP_PILOT:'1',NODE_ENV:'test'}});
const call=(key,action,b,tx)=>make(tx).execute(key,action,b,()=>true,key+'-session');
`;
function run(dir, code) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['-e', setup + code], { cwd: path.join(__dirname, '..'),
      env: { ...process.env, RTG_DATA_DIR: dir, RTG_STORE: 'sqlite', RTG_ENC_KEY: '', DATABASE_URL: '', PG_URL: '' } });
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
const execute = (dir, key, action, body) => run(dir, invocation(key, action, body) + '.then(r=>console.log(JSON.stringify(r)));');
async function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-drop-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  await run(dir, `d.bewerkCollectie('bestanden',s=>{s['lid:owner']={items:[${JSON.stringify(item)}]}});console.log('{}');`);
  const p = await execute(dir, 'owner', 'prepare', { operationId: 'synthetic-operation-1', id: item.id,
    expectedVersion: versie(item), recipient: 'recipient' });
  assert.equal(p.ok, true);
  const body = { intentId: p.intent.intentId, expectedVersion: 1, confirmationDigest: p.intent.confirmationDigest };
  assert.equal((await execute(dir, 'owner', 'offer', body)).ok, true);
  return { dir, body: { ...body, expectedVersion: 2 } };
}
test('independent SQLite accept retries produce one receipt; revoke survives restart and cannot replay access', async t => {
  const { dir, body } = await fixture(t);
  const results = await Promise.all([execute(dir, 'recipient', 'accept', body), execute(dir, 'recipient', 'accept', body)]);
  assert.ok(results.every(r => r.ok), JSON.stringify(results));
  assert.deepEqual(results[0].intent.receipt, results[1].intent.receipt);
  assert.ok(results.every(r => r.intent.version === 3 && r.intent.grantEpoch === 1));
  const revoked = await execute(dir, 'owner', 'revoke', { intentId: body.intentId });
  assert.equal(revoked.intent.grantEpoch, 2);
  assert.equal((await execute(dir, 'recipient', 'accept', body)).code, 'drop_revoked');
  assert.equal((await execute(dir, 'recipient', 'read', { intentId: body.intentId })).code, 'drop_revoked');
  const history = await execute(dir, 'recipient', 'inspect', { intentId: body.intentId });
  assert.deepEqual(history.intent.receipt, results[0].intent.receipt);
});
test('accept crash before commit rolls back; lost response after commit resolves original receipt', async t => {
  const { dir, body } = await fixture(t);
  const crash = await run(dir, `call('recipient','accept',${JSON.stringify(body)},(k,fn,opts)=>d.bewerkCollectie(k,s=>{fn(s);process.kill(process.pid,'SIGKILL')},opts));`);
  assert.equal(crash.signal, 'SIGKILL');
  const before = await execute(dir, 'recipient', 'inspect', { intentId: body.intentId });
  assert.equal(before.intent.status, 'OFFERED'); assert.equal(before.intent.receipt, null);
  const after = await run(dir, invocation('recipient', 'accept', body) + `.then(r=>{if(!r.ok)throw Error(JSON.stringify(r));process.kill(process.pid,'SIGKILL')});`);
  assert.equal(after.signal, 'SIGKILL');
  const retry = await execute(dir, 'recipient', 'accept', body);
  assert.equal(retry.intent.version, 3); assert.equal(retry.intent.grantEpoch, 1);
  assert.deepEqual((await execute(dir, 'recipient', 'accept', body)).intent.receipt, retry.intent.receipt);
});
test('accept versus revoke serializes without resurrecting a grant', async t => {
  const { dir, body } = await fixture(t);
  const results = await Promise.all([execute(dir, 'recipient', 'accept', body),
    execute(dir, 'owner', 'revoke', { intentId: body.intentId })]);
  assert.ok(results[0].ok || results[0].code === 'drop_revoked'); assert.equal(results[1].ok, true);
  assert.equal((await execute(dir, 'recipient', 'read', { intentId: body.intentId })).code, 'drop_revoked');
});

test('close reservation survives crash and restart: retry cannot select later grants', async t => {
  const { dir, body } = await fixture(t);
  const command = { operationId: 'close-operation-001', recipient: 'recipient' };
  const crash = await run(dir, `let n=0;call('owner','close',${JSON.stringify(command)},async(k,fn,opts)=>{
    const r=await d.bewerkCollectie(k,fn,opts);if(++n===1)process.kill(process.pid,'SIGKILL');return r;});`);
  assert.equal(crash.signal, 'SIGKILL');
  const later = await execute(dir, 'owner', 'prepare', { operationId: 'synthetic-operation-2', id: item.id,
    expectedVersion: versie(item), recipient: 'recipient' });
  assert.equal(later.ok, true);
  const done = await execute(dir, 'owner', 'close', command);
  assert.equal(done.ok, true); assert.equal(done.gesloten, 1);
  assert.equal(done.gedaan[0].id, body.intentId);
  const retry = await execute(dir, 'owner', 'close', command);
  assert.equal(retry.herhaald, true); assert.equal(retry.snapshotDigest, done.snapshotDigest);
  assert.deepEqual(retry.gedaan, done.gedaan);
  assert.equal((await execute(dir, 'owner', 'inspect', { intentId: later.intent.intentId })).intent.status, 'DRAFT');
  assert.equal((await execute(dir, 'owner', 'close', { ...command, recipient: 'different' })).status, 409);
});
test('close survives lost completed response without changing original receipt', async t => {
  const { dir } = await fixture(t);
  const command = { operationId: 'close-operation-002', recipient: 'recipient' };
  const crash = await run(dir, invocation('owner', 'close', command) + `.then(r=>{if(!r.ok)throw Error(JSON.stringify(r));process.kill(process.pid,'SIGKILL')});`);
  assert.equal(crash.signal, 'SIGKILL');
  const retry = await execute(dir, 'owner', 'close', command);
  assert.equal(retry.herhaald, true); assert.equal(retry.gesloten, 1);
  assert.equal(retry.gedaan[0].afterEpoch, 1);
});
