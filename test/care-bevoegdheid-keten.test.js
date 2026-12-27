/* Echte HTTP en bestaande supplierAuth/Care-routes; synthetische account- en
   bewijsbronnen. Geen live BIG-register, SQL-identiteitskluis of productieproef. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
async function wereld(t){
 const bewijs={identiteit:true,big:true},lid={id:7,actief:true,sessies_vanaf:0};
 const staff={id:4,supplier_code:'A',member_id:7,active:1};
 const sess={role:'supplier',code:'A',staffId:4,lid:7,lidKey:'user-7',lidInlogOp:100,manager:true};
 const accounts={legacyStaffPinToegestaan:()=>false,getStaffById:id=>id===4&&staff.active===1?staff:null,
  getUserById:id=>id===7?lid:null,isActief:u=>u.actief};
 accounts.controleerStaffSessie=s=>require('../server/accounts/staff-sessie').controleer(accounts,s);
 const a={id:'a',supplierCode:'A',naam:'Synthetische kliniek',soort:'kliniek',behandelaars:[{id:'p',lid:7}]};
 const rij={id:'b',ref:'SYNTHETISCHE-CASUS',key:'synthetisch-patient',aanbiederId:'a',behandelaarId:'p',
  soort:'medisch',datum:'2000-01-01',tijd:'10:00',paid:true,status:'geboekt',zorgGedeeld:true};
 const db={data:{suppliers:[{code:'A',type:'huisarts'}],careAanbieders:[a],careBoekingen:[rij],
  careVastlegging:[{id:'v',key:rij.key,aanbiederId:'a',status:'actief'}]}};
 const effecten=[];
 const persoonseis=require('../server/kern/persoonseis')({sleutelLid:id=>'user-'+id,
  identiteitVan:()=>({geverifieerd:bewijs.identiteit}),vakbewijsHeeft:(key,soort,o)=>({ok:key==='user-7'&&soort==='big'&&o.aftekening===true&&bewijs.big})});
 const care=require('../server/kern/care')({db,save:()=>effecten.push('save'),crypto,schoon:String,persoonseis,
  zorgVoor:()=>({allergenen:'SYNTHETISCH MEDISCH'}),zorgMee:()=>null,notify:()=>effecten.push('notify'),
  metingVanBehandelaar:()=>{effecten.push('meting');return {ok:true,onderwerp:'slaap'};}});
 const app=require('../server/web')();app.use(require('../server/web').json());
 const poort=require('../server/opzet/leverancierpoort')({db,save(){},crypto,rtgKlok:{datum:()=>new Date()},accounts,
  sessionFor:token=>token==='synthetisch-token'?sess:null,DEMO:false,grootSupplierSync:()=>null,
  busGeef:()=>({publish(){effecten.push('sse');}}),kernGeef:()=>({persoonseis})});
 require('../server/routes/supplier/care')({...care,app,supplierAuth:poort.supplierAuth,sseToSupplier:poort.sseToSupplier});
 const server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));});
 t.after(()=>new Promise(resolve=>server.close(resolve)));
 const roep=async(pad,body={})=>{const r=await fetch('http://127.0.0.1:'+server.address().port+'/api/supplier/care/'+pad,
  {method:'POST',headers:{authorization:'Bearer synthetisch-token','content-type':'application/json'},
   body:JSON.stringify({datum:rij.datum,ref:rij.ref,onderwerp:'slaap',waarde:7,...body})});return {status:r.status,body:await r.json()};};
 return {roep,bewijs,lid,staff,sess,a,rij,db,effecten};
}
const gevallen=[
 ['BIG ingetrokken',w=>w.bewijs.big=false,403],
 ['identiteit niet meer bevestigd',w=>w.bewijs.identiteit=false,403,true],
 ['casus opnieuw toegewezen',w=>w.a.behandelaars[0].lid=8,403],
 ['toewijzing verwijderd',w=>w.a.behandelaars=[],403],
 ['dubbele behandelaar-id',w=>w.a.behandelaars.push({id:'p',lid:8}),403],
 ['uit dienst',w=>w.staff.active=0,401],
 ['andere organisatie',w=>w.staff.supplier_code='B',401],
 ['account uit',w=>w.lid.actief=false,401],
 ['sessies ingetrokken',w=>w.lid.sessies_vanaf=101,401],
 ['organisatie gesloten',w=>w.db.data.suppliers[0].partnerStatus='beeindigd',401]
];
for(const [naam,wijzig,code,voordeur] of gevallen)test(naam+': hetzelfde token verliest alle vijf Care-routebevoegdheden',async t=>{
 const w=await wereld(t);
 const voor=await w.roep('agenda');assert.equal(voor.status,200);assert.equal(voor.body.afspraken.length,1);
 assert.equal(voor.body.afspraken[0].zorg.allergenen,'SYNTHETISCH MEDISCH');
 wijzig(w);const effectStart=w.effecten.length,stand=structuredClone(w.db.data);
 for(const pad of ['agenda','gemist','afronden','nietverschenen','vastleggen']){
  const r=await w.roep(pad,{actor:{lid:8,manager:true},lid:8,staffId:999});
  if(code===403&&!voordeur&&['agenda','gemist'].includes(pad)){
   assert.equal(r.status,200,pad);
   if(pad==='agenda')assert.deepEqual(r.body.afspraken,[]);else assert.equal(r.body.aantal,0);
  }else assert.equal(r.status,code,pad);
  assert.equal(JSON.stringify(r.body).includes('SYNTHETISCH MEDISCH'),false,pad);
  assert.equal(JSON.stringify(r.body).includes('SYNTHETISCHE-CASUS'),false,pad);
 }
 assert.equal(w.effecten.length,effectStart);assert.deepEqual(w.db.data,stand);
});
test('geldige toegewezen professional houdt de bestaande schrijfroute',async t=>{
 const w=await wereld(t),r=await w.roep('vastleggen');assert.equal(r.status,200);assert.equal(r.body.ok,true);
 assert.ok(w.effecten.includes('meting'));assert.ok(w.effecten.includes('notify'));
});
