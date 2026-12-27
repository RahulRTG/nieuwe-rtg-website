'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const make=require('../server/kern/stuur/eap/protocol');
const actor={id:'member:one'};
function fixture(ticking=false,stepTimeoutMs=15000){
 let data={},clock=1000000,allowed=true,version=1,effects=0,broken=false,proof=true,throwAfter=false;
 const receipts=new Map();
 const a={get contract(){return {actionId:'test',version,inputSchema:{type:'object'},outputSchema:{type:'object'}};},
 normalize:x=>x,authorize:async()=>allowed,check:async()=>{},validateResult:r=>{if(!r.ref)throw Error('invalid');},
 execute:async(who,r)=>{if(!allowed)throw Error('revoked');effects++;receipts.set(r.id,{ref:r.id});if(throwAfter)throw Error('response lost');},
 reconcile:async(who,r)=>proof&&receipts.has(r.id)?{verified:true,operationId:r.id,binding:r.binding,result:receipts.get(r.id),evidence:{ref:r.id}}:{verified:false}};
 const bewerkCollectie=(shape,work,options)=>{
   assert.equal(options.duurzaam,true);const draft=JSON.parse(JSON.stringify(data));draft.edgeExecutions||={};
   const out=work(draft);if(broken)throw Error('disk failure');data=draft;return out;
 };
 const e=make({bewerkCollectie,stepTimeoutMs,resolve:id=>id==='test'?a:null,now:()=>ticking ? clock++ : clock});
 return {e,a,prepare:()=>e.prepare(actor,'test',{value:1}),confirm:p=>e.confirm(actor,p.id,p.binding,true),
 effects:()=>effects,data:()=>data,clock:v=>clock=v,rights:v=>allowed=v,version:v=>version=v,broken:v=>broken=v,proof:v=>proof=v,throwAfter:v=>throwAfter=v};
}
test('consent binds exact input, version, actor and explicit confirmation',async()=>{
 const f=fixture(),p=await f.prepare();
 await assert.rejects(f.e.confirm(actor,p.id,'changed',true),{status:409});
 await assert.rejects(f.e.confirm(actor,p.id,p.binding,false),{status:400});
 await assert.rejects(f.e.confirm({id:'member:other'},p.id,p.binding,true),{status:404});
 f.data().edgeExecutions[p.id].input.value=9;
 await assert.rejects(f.confirm(p),{status:409});assert.equal(f.effects(),0);
});
test('expiry and revocation are durable terminal states',async()=>{
 for(const expired of [true,false]){
  const f=fixture(),p=await f.prepare();
  if(expired)f.clock(p.expiresAt);else await f.e.revoke(actor,p.id);
  await assert.rejects(f.confirm(p),{status:expired?410:409});
  assert.equal((await f.e.status(actor,p.id)).state,expired?'expired':'revoked');assert.equal(f.effects(),0);
 }
});
test('rights and contract changes require fresh authorization',async()=>{
 const f=fixture(),p=await f.prepare();f.rights(false);
 await assert.rejects(f.confirm(p),{status:403});f.rights(true);f.version(2);
 await assert.rejects(f.confirm(p),{status:409});assert.equal(f.effects(),0);
});
test('duplicate and replay cannot claim the same operation twice',async()=>{
 const f=fixture(),p=await f.prepare();const out=await Promise.allSettled([f.confirm(p),f.confirm(p)]);
 assert.equal(out.filter(r=>r.status==='fulfilled').length,1);assert.equal(f.effects(),1);
 await assert.rejects(f.confirm(p),{status:409});
});
test('storage failure before claim prevents execution',async()=>{
 const f=fixture(),p=await f.prepare();f.broken(true);await assert.rejects(f.confirm(p));assert.equal(f.effects(),0);
});
test('lost response reconciles receipt; missing receipt never retries',async()=>{
 const f=fixture(),p=await f.prepare();f.throwAfter(true);
 assert.equal((await f.confirm(p)).state,'uncertain');f.proof(false);
 assert.equal((await f.e.reconcile(actor,p.id)).state,'needs_review');
 await assert.rejects(f.confirm(p),{status:409});f.proof(true);
 assert.equal((await f.e.reconcile(actor,p.id)).state,'succeeded');assert.equal(f.effects(),1);
});
test('failure after business effect cannot claim success when journal commit fails',async()=>{
 const f=fixture(),p=await f.prepare(),execute=f.a.execute;
 f.a.execute=async(...args)=>{await execute(...args);f.broken(true);};
 await assert.rejects(f.confirm(p));f.broken(false);
 assert.equal((await f.e.status(actor,p.id)).state,'executing');assert.equal(f.effects(),1);
 assert.equal((await f.e.reconcile(actor,p.id)).state,'succeeded');
});
test('backwards server clock, incompatible stored protocol and altered binding fail closed',async()=>{
 const f=fixture(),p=await f.prepare();f.clock(p.createdAt-1);
 await assert.rejects(f.confirm(p),{status:409});f.clock(p.createdAt);
 f.data().edgeExecutions[p.id].protocol=2;
 await assert.rejects(f.confirm(p),{status:409});assert.equal(f.effects(),0);
});
test('late unverified reconciliation cannot regress a proven result',async()=>{
 const f=fixture(),p=await f.prepare();f.throwAfter(true);await f.confirm(p);
 let release;const original=f.a.reconcile;let calls=0;
 f.a.reconcile=async(...args)=>++calls===1?new Promise(r=>release=r):original(...args);
 const late=f.e.reconcile(actor,p.id);await new Promise(r=>setImmediate(r));
 assert.equal((await f.e.reconcile(actor,p.id)).state,'succeeded');release({verified:false});
 assert.equal((await late).state,'succeeded');assert.equal(f.effects(),1);
});
test('revoked rights also prevent reconciliation and cross-actor listing',async()=>{
 const f=fixture(),p=await f.prepare();f.throwAfter(true);await f.confirm(p);f.rights(false);
 await assert.rejects(f.e.reconcile(actor,p.id),{status:403});
 assert.deepEqual(await f.e.list({id:'member:other'}),[]);
});

