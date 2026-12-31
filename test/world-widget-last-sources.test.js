
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const no=()=>{throw Error('preview mag niet schrijven');};
test('Rijksloket leest uitsluitend bestaande installaties van de aangemelde ambtenaar',()=>{
 const db={data:{}},api=require('../server/kern/rijksbieb').maakRijksBieb({db,save:no}).rijksbieb;
 assert.deepEqual(api.mijnApps('A',{overzicht:true}),[]);assert.deepEqual(db.data,{});
 db.data.rijksInstallaties={A:[0,1,2,3,4],B:[10000]};const before=JSON.stringify(db.data);
 const rows=api.mijnApps('A',{overzicht:true});assert.equal(rows.length,4);assert.deepEqual(Object.keys(rows[0]),['naam','afdeling']);
 assert.notEqual(rows[0].naam,api.mijnApps('B',{overzicht:true})[0].naam);assert.equal(JSON.stringify(db.data),before);
 db.data.rijksInstallaties.A=null;assert.throws(()=>api.mijnApps('A',{overzicht:true}));
});
test('Foundation kantoorclubpreview bevat geen contactgegevens of programma-inhoud en initialiseert niets',()=>{
 const db={data:{}},api=require('../server/kern/rtfclubs')({db,save:no,crypto:require('node:crypto')}).rtfclubs;
 assert.deepEqual(api.overzicht({overzicht:true}),{clubs:[]});assert.deepEqual(db.data,{});
 db.data.rtfClubs=Array.from({length:6},(_,i)=>({naam:'Club '+i,stad:'Stad',status:'actief',contact:'PRIVATE',programma:[{kind:'PRIVATE'}]}));
 const before=JSON.stringify(db.data),out=api.overzicht({overzicht:true});assert.equal(out.clubs.length,4);assert.equal(JSON.stringify(out).includes('PRIVATE'),false);assert.equal(JSON.stringify(db.data),before);
});
test('Foundation inbox bindt de preview aan het sessieprofiel en bewaart de gastpoort',()=>{
 const routes={},calls=[];let guest=false,session=true;
 const rt={adresVoor:(type,code)=>type+':'+code,overzicht:a=>{calls.push(a);return {berichten:[]};},postvak:no};
 require('../server/foundation/leden-mail')({router:{post:(p,...h)=>{routes[p]=h.at(-1);}},G:()=>({}),save:no,
 sessieVan:()=>session?{p:{codenaam:'EIGEN'}}:null,isGast:()=>guest,schoolMailBrug:{dienst:{rtmail:rt}}});
 const res={status(n){this.code=n;return this;},json(j){this.body=j;return this;}};
 routes['/mail/inbox']({body:{overzicht:true,codenaam:'ANDER',adres:'ANDER'}},res);assert.deepEqual(calls,['rtf:EIGEN']);
 guest=true;routes['/mail/inbox']({body:{overzicht:true}},res);assert.equal(res.code,403);assert.equal(calls.length,1);
 guest=false;session=false;routes['/mail/inbox']({body:{overzicht:true}},res);assert.equal(calls.length,1);
});

test('Rijksloket-bron doorloopt de echte zaakpoort; een andere partner en kantoor krijgen geen toegang',{timeout:90000},async()=>{
 const {startServer,stop}=require('./helper'),srv=await startServer({env:{RTG_AI_UIT:'1'}});
 async function post(p,b,t){const r=await fetch(srv.base+p,{method:'POST',headers:{'Content-Type':'application/json',...(t?{Authorization:'Bearer '+t}:{})},body:JSON.stringify(b)});return {status:r.status,...await r.json()};}
 try{
  async function login(code){const r=await post('/api/supplier/roster',{code}),s=r.staff.find(x=>x.role==='manager');return (await post('/api/supplier/login',{code,staffId:s.id,pin:'1234'})).token;}
  const rijk=await login('RIJK'),other=await login('KIKUNOI'),office=(await post('/api/office/login',{code:'RTG-OFFICE'})).token;
  assert.equal((await post('/api/overheid/bieb/installeer',{id:'rijk-1'},rijk)).status,200);
  const p='/api/overheid/bieb/mijn',out=await post(p,{overzicht:true,key:'ANDER',actor:{id:'ANDER'}},rijk);
  assert.equal(out.status,200);assert.equal(out.apps.length,1);assert.deepEqual(Object.keys(out.apps[0]),['naam','afdeling']);
  for(const token of [other,office,null])assert.ok([401,403].includes((await post(p,{overzicht:true},token)).status));
  const clubs=await post('/api/rtfkantoor/clubs',{overzicht:true},office);assert.equal(clubs.status,200);assert.ok(Array.isArray(clubs.clubs));
  assert.ok([401,403].includes((await post('/api/rtfkantoor/clubs',{overzicht:true},rijk)).status));
 }finally{await stop(srv);}
});
