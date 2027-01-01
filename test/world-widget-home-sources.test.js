'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {startServer,stop,maakBetaaldRtgTestaccount}=require('./helper');
const os=require('node:os'),path=require('node:path');
function client(request=()=>{throw Error('unexpected request');}) {
 const window={addEventListener(){},removeEventListener(){},RTGModuleSDK:{define:(_,factory)=>factory}};
 vm.runInNewContext(fs.readFileSync('public/shared/interface/world-widget-data.js','utf8'),{window,AbortController});
 const data=window.RTGWidgetData,module=data.definition()({session:{unchanged:()=>true},request});
 return {data,module,read:id=>module.actions['desktop.widget.read'].run({id,fresh:true})};
}
test('Kluiswidgets lezen uitsluitend hun eigen appmap zonder opruimen, bytes of gedeelde kluizen',()=>{
 const db={data:{}},read=require('../server/kern/bestanden-overzicht')({lees:()=>db.data.bestanden}),f=client();
 for(const id of ['memo','scanner','woningdossier'])assert.deepEqual(read('a',id),{items:[]});
 assert.deepEqual(db.data,{});
 const folders=[{id:'m',naam:"Memo's"},{id:'s',naam:'Scans'},{id:'w',naam:'WONINGDOSSIER'}];
 const items=folders.flatMap(m=>Array.from({length:6},(_,i)=>({id:m.id+i,map:m.id,naam:m.naam+i,mime:'application/pdf',gewijzigd:'2027-01-0'+(i+1),ref:'GEHEIM',gedeeldMet:['NIET-TONEN']})));
 items.push({map:'m',naam:'Weg',weg:true,wegOp:'2020-01-01'},{map:null,naam:'Los bestand'});
 db.data.bestanden={'lid:a':{mappen:folders,items}};
 Object.defineProperty(db.data.bestanden,'lid:b',{get(){throw Error('andere kluis gelezen');}});
 const before=JSON.stringify(db.data);
 for(const [id,prefix] of [['memo',"Memo's"],['scanner','Scans'],['woningdossier','WONINGDOSSIER']]){
  const data=read('a',id),view=f.data.overview(id,data);assert.equal(data.items.length,4);assert.equal(view.rows.length,3);assert.equal(view.more,true);
  assert.equal(view.rows[0].title,prefix+'5');assert.match(view.rows[0].detail,/6 jan/);assert.equal(view.rows[0].detail.includes('2027-01-06'),false);assert.deepEqual(Object.keys(data.items[0]),['naam','mime','gewijzigd']);
 }
 assert.deepEqual(read('c','memo'),{items:[]});assert.equal(read('a','onbekend').status,400);
 assert.equal(JSON.stringify(db.data),before);db.data.bestanden['lid:a'].items={};assert.throws(()=>read('a','memo'),/ongeldige leesvorm/);
 f.module.destroy();
});
test('Wonen toont open onderhoud met duidelijke context en zonder vrije notities',()=>{
 const db={data:{}},api=require('../server/kern/woningonderhoud')({db,save(){throw Error('write');}}).woningOnderhoud,f=client();
 assert.deepEqual(api.lijst('a',{overzicht:true}),{meldingen:[]});assert.deepEqual(db.data,{});
 db.data.woningOnderhoud={a:[{titel:'Kraan',plek:'Keuken',status:'gemeld',notitie:'PRIVATE',gemaaktAt:'2027-01-01'}, {titel:'Klaar',status:'opgelost'}],b:[{titel:'Ander huis'}]};
 const before=JSON.stringify(db.data),data=api.lijst('a',{overzicht:true}),view=f.data.overview('wonen',data);
 assert.equal(view.rows.length,1);assert.equal(view.context,'homeMaintenance');assert.equal(view.rows[0].title,'Kraan');
 assert.equal(JSON.stringify(data).includes('PRIVATE'),false);assert.equal(JSON.stringify(db.data),before);
 db.data.woningOnderhoud.a=null;assert.throws(()=>api.lijst('a',{overzicht:true}),/ongeldige leesvorm/);f.module.destroy();
});
test('Theater leest eigen werkopdrachten zonder kijkgedrag of opslagaanmaak en meldt verdwenen video',()=>{
 const db={data:{}},T=require('../server/kern/theater/opslag')({db}),forbidden=()=>{throw Error('write or init');};
 const api=require('../server/kern/theater/kijkplicht')({db,save:forbidden,lijsten:forbidden,zakenVan:key=>key==='a'?[{code:'zaak',naam:'Atelier'}]:[],videoMet:id=>T.kijk('theaterVideos').find(v=>v.id===id)}),f=client();
 assert.deepEqual(api.kijkplichtMijn('a',{overzicht:true}).rijen,[]);assert.deepEqual(db.data,{});
 db.data.theaterKijkplicht=[{zaakCode:'zaak',videoId:'v',uiterlijk:'2027-01-15',gedaan:{a:'2027-01-01',b:'privé'}},{zaakCode:'zaak',videoId:'weg',gedaan:{}},{zaakCode:'ander',videoId:'x',gedaan:{}}];
 db.data.theaterVideos=[{id:'v',titel:'Werkinstructie',ref:'SECRET',sleutel:'SECRET'}];
 const before=JSON.stringify(db.data),data=api.kijkplichtMijn('a',{overzicht:true}),view=f.data.overview('theater',data);
 assert.equal(view.rows.length,2);assert.equal(view.rows[0].status,'completed');assert.equal(view.rows[1].title,'Video niet meer beschikbaar');
 assert.equal(JSON.stringify(data).includes('SECRET'),false);assert.deepEqual(api.kijkplichtMijn('b',{overzicht:true}).rijen,[]);assert.equal(JSON.stringify(db.data),before);
 db.data.theaterVideos={};assert.throws(()=>api.kijkplichtMijn('a',{overzicht:true}),/ongeldige leesvorm/);f.module.destroy();
});
test('Retourpreview berekent verval zonder opgeslagen besluiten of betaalstatus te veranderen',()=>{
 const moment=Date.parse('2027-01-12'),db={data:{}},api=require('../server/kern/commerce/retour')({db,save(){throw Error('write');},nu:()=>moment}),f=client();
 assert.deepEqual(api.vanKoper('a',{overzicht:true}),[]);assert.deepEqual(db.data,{});
 db.data.commerceRetouren=[{sleutel:'a',titel:'Eigen retour',verkoperNaam:'Atelier',stand:'gevraagd',at:moment-61*864e5,stappen:[],codenaam:'SECRET',centen:123}, {sleutel:'b',titel:'Andere retour',stand:'gevraagd',at:moment}];
 const before=JSON.stringify(db.data),retouren=api.vanKoper('a',{overzicht:true});
 assert.match(retouren[0].standLabel,/vervallen/i);assert.equal(retouren.length,1);assert.deepEqual(Object.keys(retouren[0]),['titel','verkoperNaam','standLabel']);
 assert.equal(f.data.overview('commerce',{retouren}).context,'returnRequests');assert.equal(JSON.stringify(db.data),before);f.module.destroy();
});
test('Zes widgets gebruiken de echte eigenaarsroutes met afzonderlijke mapcache en accountisolatie',{timeout:90000},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-widget-home-'));
 const srv=await startServer({env:{RTG_AI_UIT:'1',RTG_DATA_DIR:dir}}),modules=[];
 async function post(url,body={},token){const r=await fetch(srv.base+url,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});const j=await r.json();if(!r.ok)throw Object.assign(Error(j.error||'request-failed'),{status:r.status});return j;}
 try {
  const register=async name=>{const email=name+Date.now()+'@widget.test';const member=await post('/api/auth/register',{name,email,phone:'0612345678',password:'geheim123',geboortedatum:'1980-05-05',tier:'rtg'});
   await assert.rejects(post('/api/theater/kijkplicht/mijn',{overzicht:true},member.token),e=>e.status===403);
   maakBetaaldRtgTestaccount(dir,email);return member;};
  const a=await register('eigen'),b=await register('ander'),calls=[];
  const own=client((path,body)=>{calls.push({path,body});return post(path,body,a.token);}),other=client((path,body)=>post(path,body,b.token)),guest=client(post);modules.push(own.module,other.module,guest.module);
  for(const name of ["Memo's",'Scans','Woningdossier']){
   const map=await post('/api/bestanden/map',{naam:name},a.token);
   await post('/api/bestanden/upload',{naam:name+' document',map:map.id,dataUrl:'data:text/plain;base64,ZWlnZW4='},a.token);
  }
  await post('/api/home/onderhoud/meld',{titel:'Eigen kraan',plek:'Keuken',notitie:'NIET-TONEN'},a.token);
  for(const id of ['memo','scanner','woningdossier','wonen','theater','commerce']){
   const data=await own.read(id),view=own.data.overview(id,data);assert.ok(view);
   assert.equal(other.data.overview(id,await other.read(id)).rows.length,0);
   await assert.rejects(guest.read(id),e=>e.status===401||e.status===403);
  }
  assert.equal(own.data.overview('memo',await own.read('memo')).rows[0].title,"Memo's document");
  assert.equal(own.data.overview('scanner',await own.read('scanner')).rows[0].title,'Scans document');
  assert.equal(own.data.overview('woningdossier',await own.read('woningdossier')).rows[0].title,'Woningdossier document');
  assert.ok(calls.every(x=>x.body.overzicht===true));
  const original=await post('/api/home/onderhoud',{},a.token);assert.equal(original.meldingen[0].notitie,'NIET-TONEN');
 }finally{modules.forEach(m=>m.destroy());await stop(srv);fs.rmSync(dir,{recursive:true,force:true});}
});
test('Memo, Scanner en Woningdossier delen geen cache en aanroepers kunnen de map niet overschrijven',async()=>{
 const calls=[],f=client(async(path,body)=>{calls.push({path,body});return {items:[{naam:body.onderdeel,mime:'text/plain',gewijzigd:'2027-01-06T10:00:00Z'}]};});
 try {
  const read=id=>f.module.actions['desktop.widget.read'].run({id,onderdeel:'ander',key:'ander'});
  const ids=['memo','scanner','woningdossier'];
  const first=await Promise.all(ids.map(read)),again=await Promise.all(ids.map(read));
  assert.equal(calls.length,3);assert.deepEqual(first.map(x=>x.items[0].naam),ids);assert.deepEqual(again.map(x=>x.items[0].naam),ids);
  assert.deepEqual(calls.map(x=>JSON.parse(JSON.stringify(x.body))),ids.map(onderdeel=>({overzicht:true,onderdeel})));
 }finally{f.module.destroy();}
});
