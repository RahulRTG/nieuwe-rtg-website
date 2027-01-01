/* Owner readback, not a returned callback, decides whether effects exist. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {maakVisumtaak}=require('../server/kern/visumtaak');
const {maakReisdossier}=require('../server/kern/lid/reisdossier');
const nevenbewijs=require('../server/kern/reisbureau-nevenbewijs');
test('unknown visa context cannot be presented as no task required',()=>{
 const {visumtaak}=maakVisumtaak({agenda:{},reiswijzer:()=>({error:'onbekend'})});
 const e=nevenbewijs({dossier:{bewijsAanvraag(){}},visum:()=>visumtaak});
 assert.throws(()=>e.plan('user-1','Onbekend'),{status:503});
});
test('a required visa task must be read back under the right owner and source',async()=>{
 let receipt={verified:false};
 const {visumtaak}=maakVisumtaak({agenda:{bewijsBron:async(owner,bron)=>{
  assert.equal(owner,'lid:user-1');assert.equal(bron,'reis:REF');return receipt;
 }},reiswijzer:()=>({naam:'Land',visum:{soort:'visum'}})});
 const plan=visumtaak.verwachting('Land');
 assert.equal((await visumtaak.bewijs('user-1','REF',plan)).verified,false);
 receipt={verified:true,id:'ag1',titel:'Een andere taak'};
 assert.equal((await visumtaak.bewijs('user-1','REF',plan)).verified,false);
 receipt.titel='Visum aanvragen voor Land';
 assert.equal((await visumtaak.bewijs('user-1','REF',plan)).verified,true);
});
test('explicit no-task decision is evidence and creates nothing',async()=>{
 const {visumtaak}=maakVisumtaak({agenda:{bewijsBron:()=>{throw Error('must not read or write');}},reiswijzer:()=>({naam:'Land',visum:{soort:'vrij'}})});
 const out=await visumtaak.bewijs('user-1','REF',visumtaak.verwachting('Land'));
 assert.equal(out.verified,true);assert.equal(out.vereist,false);
 assert.equal((await visumtaak.bewijs('user-1','REF',{vereist:false,soort:'visum',land:'Land'})).verified,false);
});
test('dossier receipt checks exact request and exposes no personal dossier data',()=>{
 const a={ref:'REF',titel:'Reis',bestemming:'Londen',personen:2,vertrek:'2027-05-01'};
 const item={reisRef:'REF',title:'Reis',sub:'2 personen',when:'1 mei 2027',status:'req'};
 let md={privateData:'secret',trip:{dest:'Londen',items:[item]}};
 const {reisdossier}=maakReisdossier({accounts:{getMemberState:(id,options)=>{
  assert.equal(id,1);assert.equal(options.streng,true);return md;
 },saveMemberState:()=>{throw Error('readback must not mutate');}}});
 assert.deepEqual(reisdossier.bewijsAanvraag('user-1',a),{verified:true,owner:'reisdossier',ref:'REF'});
 item.sub='3 personen';assert.equal(reisdossier.bewijsAanvraag('user-1',a).verified,false);
 item.sub='2 personen';md.trip.items.push({...item});assert.equal(reisdossier.bewijsAanvraag('user-1',a).verified,false);
 md=null;assert.equal(reisdossier.bewijsAanvraag('user-1',a).verified,false);
});
test('stored returned marker never substitutes for either owner receipt',async()=>{
 let dossierOk=false,visaOk=true;
 const proof=nevenbewijs({dossier:{bewijsAanvraag:()=>({verified:dossierOk})},visum:()=>({bewijs:async()=>({verified:visaOk})})});
 const a={customerKey:'user-1',ref:'REF',eap:{ancillary:'returned',effects:{dossier:true,visum:{vereist:true}}}};
 assert.equal((await proof.verify(a)).verified,false);
 dossierOk=true;visaOk=false;assert.equal((await proof.verify(a)).verified,false);
 visaOk=true;assert.equal((await proof.verify(a)).verified,true);
 a.eap.effects.dossier=false;assert.equal((await proof.verify(a)).verified,false);
});
