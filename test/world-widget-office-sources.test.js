'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {startServer,stop}=require('./helper');
test('kantoorwidgets blijven bij kantooridentiteit en geven geen accountrechten door', {timeout:90000}, async()=>{
 const srv=await startServer({env:{RTG_AI_UIT:'1'}});let module;
 async function post(url,body,token){const r=await fetch(srv.base+url,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});return {status:r.status,...await r.json()};}
 try {
  const login=await post('/api/office/login',{code:'RTG-OFFICE'});assert.ok(login.token);
  const account=await post('/api/auth/register',{name:'Geen kantoor',email:'geen-kantoor'+Date.now()+'@test.example',phone:'0612345678',password:'geheim123',geboortedatum:'1980-05-05',tier:'rtg'});
  let token=login.token;const paths=[];
  const window={localStorage:{getItem:key=>{assert.equal(key,'rtg_office_token');return token;}},
   addEventListener(){},removeEventListener(){},RTGModuleSDK:{define:(_,factory)=>factory},
   fetch:(url,opts)=>{paths.push(url);return fetch(srv.base+url,opts);}};
  const sandbox={window,AbortController};
  vm.runInNewContext(fs.readFileSync('public/shared/interface/workspace-session.js','utf8'),sandbox);
  vm.runInNewContext(fs.readFileSync('public/shared/interface/world-widget-data.js','utf8'),sandbox);
  const data=window.RTGWidgetData;
  module=data.definition()({session:{unchanged:()=>false},request:()=>{throw Error('member request forbidden');}});
  const read=id=>module.actions['desktop.widget.read'].run({id,fresh:true});
  for(const id of data.overviewIds.filter(id=>data.sourceKind(id)==='office')){
    if(id==='service'){await assert.rejects(read(id),e=>e.status===403);continue;}
    const response=await read(id);assert.ok(Array.isArray(data.overview(id,response).rows),id);
  }
  assert.equal(paths.length,16);
  for(const path of paths)assert.ok([401,403].includes((await post(path,{},account.token)).status),path+' weigert ledencredentials');
  token='';await assert.rejects(read('merken'),e=>e.status===401);
  assert.equal(paths.length,16,'uitloggen veroorzaakt geen nieuw kantoorverzoek');
 }finally{if(module)module.destroy();await stop(srv);}
});
