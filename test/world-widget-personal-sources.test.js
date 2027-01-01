'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {startServer,stop}=require('./helper');
function client(request=()=>{throw Error('unexpected request');}) {
 const window={addEventListener(){},removeEventListener(){},RTGModuleSDK:{define:(_,factory)=>factory}};
 vm.runInNewContext(fs.readFileSync('public/shared/interface/world-widget-data.js','utf8'),{window,AbortController});
 const data=window.RTGWidgetData,module=data.definition()({session:{unchanged:()=>true},request});
 return {data,module,read:id=>module.actions['desktop.widget.read'].run({id,fresh:true})};
}
test('Walletpreview leest begrensde eigen metadata zonder toegangscodes of opslagaanmaak',()=>{
 const db={data:{}},writes=[],wallet=require('../server/kern/wallet').maakWallet({db,save:()=>writes.push(1)}).wallet,f=client();
 assert.deepEqual(wallet.lijst('a',{overzicht:true}).items,[]);assert.deepEqual(db.data,{});
 db.data.wallet={a:Array.from({length:6},(_,i)=>({titel:'Eigen kaart '+i,soort:'sleutel',geldigTot:'2027-01-31',code:'GEHEIM',saldo:900,id:'private-id'})),b:[{titel:'Ander lid'}]};
 const before=JSON.stringify(db.data),data=wallet.lijst('a',{overzicht:true});
 assert.equal(data.items.length,4);assert.deepEqual(Object.keys(data.items[0]),['titel','soort','geldigTot']);
 const view=f.data.overview('geld-wallet',data);assert.equal(view.rows.length,3);assert.equal(view.more,true);
 assert.equal(view.rows[0].title,'Eigen kaart 0');assert.equal(JSON.stringify(data).includes('GEHEIM'),false);
 assert.equal(JSON.stringify(db.data),before);assert.equal(writes.length,0);
 db.data.wallet.a={};assert.throws(()=>wallet.lijst('a',{overzicht:true}),/ongeldige leesvorm/);f.module.destroy();
});
test('Métierpreview onderscheidt bewezen werk en zelf opgegeven ervaring zonder naamvrijgave',()=>{
 const db={data:{}},forbidden=()=>{throw Error('no write or identity lookup');};
 const api=require('../server/kern/metier')({db,save:forbidden,codenaamVan:forbidden}),f=client();
 assert.deepEqual(api.werkOverzicht('a').rollen,[]);assert.deepEqual(db.data,{});
 db.data.metier={profiel:{a:{rollen:[{wat:'Ontwerper',waar:'Zelf opgegeven',bevestigd:true,naam:'privé'}]},b:{rollen:[{wat:'Ander lid'}]}}};
 db.data.accountRollen={a:[{rol:'personeel',naam:'Gastheer',zaakNaam:'Eigen zaak'}],b:[{rol:'zaak',zaakNaam:'Andere zaak'}]};
 const before=JSON.stringify(db.data),data=api.werkOverzicht('a'),view=f.data.overview('geld-metier',data);
 assert.equal(view.rows.length,2);assert.equal(view.rows[0].status,'workConfirmed');assert.equal(view.rows[1].status,'workDeclared');
 assert.equal(view.rows[0].title,'Gastheer');assert.equal(view.rows[1].title,'Ontwerper');
 assert.equal(JSON.stringify(data).includes('privé'),false);assert.equal(JSON.stringify(db.data),before);
 db.data.metier.profiel.a.rollen={};assert.throws(()=>api.werkOverzicht('a'),/ongeldig werkprofiel/);f.module.destroy();
});
test('Balanspreview leest alleen de agenda van het eigen account en geen zorg of betaalpatroon',()=>{
 const db={data:{}},forbidden=()=>{throw Error('no health or staff read');};
 const api=require('../server/kern/balans').maakBalans({db,zorgVan:forbidden,klokVan:forbidden}).balans,f=client(),nu=new Date('2027-01-12T12:00:00Z');
 const blank=api.agendaOverzicht('a',nu);assert.deepEqual(db.data,{});assert.match(blank.adviezen[0].tekst,/7 dagen/);
 db.data.agendas={'lid:a':[{datum:'2027-01-12',titel:'Geheim',tijd:'20:00'}],'lid:b':Array.from({length:7},(_,i)=>({datum:'2027-01-'+(12+i),titel:'Andere agenda'}))};
 Object.defineProperty(db.data,'payBoekingen',{get:forbidden});
 const before=JSON.stringify(db.data),data=api.agendaOverzicht('a',nu),view=f.data.overview('geld-balans',data);
 assert.match(view.rows[0].title,/6 dagen/);assert.match(view.note,/2027-01-12.*2027-01-18/);
 assert.equal(JSON.stringify(data).includes('Geheim'),false);assert.equal(JSON.stringify(db.data),before);
 db.data.agendas['lid:a']={};assert.throws(()=>api.agendaOverzicht('a',nu),/ongeldige agenda/);f.module.destroy();
});
test('persoonlijke widgets gebruiken echte eigenaarsroutes en weigeren andere identiteiten', {timeout:90000},async()=>{
 const srv=await startServer({env:{RTG_AI_UIT:'1'}}),modules=[];
 async function post(url,body={},token){const r=await fetch(srv.base+url,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});const j=await r.json();if(!r.ok)throw Object.assign(Error(j.error||'request-failed'),{status:r.status});return j;}
 try {
  async function member(name){return post('/api/auth/register',{name,email:name+Date.now()+'@widget.test',phone:'0612345678',password:'geheim123',geboortedatum:'1980-05-05',tier:'rtg'});}
  const a=await member('eigen'),b=await member('ander'),calls=[];
  const own=client((path,body)=>{calls.push({path,body});return post(path,body,a.token);}),other=client((path,body)=>post(path,body,b.token)),guest=client(post);modules.push(own.module,other.module,guest.module);
  await post('/api/wallet/voeg',{soort:'ticket',titel:'Eigen toegang',code:'NIET-TONEN'},a.token);
  await post('/api/metier/rol',{wat:'Eigen beroep',waar:'Eigen organisatie',bevestigd:true},a.token);
  for(const id of ['geld-wallet','geld-metier','geld-balans','pay']){
   const first=await own.read(id),again=await own.read(id);
   delete first.widgetReadAt;delete again.widgetReadAt;assert.deepEqual(first,again);
   await assert.rejects(guest.read(id),e=>e.status===401||e.status===403);
  }
  assert.equal(own.data.overview('geld-wallet',await own.read('geld-wallet')).rows[0].title,'Eigen toegang');
  assert.equal(own.data.overview('geld-metier',await own.read('geld-metier')).rows[0].status,'workDeclared');
  assert.equal(other.data.overview('geld-wallet',await other.read('geld-wallet')).rows.length,0);
  assert.equal(other.data.overview('geld-metier',await other.read('geld-metier')).rows.length,0);
  assert.equal((await own.read('pay')).saldo,0);
  assert.ok(calls.every(x=>['/api/wallet','/api/metier/ik','/api/balans','/api/pay/overzicht'].includes(x.path)));
  assert.ok(calls.filter(x=>x.path!=='/api/pay/overzicht').every(x=>x.body.overzicht===true));
 }finally{modules.forEach(m=>m.destroy());await stop(srv);}
});
