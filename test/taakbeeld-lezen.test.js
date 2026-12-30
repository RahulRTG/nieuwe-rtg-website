/* Leesdiagnostiek is geen voltooide handeling. De echte stuur- en luscode
   roept hier een lokale HTTP-fixture aan; volledige lid-/browserketen staat
   daarnaast in taakbeeld-model.test.js en taakbeeld.e2e.js. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const http=require('node:http'),crypto=require('node:crypto');
const {maakStuur}=require('../server/kern/stuur');
const maakLusstap=require('../server/kern/stuur/lusstap');
const {taakBeeld,eindtekst}=require('../server/kern/stuur/taakbeeld');
const tekenaar=require('../public/shared/edge/taakbeeld');
const {NIVEAUS}=require('../server/kern/stuur/beleid');

test('lezen door lid, ondernemer en medewerker blijft lezen door HTTP, stuurlus en taakbeeld heen',async()=>{
 const ontvangen=[];
 const srv=http.createServer((req,res)=>{
  ontvangen.push({pad:req.url,auth:req.headers.authorization});req.resume();
  res.setHeader('content-type','application/json');
  // Een antwoord/body heeft geen zeggenschap over zijn uitvoeringsniveau.
  res.end(JSON.stringify({ok:true,niveau:NIVEAUS.klein,gedaan:true,waarde:'proefinformatie'}));
 });
 await new Promise(r=>srv.listen(0,'127.0.0.1',r));
 try{
  const stuur=maakStuur({crypto,app:{}}),acties=[];
  const stap=maakLusstap({stuurRoep:stuur.stuurRoep,vuil:{meldToolantwoord(){}}});
  const req={socket:{localPort:srv.address().port},get:n=>n==='authorization'?'Bearer alleen-proeffixture':undefined};
  for(const [wereld,pad] of [['member','/api/agenda/mijn'],['supplier','/api/supplier/state'],['staff','/api/staff/fluister/profiel']]){
   const uit=await stap.voerUit(req,{name:'doe',input:{pad,body:{niveau:NIVEAUS.klein},zeker:true,begrepen:'Alleen de toegestane gegevens ophalen'}},
    {wereld,acties,paden:()=>[pad]});
   assert.equal(uit.status,200);assert.equal(uit.antwoord.waarde,'proefinformatie');
  }
  assert.equal(ontvangen.length,3);assert.ok(ontvangen.every(r=>r.auth==='Bearer alleen-proeffixture'));
  const taak=taakBeeld({acties});assert.deepEqual(taak.uitgevoerd,[]);
  assert.ok(acties.every(a=>a.niveau===NIVEAUS.lezen),'serverbeleid wint van body en antwoord');
  assert.equal(taak.gelezen.length,3);assert.deepEqual(taak.onbevestigd,[]);
  assert.match(taak.grens,/informatie is opgehaald/i);
  assert.equal(eindtekst('',acties),'De informatie is opgehaald.');
  const zichtbaar=tekenaar.regels(taak).map(r=>r.tekst).join('\n');
  assert.match(zichtbaar,/informatie opgehaald/);assert.doesNotMatch(zichtbaar,/een stap -- uitgevoerd/);
 }finally{await new Promise(r=>{srv.close(r);srv.closeAllConnections();});}
});

test('een onbekende succesvolle aanroep krijgt geen uitvoering toegewezen',()=>{
 for(const niveau of [undefined,'verzonnen',NIVEAUS.verboden]){
  const acties=[{pad:'/api/onbekend',status:200,niveau}],taak=taakBeeld({acties});
  assert.deepEqual(taak.uitgevoerd,[]);assert.deepEqual(taak.gelezen,[]);
  assert.equal(taak.onbevestigd.length,1);assert.equal(taak.onbevestigd[0].uitkomst,'ONBEVESTIGD');
  assert.match(eindtekst('',acties),/uitkomsten zijn nog niet bevestigd/);
  assert.match(tekenaar.regels(taak).map(r=>r.tekst).join('\n'),/uitkomst niet bevestigd/);
 }
});

test('lezen, kleine handeling en menselijke bevestiging behouden hun afzonderlijke betekenis',()=>{
 const acties=[{pad:'/api/agenda/mijn',status:200,niveau:NIVEAUS.lezen},
  {pad:'/api/member/voorstel/intrek',status:200,niveau:NIVEAUS.klein},
  {pad:'/api/agenda/toevoegen',status:428,goedkeuring:{id:'proef'}},
  {pad:'/api/geweigerd',status:403,niveau:NIVEAUS.lezen}];
 const t=taakBeeld({acties});assert.deepEqual(t.gelezen.map(a=>a.pad),['/api/agenda/mijn']);
 assert.deepEqual(t.uitgevoerd.map(a=>a.pad),['/api/member/voorstel/intrek']);
 assert.deepEqual(t.wachtOpBevestiging,['/api/agenda/toevoegen']);assert.deepEqual(t.geweigerd,['/api/geweigerd']);
 const opnieuw=taakBeeld({acties:[...acties,{pad:'/api/agenda/mijn',status:503,niveau:NIVEAUS.lezen}]});
 assert.deepEqual(opnieuw.gelezen.map(a=>a.pad),['/api/agenda/mijn']);assert.ok(opnieuw.geweigerd.includes('/api/agenda/mijn'));
});
