/* Real storage/process fixture. The domain here is a test ledger, not proof
   that an unrelated production domain conforms. */
'use strict';
const d=require('../../server/db');d.load();
const {assertClaim}=require('../../server/kern/stuur/eap/contract');
const mode=process.argv[2], p=JSON.parse(process.argv[3]||'{}');
const die=()=>process.kill(process.pid,'SIGKILL');
const domain={
  contract:{actionId:'/test/effect',version:1,inputSchema:{type:'object'},outputSchema:{type:'object'}},
  normalize:x=>x,
  authorize:async a=>a.id==='member:one',check:async()=>{
    if(mode==='prepare-restore-during-check'){
      const fs=require('node:fs'),path=require('node:path');
      fs.mkdirSync(path.join(process.env.RTG_DATA_DIR,'.eap-restore-block'));
    }
  },validateResult:r=>{if(!r.ref)throw Error('Missing receipt');},
  async execute(a,r){
    await d.bewerkCollectie({edgeExecutions:'kaart',eapTestEffects:'kaart'},v=>{
      assertClaim(v.edgeExecutions,{id:r.id,binding:r.binding},a.id,r.action,r.input,domain.contract.version);
      if(v.eapTestEffects[r.id])throw Error('Duplicate effect');
      v.eapTestEffects[r.id]={ref:'receipt-'+r.id,input:r.input};
      if(mode==='crash-before-domain-commit')die();
    },{duurzaam:true});
    if(mode==='crash-after-domain-commit')die();
  },
  async reconcile(a,r){return d.bewerkCollectie({eapTestEffects:'kaart'},v=>{
    const receipt=v.eapTestEffects[r.id];
    return receipt?{verified:true,operationId:r.id,binding:r.binding,result:receipt,evidence:{ref:receipt.ref,durable:true}}:{verified:false};
  },{duurzaam:true});}
};
const protocol=require('../../server/kern/stuur/eap/protocol')({witness:require('../../server/kern/stuur/eap/witness')(),resolve:id=>id==='/test/effect'?domain:null,
  bewerkCollectie:(shape,fn,opts)=>d.bewerkCollectie(shape,v=>{
    const out=fn(v);
    if(mode==='crash-before-claim-commit' && v.edgeExecutions && Object.values(v.edgeExecutions).some(r=>r.state==='executing'))die();
    return out;
  },opts)});
const actor={id:'member:one'};
(async()=>{
 let result;
 if(mode.startsWith('seal-crash-')){
   const review=require('../../server/kern/stuur/eap/restore-review')({bewerkCollectie:async(shape,fn,opts)=>{
     const out=await d.bewerkCollectie(shape,v=>{const out=fn(v);if(mode==='seal-crash-before')die();return out;},opts);
     if(mode==='seal-crash-after')die();return out;
   }});
   result=await review.seal(p.fingerprint,'operator:crash-test');
 }
 else if(mode==='prepare'||mode==='prepare-restore-during-check')result=await protocol.prepare(actor,'/test/effect',{value:42});
 else if(mode==='prepare-safe')result=await protocol.prepare(actor,'/test/effect',{value:42}).catch(e=>({status:e.status,error:e.message}));
 else if(mode==='status')result=await protocol.status(actor,p.id);
 else if(mode==='reconcile')result=await protocol.reconcile(actor,p.id);
 else if(mode==='revoke')result=await protocol.revoke(actor,p.id);
 else if(mode==='direct-effect')result=await domain.execute(actor,p).then(()=>({ok:true})).catch(e=>({status:e.status,code:e.code}));
 else if(mode==='effects')result=await d.bewerkCollectie({eapTestEffects:'kaart'},v=>Object.keys(v.eapTestEffects).length,{duurzaam:true});
 else result=await protocol.confirm(actor,p.id,p.binding,true).catch(e=>({status:e.status,error:e.message}));
 process.stdout.write('EAP_RESULT:'+JSON.stringify(result)+'\n',()=>process.exit(0));
})().catch(e=>{console.error(e);process.exit(1);});
