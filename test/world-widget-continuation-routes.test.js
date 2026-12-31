/* De nieuwe previews gaan door dezelfde echte deuren als hun apps. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const os=require('node:os'),path=require('node:path'),{startServer,stop,maakBetaaldRtgTestaccount}=require('./helper');
const ids=['reisuitnodiging','mijn-gegevens','werkplek','residentie','krant','stad','foundation-winkel','genootschap','concern','mijn-neigingen','meet','service-bel','gereedschap','geld-bank','clips','browser','home','klankwerk','connect','boardroom','navigatie','veilig-wacht','veilig-vitaal','foundation-geven','foundation-buurtruil','foundation-klimaatfonds'];
function client(request,extra={}){
 const window={...extra,addEventListener(){},removeEventListener(){},RTGModuleSDK:{define:(_,factory)=>factory}};
 vm.runInNewContext(fs.readFileSync('public/shared/interface/world-widget-data.js','utf8'),{window,AbortController});
 const data=window.RTGWidgetData,module=data.definition()({session:{unchanged:()=>true},request,services:{familyRequest:data.familyRequest}});
 return {data,module,read:id=>module.actions['desktop.widget.read'].run({id,fresh:true})};
}
test('Zesentwintig ledenpreviews behouden de echte sessie en laten widgetinvoer geen eigenaar kiezen',{timeout:90000},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-widget-more-')),srv=await startServer({env:{RTG_AI_UIT:'1',RTG_DATA_DIR:dir}}),modules=[];
 async function post(url,body={},token){const r=await fetch(srv.base+url,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});const j=await r.json();if(!r.ok)throw Object.assign(Error(j.error||'request-failed'),{status:r.status});return j;}
 try{
  async function register(name,paid){const email=name+Date.now()+'@widget.test',r=await post('/api/auth/register',{name,email,phone:'0612345678',password:'geheim123',geboortedatum:'1980-05-05'});if(paid)maakBetaaldRtgTestaccount(dir,email);return r;}
  const a=await register('Eigen',true),b=await register('Ander',true),g=await register('Gast',false),calls=[];
  const own=client((url,body)=>{calls.push({url,body});return post(url,body,a.token);}),other=client((url,body)=>post(url,body,b.token)),guest=client((url,body)=>post(url,body,g.token)),out=client(post);modules.push(own.module,other.module,guest.module,out.module);
  for(const id of ids){const r=await own.read(id);assert.ok(Array.isArray(own.data.overview(id,r).rows),id);await assert.rejects(out.read(id),e=>e.status===401);}
  for(const id of ['geld-bank','clips','klankwerk','navigatie'])await assert.rejects(guest.read(id),e=>e.status===403,id);
  for(const id of ['boardroom','foundation-geven','foundation-buurtruil','foundation-klimaatfonds'])assert.ok(Array.isArray(guest.data.overview(id,await guest.read(id)).rows),'een echt gratis account houdt bestaande toegang');
  await post('/api/genootschap/richt-op',{naam:'Eigen kring',soort:'geheim'},a.token);
  assert.equal(own.data.overview('genootschap',await own.read('genootschap')).rows[0].title,'Eigen kring');
  assert.equal(other.data.overview('genootschap',await other.read('genootschap')).rows.length,0);
  await post('/api/concern/entiteit/nieuw',{naam:'Eigen bedrijf',land:'NL'},a.token);
  assert.equal(own.data.overview('concern',await own.read('concern')).rows[0].title,'Eigen bedrijf');
  assert.equal(other.data.overview('concern',await other.read('concern')).rows.length,0);
  const room=await post('/api/meet/maak',{titel:'Eigen overleg'},a.token);
  const rooms=await own.read('meet');assert.equal(own.data.overview('meet',rooms).rows[0].title,'Eigen overleg');
  assert.equal(JSON.stringify(rooms).includes(room.code),false);assert.equal(other.data.overview('meet',await other.read('meet')).rows.length,0);
  const house=await post('/api/home',{},a.token),lamp=house.kamers.flatMap(k=>k.apparaten).find(x=>x.soort==='lamp');assert.ok(lamp);
  await post('/api/home/scene/bewaar',{naam:'Eigen avond',uitleg:'PRIVATE',standen:{[lamp.id]:{aan:true}}},a.token);
  const saved=await own.read('home');assert.equal(own.data.overview('home',saved).rows[0].title,'Eigen avond');assert.equal(JSON.stringify(saved).includes('PRIVATE'),false);
  assert.equal(other.data.overview('home',await other.read('home')).rows.length,0);
  await own.module.actions['desktop.widget.read'].run({id:'home',fresh:true,body:{key:'ander',overzicht:false}});
  assert.ok(calls.every(c=>c.body.overzicht===true));assert.ok(calls.every(c=>!Object.hasOwn(c.body,'key')));
 }finally{modules.forEach(m=>m.destroy());await stop(srv);fs.rmSync(dir,{recursive:true,force:true});}
});
test('Gevoel wist toegang na intrekking; Geld & Later blijft achter de gezinsdeur',{timeout:90000},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-widget-consent-')),srv=await startServer({env:{RTG_AI_UIT:'1',RTG_DATA_DIR:dir}});let f;
 async function post(url,body){const r=await fetch(srv.base+url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const j=await r.json();assert.equal(r.status,200,JSON.stringify(j));return j;}
 try{
  const g=await post('/api/foundation/gezin/maak',{gezinsnaam:'Widget gezin',naam:'Ouder',pin:'1234'}),cred={code:g.code,token:g.token};
  let current={...cred,profiel:{id:'ouder',rol:'ouder'}};
  f=client(()=>{throw Error('member credential forbidden');},{Sessie:{huidig:()=>current},fetch:(url,opts)=>fetch(srv.base+url,opts)});
  await assert.rejects(f.read('foundation-gevoel'),e=>e.status===403);
  await post('/api/rtf/welzijn/toestemming',{...cred,aan:true});
  await post('/api/rtf/welzijn/stemming',{...cred,gevoel:'rustig',notitie:'PRIVATE'});
  const r=await f.read('foundation-gevoel');assert.equal(f.data.overview('foundation-gevoel',r).rows[0].title,'rustig');assert.equal(JSON.stringify(r).includes('PRIVATE'),false);
  assert.ok(Array.isArray(f.data.overview('foundation-geld-later',await f.read('foundation-geld-later')).rows));
  await post('/api/rtf/welzijn/toestemming',{...cred,aan:false});await assert.rejects(f.read('foundation-gevoel'),e=>e.status===403);
  current=null;await assert.rejects(f.read('foundation-geld-later'),e=>e.status===401);
 }finally{if(f)f.module.destroy();await stop(srv);fs.rmSync(dir,{recursive:true,force:true});}
});
test('Bankpreview leest metadata zonder saldo, IBAN, akkoord of bankopening te veranderen',()=>{
 const db={data:{}},ctx={db,save(){throw Error('write');},lezen:require('../server/kern/bank/lezen')(()=>db.data),SOORTEN:{betaal:'Betaalrekening'},bankregie:{bankLedenAan:()=>false}},api=require('../server/kern/bank/ledenbank')(ctx,{vanLid(){throw Error('full account read');}});
 assert.deepEqual(api.bankLedenOverzicht('a',{overzicht:true}).rekeningen,[]);assert.deepEqual(db.data,{});
 db.data.bankRekeningen={secret:{codenaam:'a',naam:'Eigen rekening',soort:'betaal',iban:'PRIVATE',bevroren:true},other:{codenaam:'b',naam:'Andere rekening'}};
 const before=JSON.stringify(db.data),r=api.bankLedenOverzicht('a',{overzicht:true});assert.deepEqual(r.rekeningen,[{naam:'Eigen rekening',soort:'Betaalrekening',bevroren:true}]);assert.equal(r.online,false);assert.match(r.uitleg,/nog niet live/);assert.equal(JSON.stringify(r).includes('PRIVATE'),false);assert.equal(JSON.stringify(db.data),before);
 db.data.bankRekeningen=[];assert.throws(()=>api.bankLedenOverzicht('a',{overzicht:true}),/geldige kaartvorm/);
});
test('Klokpreview neemt alleen eigen actieve instellingen over en voert geen alarm of opruiming uit',()=>{
 const db={data:{}},api=require('../server/kern/klok').maakKlok({db,save(){throw Error('write');}});
 assert.deepEqual(api.klokLijst('a',{overzicht:true}).momenten,[]);assert.deepEqual(db.data,{});
 db.data.klok={'lid:a':{timers:[{label:'Verlopen',eindOp:'2000-01-01',af:false},{label:'Afgerond',af:true}],wekkers:[{label:'Wakker',tijd:'07:00',aan:true},{label:'Uit',tijd:'08:00',aan:false}]},'lid:b':{timers:[{label:'Ander',af:false}],wekkers:[]}};
 const before=JSON.stringify(db.data),r=api.klokLijst('a',{overzicht:true});assert.deepEqual(r.momenten.map(x=>x.naam),['Verlopen','Wakker']);assert.match(r.uitleg,/bevestigt niet/);assert.equal(JSON.stringify(db.data),before);
 db.data.klok['lid:a'].timers={};assert.throws(()=>api.klokLijst('a',{overzicht:true}),/ongeldige leesvorm/);
});
