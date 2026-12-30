/* Widgetsignalen komen alleen uit bevestigde mutaties onder dezelfde sessie. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
function fixture(){
  let token='eerste',reply;const signals=[],requests=[];
  const document=new EventTarget();document.querySelector=()=>({addEventListener(){}});
  document.addEventListener('rtg-widget-changed',e=>signals.push(e.detail));
  const window={addEventListener(){},RTGDailyCopy:{value:k=>k}};
  vm.runInNewContext(fs.readFileSync(require.resolve('../public/apps/notities/app/app-01.js'),'utf8')+'\nwindow.api=api;})();',{
    window,document,URLSearchParams,location:{search:''},localStorage:{getItem:()=>token},CustomEvent,
    fetch:(url,options)=>{requests.push({url,options});return new Promise(r=>reply=r);}
  });
  return {api:window.api,signals,requests,session:t=>token=t,
    respond:(status,body)=>reply({status,json:async()=>body}),
    invalid:()=>reply({status:200,json:async()=>{throw new Error('invalid');}})};
}
test('bewaren en verwijderen actualiseren Notities en Agenda; vink en deel alleen Notities',async()=>{
  for(const [action,ids] of [['bewaar',['notities','agenda']],['weg',['notities','agenda']],['vink',['notities']],['deel',['notities']],['mijn',[]],['onbekend',[]]]){
    const f=fixture(),pending=f.api(action,{tekst:'Privé invoer'});
    assert.deepEqual(f.signals,[],'geen optimistische bevestiging');
    f.respond(200,{ok:true,id:'nt12345678',tekst:'Privé bron',gedeeldMet:['Codenaam']});
    assert.equal((await pending).status,200);
    assert.deepEqual(JSON.parse(JSON.stringify(f.signals)),ids.map(id=>({id})),'uitsluitend bron-id, geen vrije inhoud of ontvangers');
    assert.equal(f.requests.length,1,'signaal schrijft zelf niets');
  }
});
test('HTTP-fout, domeinfout, ontbrekende bevestiging en onleesbaar antwoord geven geen bronsignaal',async()=>{
  for(const [status,body] of [[409,{error:'conflict'}],[503,{ok:true}],[200,{ok:true,error:'niet bewaard'}],[200,{}],[200,{ok:'true'}]]){
    const f=fixture(),pending=f.api('bewaar',{});f.respond(status,body);await pending;assert.deepEqual(f.signals,[]);
  }
  const f=fixture(),pending=f.api('weg',{});f.invalid();await pending;assert.deepEqual(f.signals,[]);
});
test('een gewijzigde sessie blokkeert signalen voor oude en late verzoeken',async()=>{
  const f=fixture(),pending=f.api('bewaar',{});f.session('ander');f.respond(200,{ok:true});
  assert.equal((await pending).status,401);assert.deepEqual(f.signals,[]);
  assert.equal((await f.api('weg',{})).status,401);assert.equal(f.requests.length,1);
});