test('evidence for a different input binding cannot mark success',async()=>{
 const f=fixture(),p=await f.prepare();f.a.reconcile=async()=>({verified:true,operationId:p.id,binding:'wrong',result:{ref:'x'},evidence:{ref:'x'}});
 assert.equal((await f.confirm(p)).state,'needs_review');assert.equal(f.effects(),1);
});
test('Edge has its own server-only actor marker, without Rahul impersonation',()=>{
 const marker=require('../server/kern/agentteken');
 assert.equal(marker.agentVan({get:()=>marker.kop('edge')}),'system:edge');
 assert.equal(marker.agentVan({get:()=> 'edge.forged'}),null);
 assert.equal(marker.agentVan({get:()=>marker.kop('rahul')}),'ai:rahul');
});

test('a ticking clock preserves preparation integrity through execution',async()=>{
 const f=fixture(true),p=await f.prepare();
 assert.equal(p.createdAt,p.updatedAt);
 assert.equal(p.createdAt,p.history[0].at);
 assert.equal(p.expiresAt-p.createdAt,300000);
 assert.equal((await f.e.status(actor,p.id)).state,'prepared');
 assert.equal((await f.confirm(p)).state,'succeeded');
 assert.equal(f.effects(),1);
});

test('a hanging preparation cannot persist a proposal or execute',async()=>{
 const f=fixture(false,25);f.a.check=()=>new Promise(()=>{});
 await assert.rejects(f.prepare(),{code:'EAP_STEP_TIMEOUT'});
 assert.equal(f.effects(),0);assert.deepEqual(f.data(),{});
});
test('execution timeout keeps the claim; a late effect is reconciled without redispatch',async()=>{
 const f=fixture(false,25),p=await f.prepare(),execute=f.a.execute;
 let release;f.a.execute=async(...args)=>{await new Promise(r=>release=r);await execute(...args);};
 assert.equal((await f.confirm(p)).state,'uncertain');assert.equal(f.effects(),0);
 await assert.rejects(f.confirm(p),{status:409});
 release();await new Promise(r=>setImmediate(r));
 assert.equal((await f.e.reconcile(actor,p.id)).state,'succeeded');assert.equal(f.effects(),1);
});
test('a hanging evidence reader never reports success and can recover later',async()=>{
 const f=fixture(false,25),p=await f.prepare(),read=f.a.reconcile;
 f.a.reconcile=()=>new Promise(()=>{});
 assert.equal((await f.confirm(p)).state,'uncertain');assert.equal(f.effects(),1);
 await assert.rejects(f.e.reconcile(actor,p.id),{code:'EAP_STEP_TIMEOUT'});
 assert.equal((await f.e.status(actor,p.id)).state,'uncertain');
 f.a.reconcile=read;assert.equal((await f.e.reconcile(actor,p.id)).state,'succeeded');
 assert.equal(f.effects(),1);
});
test('a late rejected effect cannot escape the retained claim or report success',async()=>{
 const f=fixture(false,25),p=await f.prepare(),execute=f.a.execute;
 let release;f.a.execute=async(...args)=>{await new Promise(r=>release=r);await execute(...args);};
 assert.equal((await f.confirm(p)).state,'uncertain');
 f.rights(false);release();await new Promise(r=>setImmediate(r));
 assert.equal(f.effects(),0);
 await assert.rejects(f.e.reconcile(actor,p.id),{status:403});
 f.rights(true);assert.equal((await f.e.reconcile(actor,p.id)).state,'needs_review');
 await assert.rejects(f.confirm(p),{status:409});assert.equal(f.effects(),0);
});


