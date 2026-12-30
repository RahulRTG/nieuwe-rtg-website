'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const protocol=require('../server/kern/stuur/eap/protocol');
function fixture(){
 let data={edgeExecutions:{},reisAanvragen:[],partnerTrips:[{id:'reis',title:'Reis',dest:'Rome',netto:500}],
 lifestyle:{a:{reizen:[{id:'0123abcd',naam:'Privé',documenten:[{houder:'Geheim'}]},{id:'0123abce',naam:'Tweede'}]}}};
 let before=()=>{};
 const tx=(shape,work,options)=>{assert.equal(options.duurzaam,true);if(shape.partnerTrips)before(data);
 const copy=structuredClone(data),out=work(copy);data=copy;return out;};
 const owner=require('../server/kern/reisbureau-eap')({bewerkCollectie:tx,nevenbewijs:{plan:()=>({}),verify:async()=>({verified:true})}});
 const sess={key:'a',tier:'lifestyle'},actor={id:'member:a'};
 const write=require('../server/kern/reisbureau-aanvraag')({crypto,nu:()=>new Date().toISOString(),bewerkCollectie:tx,eap:owner});
 const adapter={contract:owner.contract,normalize:owner.normalize,authorize:async()=>true,check:async()=>{},
 execute:async(who,r)=>{const out=await write(sess,'A',{...r.input,eap:{id:r.id,binding:r.binding}});if(out.error)throw Error(out.error);},
 reconcile:(who,r)=>owner.reconcile('a',r),validateResult:r=>assert.ok(r.aanvraag.ref)};
 const e=protocol({bewerkCollectie:tx,resolve:()=>adapter});
 const input={tripId:'reis',personen:2,vertrek:'',notitie:'',reisboekId:'0123abcd'};
 return {data:()=>data,sess,input,owner,write,prepare:x=>e.prepare(actor,owner.contract.actionId,x||input),
 confirm:p=>e.confirm(actor,p.id,p.binding,true),revoke:p=>e.revoke(actor,p.id),before:fn=>{before=fn;}};
}
test('EAP binds the owned Reisboek source and one durable receipt without private contents',async()=>{
 const f=fixture(),p=await f.prepare();assert.equal(p.version,3);assert.equal(f.data().reisAanvragen.length,0);
 const r=await f.confirm(p);assert.equal(r.state,'succeeded');assert.deepEqual(r.result.aanvraag.voorbereiding,{soort:'reisboek',id:'0123abcd'});
 assert.equal(f.data().reisAanvragen.length,1);assert.doesNotMatch(JSON.stringify(f.data().reisAanvragen),/Geheim|Privé/);
 await assert.rejects(f.confirm(p),{status:409});
});
test('withdrawal and live source removal or tier loss prevent the receipt at the shared boundary',async()=>{
 for(const change of ['withdraw','source','tier','catalogue']){
  const f=fixture(),p=await f.prepare();
  if(change==='withdraw'){await f.revoke(p);await assert.rejects(f.confirm(p),{status:409});}
  else {f.before(data=>{if(change==='source')data.lifestyle.a.reizen=[];else if(change==='tier')f.sess.tier='rtg';else data.partnerTrips=[];});
   assert.notEqual((await f.confirm(p)).state,'succeeded');}
  assert.equal(f.data().reisAanvragen.length,0,change);
 }
});
test('a substituted Reisboek id cannot use the original consent',async()=>{
 const f=fixture(),p=await f.prepare();
 const r=await f.write(f.sess,'A',{...f.input,reisboekId:'0123abce',eap:{id:p.id,binding:p.binding}});
 assert.equal(r.status,403);assert.equal(f.data().reisAanvragen.length,0);
 assert.equal((await f.confirm(p)).state,'succeeded');
});
