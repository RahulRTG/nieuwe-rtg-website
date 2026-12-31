'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),crypto=require('node:crypto');
const {startServer,stop}=require('./helper');
function projections(){const window={};vm.runInNewContext(fs.readFileSync('public/shared/interface/world-widget-data.js','utf8'),{window});return window.RTGWidgetData;}
test('fonds- en loonrunoverzichten lezen zonder initialiseren of boeken',()=>{
 const db={data:{}},writes=[];
 const fonds=require('../server/kern/labfonds')({db,save:()=>writes.push('save'),crypto,anthropic:null,livinglab:()=>{throw Error('preview mag geen onderzoeksstaat initialiseren');}}).labfonds;
 const opslag=require('../server/kern/payroll/opslag')({db});
 const payroll=require('../server/kern/payroll/run').maakRun({opslag,save:()=>writes.push('payroll'),crypto});
 assert.deepEqual(fonds.fondsOverzicht('lid').voorstellen,[]);
 assert.deepEqual(payroll.lijst(),[]);assert.deepEqual(db.data,{});assert.deepEqual(writes,[]);
 fonds.locatieMaak('Widgetlab','NL');fonds.doneer('lid','Amber','widgetlab',100);
 const made=fonds.voorstelMaak('lid','Amber','widgetlab','Onderzoek in de wijk','Onderzoek voor een betere omgeving in de wijk',25);
 assert.equal(made.ok,true);
 db.data.labFonds.voorstellen[0].studieId='gekoppeld-onderzoek';
 assert.equal(Object.hasOwn(fonds.fondsOverzicht('lid').voorstellen[0],'onderzoek'),false);
 db.data.payrollRunsV2=[{id:'run-1',code:'EIGEN',zaak:'Eigen werkgever',periode:'2027-01',stand:'concept',stroken:[],totaalNettoCenten:123456}];
 const before=JSON.stringify(db.data),saved=writes.length,data=projections();
 const view=data.overview('geld-labfonds',fonds.fondsOverzicht('lid'));
 assert.equal(view.rows[0].title,'Onderzoek in de wijk');assert.equal(fonds.fondsOverzicht('ander').mijnBijdrage,0);
 const runView=data.overview('payroll',{runs:payroll.lijst()});
 assert.equal(runView.rows[0].title,'Eigen werkgever');assert.equal(JSON.stringify(runView).includes('123456'),false);
 assert.equal(payroll.lijst('ANDER').length,0);
 assert.equal(JSON.stringify(db.data),before);assert.equal(writes.length,saved);
});
test('uitgavenwidget toont alleen eigen groepen en raakt geen geld of meldingen',()=>{
 const db={data:{}},writes=[];
 const wbw=require('../server/kern/wbw').maakWbw({db,save:()=>writes.push('save'),crypto,schoon:s=>String(s),codenaamVan:k=>k,
  connectieTussen:()=>true,verbActief:()=>true,pay:{stuur:()=>{throw Error('geen betaling tijdens lezen');}},notify:()=>writes.push('notice')});
 assert.deepEqual(wbw.wbwMijn('a').groepen,[]);assert.deepEqual(db.data,{});
 const own=wbw.wbwMaak('a',{naam:'Onze reis',leden:['b']});assert.equal(own.ok,true);
 wbw.wbwUitgave('a',own.groep.id,{oms:'Treinkaartjes',centen:4000});
 const before=JSON.stringify(db.data),saved=writes.length,view=projections().overview('geld-wbw',wbw.wbwMijn('b'));
 assert.equal(view.rows[0].title,'Onze reis');assert.equal(wbw.wbwMijn('ander').groepen.length,0);
 assert.equal(JSON.stringify(view).includes('2000'),false);assert.equal(JSON.stringify(db.data),before);assert.equal(writes.length,saved);
});
test('werk- en medialijsten lezen de echte eigenaar en het expliciete RTG-huis', {timeout:90000},async()=>{
 const srv=await startServer({env:{RTG_AI_UIT:'1'}}),modules=[];
 async function post(url,body,token){const r=await fetch(srv.base+url,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});const j=await r.json();if(!r.ok)throw Object.assign(Error(JSON.stringify(j)),{status:r.status});return j;}
 function client(member,office){
  const calls=[],bodies=[],window={localStorage:{getItem:k=>k==='rtg_office_token'?office:null},addEventListener(){},removeEventListener(){},
   RTGModuleSDK:{define:(_,factory)=>factory},fetch:(url,opts)=>{calls.push(url);bodies.push({url,body:JSON.parse(opts.body)});return fetch(srv.base+url,opts);}};
  const sandbox={window,AbortController};for(const f of ['workspace-session.js','world-widget-data.js'])vm.runInNewContext(fs.readFileSync('public/shared/interface/'+f,'utf8'),sandbox);
  const m=window.RTGWidgetData.definition()({session:{unchanged:()=>true},request:(url,body)=>{calls.push(url);bodies.push({url,body});return post(url,body,member);}});modules.push(m);
  return {calls,bodies,read:async id=>window.RTGWidgetData.overview(id,await m.actions['desktop.widget.read'].run({id,fresh:true}))};
 }
 try{
  const reg=async n=>post('/api/auth/register',{name:n,email:n+Date.now()+'@test.example',phone:'0612345678',password:'geheim123',geboortedatum:'1980-05-05',tier:'rtg'});
  const a=await reg('Eigen'),b=await reg('Ander'),office=await post('/api/office/login',{code:'RTG-OFFICE'});
  const list=await post('/api/mediaos/lijst/maak',{naam:'Eigen ideeën',idem:'widget-eigen-lijst'},a.token);assert.equal(list.ok,true);
  await post('/api/rtgone/intentie',{huis:'rtg',titel:'RTG werkdoel',waarom:'Bronwidget controleren',idem:'widget-rtg'},office.token);
  await post('/api/rtgone/intentie',{huis:'rtf',titel:'RTF werkdoel',waarom:'Gegevenshuizen gescheiden houden',idem:'widget-rtf'},office.token);
  await post('/api/rtgone/goedkeuring',{huis:'rtg',titel:'Menselijk besluit',reden:'Een voorstel blijft een voorstel',omkeerbaar:true,idem:'widget-besluit'},office.token);
  const owner=client(a.token,office.token),other=client(b.token,null);
  assert.equal((await owner.read('media')).rows[0].title,'Eigen ideeën');assert.equal((await other.read('media')).rows.length,0);
  assert.deepEqual(await owner.read('media'),await owner.read('media'));
  const intents=await owner.read('rtgone');assert.ok(intents.rows.some(x=>x.title==='RTG werkdoel'));assert.equal(intents.rows.some(x=>x.title==='RTF werkdoel'),false);
  assert.equal((await owner.read('decision-room')).rows[0].title,'Menselijk besluit');
  await owner.read('geld-labfonds');
  assert.equal(owner.bodies.find(x=>x.url==='/api/labfonds/overzicht').body.overzicht,true);
  assert.ok(owner.bodies.filter(x=>x.url==='/api/rtgone/state').every(x=>x.body.huis==='rtg'));
  assert.ok(Array.isArray((await owner.read('project-room')).rows));assert.ok(Array.isArray((await owner.read('payroll')).rows));
  for(const id of ['rtgone','project-room','decision-room','payroll'])await assert.rejects(other.read(id),e=>e.status===401);
  const after=await post('/api/rtgone/state',{huis:'rtg'},office.token);assert.equal(after.goedkeuringen[0].status,'wacht');assert.equal(after.goedkeuringen[0].stemmen.length,0);
  assert.ok(owner.calls.every(p=>['/api/mediaos/lijsten','/api/rtgone/state','/api/office/payroll/run/lijst','/api/labfonds/overzicht'].includes(p)),'de widget leest alleen metadata, geen media of mutatiepoort');
 }finally{modules.forEach(m=>m.destroy());await stop(srv);}
});
