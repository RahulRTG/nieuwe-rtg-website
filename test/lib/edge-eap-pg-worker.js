/* EAP protocol on the real PostgreSQL collection driver. The test effect is
   a ledger receipt, not qualification of a payment or the whole travel domain. */
'use strict';
const {assertClaim}=require('../../server/kern/stuur/eap/contract');
async function maak(url, fault={}, stepTimeoutMs=15000) {
 const pg=require('../../server/pg').maakPg({url,merge3:require('../../server/db/merge').merge3,
  kluis:require('../../server/kluis'),log:{warn(){}}});
 try {
  await pg.schema();
  const data=(await pg.laadAlles())||{};
  let phase;
  const connect=pg.pool.connect.bind(pg.pool);
  pg.pool.connect=async()=>{
   const client=await connect(),query=client.query.bind(client);
   client.query=async(...args)=>{
    const commit=args[0]==='COMMIT', selected=fault.phase===phase;
    if(commit && selected && fault.at==='before')process.kill(process.pid,'SIGKILL');
    const result=await query(...args);
    if(commit && selected && fault.at==='after')process.kill(process.pid,'SIGKILL');
    return result;
   };
   return client;
  };
  const tx=(shape,work,opts)=>pg.bewerkCollectie(shape,data,v=>{
   const out=work(v);
   phase=shape.eapPgEffects?'effect':Object.values(v.edgeExecutions||{}).some(r=>r.state==='executing')?'claim':'other';
   return out;
  },null,opts);
  const actor={id:'member:pg-one'};let permitted=true;
  const domain={contract:{actionId:'/test/pg-effect',version:1,inputSchema:{type:'object'},outputSchema:{type:'object'}},
   normalize:x=>x,authorize:async a=>permitted && a.id===actor.id,check:async()=>{},validateResult:r=>{if(!r.ref)throw Error('Missing receipt');},
   execute:async(a,r)=>tx({edgeExecutions:'kaart',eapPgEffects:'kaart'},v=>{
    assertClaim(v.edgeExecutions,{id:r.id,binding:r.binding},a.id,r.action,r.input,domain.contract.version);
    if(v.eapPgEffects[r.id])throw Error('Duplicate business effect');
    v.eapPgEffects[r.id]={ref:r.id,value:r.input.value};
   },{duurzaam:true}),
   reconcile:async(a,r)=>tx({eapPgEffects:'kaart'},v=>{
    const result=v.eapPgEffects[r.id];
    return result?{verified:true,operationId:r.id,binding:r.binding,result,evidence:{ref:result.ref,durable:true}}:{verified:false};
   },{duurzaam:true})};
  const e=require('../../server/kern/stuur/eap/protocol')({bewerkCollectie:tx,stepTimeoutMs,resolve:id=>id===domain.contract.actionId?domain:null});
  return {pg,actor,e,tx,rights:value=>{permitted=value;},prepare:()=>e.prepare(actor,domain.contract.actionId,{value:42}),
   run:async(mode,p)=>{
    if(mode==='status')return e.status(actor,p.id);
    if(mode==='reconcile')return e.reconcile(actor,p.id);
    if(mode==='effects')return tx({eapPgEffects:'kaart'},v=>Object.keys(v.eapPgEffects).length,{duurzaam:true});
    try{return await e.confirm(actor,p.id,p.binding,true);}catch(err){return {status:err.status,error:err.message};}
   }};
 }catch(e){await pg.sluit();throw e;}
}
module.exports=maak;
if(require.main===module)(async()=>{
 const fault={},h=await maak(process.env.DATABASE_URL,fault);
 process.send({ready:true});
 process.once('message',async job=>{
  Object.assign(fault,job.fault||{});
  try{process.send({result:await h.run(job.mode,job.operation)});}
  catch(e){process.send({error:e.message});process.exitCode=1;}
  finally{await h.pg.sluit();process.disconnect();}
 });
})().catch(e=>{console.error(e);process.exitCode=1;if(process.connected)process.disconnect();});
