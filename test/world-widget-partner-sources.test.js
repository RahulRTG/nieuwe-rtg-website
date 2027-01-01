'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {startServer,stop}=require('./helper');
test('zakelijke widget gebruikt zaakidentiteit en weigert late antwoorden na sessiewisseling', {timeout:90000}, async()=>{
 const srv=await startServer({env:{RTG_AI_UIT:'1'}});let module;
 async function post(url,body,token){const r=await fetch(srv.base+url,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});return {status:r.status,...await r.json()};}
 try {
  const roster=await post('/api/supplier/roster',{code:'KIKUNOI'}),manager=roster.staff.find(x=>x.role==='manager');
  const login=await post('/api/supplier/login',{code:'KIKUNOI',staffId:manager.id,pin:'1234'});assert.ok(login.token);
  const point=await post('/api/supplier/horeca/haccp/punt',{naam:'Eigen meetpunt',min:0,max:4},login.token);assert.equal(point.status,200);
  let token=login.token,release,pending;const calls=[];
  const window={localStorage:{getItem:key=>{assert.equal(key,'rtg_sup_token');return token;}},
   addEventListener(){},removeEventListener(){},RTGModuleSDK:{define:(_,factory)=>factory},
   fetch:async(url,opts)=>{calls.push(url);const r=await fetch(srv.base+url,opts);if(pending)await new Promise(resolve=>{release=resolve;});return r;}};
  const sandbox={window,AbortController};
  vm.runInNewContext(fs.readFileSync('public/shared/interface/workspace-session.js','utf8'),sandbox);
  vm.runInNewContext(fs.readFileSync('public/shared/interface/world-widget-data.js','utf8'),sandbox);
  const data=window.RTGWidgetData;
  module=data.definition()({session:{unchanged:()=>false},request:()=>{throw Error('member request forbidden');}});
  const read=(id,fresh=true)=>module.actions['desktop.widget.read'].run({id,fresh});
  for(const id of data.overviewIds.filter(id=>data.sourceKind(id)==='supplier' && !['redactie','redactie-pda','appstore-uitgever','ovcontrol','ovdienst','ovroutes','sportclub','rijksloket'].includes(id))){
   const first=data.overview(id,await read(id));assert.ok(Array.isArray(first.rows),id);
   assert.deepEqual(data.overview(id,await read(id)),first,'lezen wijzigt de inhoud niet');
  }
  await assert.rejects(read('rijksloket'),e=>e.status===403);
  await assert.rejects(read('appstore-uitgever'),e=>e.status===403);
  for(const id of ['ovcontrol','ovdienst','ovroutes','sportclub'])await assert.rejects(read(id),e=>e.status===403);
  assert.ok(data.overview('horeca-haccp',await read('horeca-haccp')).rows.some(x=>x.title==='Eigen meetpunt'));
  pending=true;const late=read('horeca-events');const denied=assert.rejects(late,e=>e.status===401);
  while(!release)await new Promise(r=>setTimeout(r,5));
  token='changed-account';release();await denied;
  const before=calls.length;await assert.rejects(read('horeca-haccp',false),e=>e.status===401);assert.equal(calls.length,before);
  assert.ok(calls.every(path=>['/api/overheid/bieb/mijn','/api/supplier/mijn/opties','/api/staff/mine','/api/supplier/rtmail/inbox','/api/staff/oog','/api/staff/mob/mijn','/api/supplier/marketing/balie','/api/supplier/handel/mijn','/api/supplier/ov/overzicht','/api/sport/teams','/api/appstore/uitgever','/api/supplier/mob/dispatch','/api/supplier/mob/zakelijk','/api/supplier/service/mijn','/api/supplier/mall/aanvragen','/api/supplier/bezorg/overzicht','/api/supplier/site/mijn','/api/supplier/horeca/rekeningen','/api/supplier/horeca/keuken/bord','/api/supplier/horeca/folio','/api/supplier/horeca/club/gastenlijst','/api/supplier/netwerk/overzicht','/api/supplier/verkoopweg/lijst','/api/supplier/mob/vloot','/api/supplier/horeca/bar','/api/supplier/horeca/event/lijst','/api/supplier/horeca/wijken','/api/supplier/horeca/haccp/logboek'].includes(path)));
 }finally{if(module)module.destroy();await stop(srv);}
});