test('authority or contract changes during preparation cannot persist a proposal',async()=>{
 for(const change of ['rights','version']){
  const f=fixture();f.a.check=async()=>f[change](change==='rights'?false:2);
  await assert.rejects(f.prepare(),{status:change==='rights'?403:409});
  assert.deepEqual(f.data(),{});assert.equal(f.effects(),0);
 }
});
test('authority or contract changes during confirmation checks cannot acquire a claim',async()=>{
 for(const change of ['rights','version']){
  const f=fixture(),p=await f.prepare();
  f.a.check=async()=>f[change](change==='rights'?false:2);
  await assert.rejects(f.confirm(p),{status:change==='rights'?403:409});
  assert.equal((await f.e.status(actor,p.id)).state,'prepared');assert.equal(f.effects(),0);
 }
});
test('revocation after durable claim prevents dispatch and retains the claim',async()=>{
 const f=fixture(),p=await f.prepare(),authorize=f.a.authorize;
 f.a.authorize=async(...args)=>{
  if(f.data().edgeExecutions[p.id].state==='executing')f.rights(false);
  return authorize(...args);
 };
 assert.equal((await f.confirm(p)).state,'uncertain');assert.equal(f.effects(),0);
 f.rights(true);f.a.authorize=authorize;
 await assert.rejects(f.confirm(p),{status:409});assert.equal(f.effects(),0);
});
test('authority or contract changes during proof readback retain fact but deny the response',async()=>{
 for(const change of ['rights','version']){
  const f=fixture(),p=await f.prepare();f.throwAfter(true);await f.confirm(p);
  const read=f.a.reconcile;
  f.a.reconcile=async(...args)=>{const proof=await read(...args);f[change](change==='rights'?false:2);return proof;};
  await assert.rejects(f.e.reconcile(actor,p.id),{status:change==='rights'?403:409});
  const r=await f.e.status(actor,p.id);assert.equal(r.state,'succeeded');assert.equal(r.result.ref,p.id);
  if(change==='rights')assert.equal(r.authorization.decision,'denied');
  assert.equal(f.effects(),1);
 }
});

test('revoked execution authority never erases a previously verified business result',async()=>{
 const f=fixture(),p=await f.prepare();const done=await f.confirm(p);f.rights(false);
 await assert.rejects(f.e.reconcile(actor,p.id),{status:403});
 const after=await f.e.status(actor,p.id);
 assert.equal(after.state,'succeeded');assert.equal(after.authorization.decision,'denied');
 assert.deepEqual(after.result,done.result);assert.deepEqual(after.evidence,done.evidence);
 assert.equal(after.approvedAt,done.approvedAt);assert.equal(f.effects(),1);
 assert.equal((await f.e.revoke(actor,p.id)).state,'succeeded');
 f.rights(true);const restored=await f.e.reconcile(actor,p.id);
 assert.equal(restored.authorization.decision,'allowed');assert.deepEqual(restored.result,done.result);
});
test('confirmation cannot disclose a fresh success response after authority was revoked during proof',async()=>{
 const f=fixture(),p=await f.prepare(),read=f.a.reconcile;
 f.a.reconcile=async(...args)=>{const proof=await read(...args);f.rights(false);return proof;};
 await assert.rejects(f.confirm(p),{status:403});
 const r=await f.e.status(actor,p.id);
 assert.equal(r.state,'succeeded');assert.equal(r.authorization.decision,'denied');assert.equal(f.effects(),1);
});

test('consent withdrawal after an effect preserves receipt and is idempotent',async()=>{
 const f=fixture(),p=await f.prepare(),done=await f.confirm(p);
 const withdrawn=await f.e.revoke(actor,p.id);
 assert.equal(withdrawn.state,'succeeded');assert.deepEqual(withdrawn.result,done.result);
 assert.deepEqual(withdrawn.evidence,done.evidence);assert.equal(withdrawn.approvedAt,done.approvedAt);
 assert.equal(withdrawn.executionHold.reason,'consent-withdrawn');
 f.clock(2000000);assert.deepEqual((await f.e.revoke(actor,p.id)).consentWithdrawal,withdrawn.consentWithdrawal);
 assert.equal((await f.e.reconcile(actor,p.id)).state,'succeeded');assert.equal(f.effects(),1);
});
test('withdrawal during uncertainty never claims that an existing effect was cancelled',async()=>{
 const f=fixture(),p=await f.prepare();f.throwAfter(true);await f.confirm(p);
 const r=await f.e.revoke(actor,p.id);assert.equal(r.state,'uncertain');assert.ok(r.consentWithdrawal);
 assert.equal((await f.e.reconcile(actor,p.id)).state,'succeeded');assert.equal(f.effects(),1);
 await assert.rejects(f.confirm(p),{status:409});
});
test('restored authority cannot clear the execution hold of an old claim',async()=>{
 const f=fixture(),p=await f.prepare();f.throwAfter(true);await f.confirm(p);
 f.rights(false);await assert.rejects(f.e.reconcile(actor,p.id),{status:403});
 const hold=(await f.e.status(actor,p.id)).executionHold;assert.equal(hold.reason,'authority-denied');
 f.rights(true);const r=await f.e.reconcile(actor,p.id);
 assert.equal(r.authorization.decision,'allowed');assert.deepEqual(r.executionHold,hold);
 assert.equal(r.state,'succeeded');assert.equal(f.effects(),1);
});
