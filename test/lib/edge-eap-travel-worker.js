/* Real travel and agenda owners on temporary JSON/SQLite/PostgreSQL storage.
   Accounts use their existing SQLite owner, including in PostgreSQL mode.
   Fault injection lives only in this test process, never in the HTTP product. */
'use strict';
(async()=>{
const d=require('../../server/db');d.load();
const accounts=require('../../server/accounts');accounts.init();
if(d.STORE==='postgres')await d.startPostgres();
const crypto=require('node:crypto');
const mode=process.argv[2],p=JSON.parse(process.argv[3]||'{}');
const die=()=>process.kill(process.pid,'SIGKILL');
const saveMember=accounts.saveMemberState;
accounts.saveMemberState=(...args)=>{
 if(mode==='crash-before-dossier')die();
 const out=saveMember(...args);
 if(mode==='crash-after-dossier')die();
 return out;
};
const {LANDEN}=require('../../server/kern/fiscaal');
const {reiswijzer}=require('../../server/kern/reis')({LANDEN});
const agenda=require('../../server/kern/agenda').maakAgenda({...d,crypto});
const {visumtaak}=require('../../server/kern/visumtaak').maakVisumtaak({agenda,reiswijzer});
const tx=async(shape,work,opts)=>{
 const result=await d.bewerkCollectie(shape,work,opts);
 if(mode==='crash-after-complete' && shape.reisAanvragen && d.db.data.reisAanvragen.some(a=>a.eap?.ancillary==='returned'))die();
 return result;
};
const {reisbureau}=require('../../server/kern/reisbureau').maakReisbureau({...d,crypto,accounts,visumtaakVan:()=>visumtaak,bewerkCollectie:tx});
const adapter={
 contract:reisbureau.eap.contract,normalize:reisbureau.eap.normalize,authorize:async()=>true,check:async()=>{},
 execute:async(actor,r)=>{const out=await reisbureau.boek({key:actor.key},'Testreiziger',{...r.input,eap:{id:r.id,binding:r.binding}});if(out.error)throw Error(out.error);},
 reconcile:(actor,r)=>reisbureau.eap.reconcile(actor.key,r),validateResult:r=>{if(!r.aanvraag?.ref)throw Error('Missing receipt');}
};
const protocol=require('../../server/kern/stuur/eap/protocol')({bewerkCollectie:d.bewerkCollectie,resolve:id=>id===adapter.contract.actionId?adapter:null});
 let result, key=p.key;
 if(mode==='prepare'){
  const user=await accounts.createUser({email:'eap-travel@example.test',password:'test-password',realName:'Testreiziger',tier:'rtg'});key='user-'+user.id;
  await d.bewerkCollectie({partnerTrips:'lijst'},v=>{v.partnerTrips.push({id:'eap-london',title:'Londen testreis',dest:'Londen',netto:100});},{duurzaam:true});
  result={...await protocol.prepare({id:'member:'+key,key},adapter.contract.actionId,{tripId:'eap-london',personen:2,vertrek:'2027-05-01',notitie:''}),key};
 }else{
  const actor={id:'member:'+key,key};
  if(mode==='legacy')result=await reisbureau.boek({key},'Testreiziger',p.input).catch(e=>({status:e.status,error:e.message}));
  else if(mode==='reconcile')result=await protocol.reconcile(actor,p.id);
  else if(mode==='status')result=await protocol.status(actor,p.id);
  else if(mode==='remove-dossier'){accounts.saveMemberState(Number(key.slice(5)),{});result={removed:true};}
  else if(mode==='remove-agenda'){for(const item of agenda.lijst('lid:'+key))await agenda.verwijder('lid:'+key,item.id);result={removed:true};}
  else if(mode==='effects')result={requests:reisbureau.mijn(key).length,
   dossier:accounts.getMemberState(Number(key.slice(5)))?.trip?.items?.length||0,agenda:agenda.lijst('lid:'+key).length};
  else result=await protocol.confirm(actor,p.id,p.binding,true).catch(e=>({status:e.status,error:e.message}));
 }
 process.stdout.write('EAP_RESULT:'+JSON.stringify(result)+'\n',()=>process.exit(0));
})().catch(e=>{console.error(e);process.exit(1);});
