'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {digest}=require('../server/lib/eap-recovery-signature');
const makeAnchor=require('./lib/eap-anchor-fixture'),fixture=require('./lib/eap-witness-fixture');
test('Trust Anchor starts closed and needs two separate exact approvals',async t=>{
 const a=await makeAnchor(t);assert.equal((await a.inspect()).blocked,true);
 const target={epoch:1,blocked:false,checkpointDigest:digest(null),expectedRevision:0};
 assert.equal((await a.send(a.envelope('application','checkpoint',target))).status,409);
 assert.equal((await a.send(a.envelope('operator','checkpoint',target))).status,409);
 const approval=a.envelope('authority','checkpoint',{...target,epoch:2});
 assert.equal((await a.send(a.envelope('operator','checkpoint',{...target,approval}))).status,409);
 await a.checkpoint(1,false,digest(null));assert.equal((await a.inspect()).blocked,false);
});
test('Trust Anchor persists fencing across SIGKILL and refuses backwards, skipped and forked generations',async t=>{
 const a=await makeAnchor(t);await a.checkpoint(1,false,digest(null));await a.checkpoint(2,true,digest(null));
 await a.kill();await a.start();assert.equal((await a.inspect()).blocked,true);
 await a.checkpoint(2,false,digest('reviewed-release'));
 for(const body of [{epoch:1,blocked:false},{epoch:4,blocked:true},{epoch:2,blocked:false}]){
  const target={...body,checkpointDigest:digest(null),expectedRevision:(await a.inspect()).revision};
  const approval=a.envelope('authority','checkpoint',target);
  assert.equal((await a.send(a.envelope('operator','checkpoint',{...target,approval}))).status,409);
 }
 assert.equal((await a.inspect()).checkpointDigest,digest('reviewed-release'));
});
test('concurrent custodians cannot publish two conflicting checkpoints',async t=>{
 const a=await makeAnchor(t);await a.checkpoint(1,true,digest(null));
 const envelopes=['release-A','release-B'].map(value=>{
  const body={epoch:1,blocked:false,checkpointDigest:digest(value),expectedRevision:1};
  return a.envelope('operator','checkpoint',{...body,approval:a.envelope('authority','checkpoint',body)});
 });
 const results=await Promise.all(envelopes.map(e=>a.send(e)));assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
});
test('all independent anchors agree before an actual application effect',async t=>{
 const h=await fixture(t),a=await makeAnchor(t),b=await makeAnchor(t);await h.bootstrap();
 await a.checkpoint(1,false,digest(null));await b.checkpoint(1,false,digest(null));h.setTrustAnchors([a.reader(),b.reader()]);
 const p=await h.worker('prepare');assert.equal((await h.worker('confirm',p)).state,'succeeded');assert.equal(await h.worker('effects'),1);
});
test('one unavailable anchor prevents a prepared application action from being dispatched',async t=>{
 const h=await fixture(t),a=await makeAnchor(t);await h.bootstrap();await a.checkpoint(1,false,digest(null));h.setTrustAnchors([a.reader()]);
 const p=await h.worker('prepare');await a.kill();assert.equal((await h.worker('confirm',p)).state,'uncertain');assert.equal(await h.worker('effects'),0);
});
test('conflicting independent anchors quarantine the application instead of choosing a majority',async t=>{
 const h=await fixture(t),a=await makeAnchor(t),b=await makeAnchor(t);await h.bootstrap();
 await a.checkpoint(1,false,digest(null));await b.checkpoint(1,false,digest('other-release'));h.setTrustAnchors([a.reader(),b.reader()]);
 assert.equal((await h.worker('prepare-safe')).status,503);assert.equal(await h.worker('effects'),0);
 h.setTrustAnchors([a.reader()]);assert.match((await h.worker('prepare-safe')).error,/geblokkeerd na herstel/);
});
test('expired or cross-tenant second approval cannot publish a checkpoint',async t=>{
 const a=await makeAnchor(t),body={epoch:1,blocked:false,checkpointDigest:digest(null),expectedRevision:0};
 for(const extra of [{issuedAt:Date.now()-2000,expiresAt:Date.now()-1000},{tenant:'other-tenant'}]){
  const approval=a.envelope('authority','checkpoint',body,extra);
  assert.equal((await a.send(a.envelope('operator','checkpoint',{...body,approval}))).status,409);
 }
 assert.equal((await a.inspect()).initialized,false);
});
test('empty or reused anchor identities are rejected as configuration errors',async t=>{
 const h=await fixture(t),a=await makeAnchor(t),factory=require('../server/kern/stuur/eap/trust-anchor');
 const config={url:h.url,tenant:'rtg-test',publicKey:h.keys.receiver};
 assert.throws(()=>factory({...config,trustAnchors:[]}));
 assert.throws(()=>factory({...config,trustAnchors:[a.reader(),a.reader()]}));
 assert.throws(()=>factory({...config,trustAnchors:[{...a.reader(),publicKey:h.keys.receiver}]}));
});
