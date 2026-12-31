'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
function fixture(){
 const store=new Map(),requests=[],events=[],slots=[];let session={code:'family',token:'first',profiel:{id:'child'}};
 const window={dispatchEvent:e=>events.push(e)};
 const document={documentElement:{hasAttribute:()=>true,classList:{remove(){}},setAttribute(){}},querySelector:()=>({}),getElementById:()=>null};
 const localStorage={getItem:k=>store.has(k)?store.get(k):null,setItem:(k,v)=>store.set(k,v)};
 const context={window,document,localStorage,location:{pathname:'/apps/foundation/cv.html'},AbortController,CustomEvent:class{constructor(type,opts){this.type=type;this.detail=opts&&opts.detail;}},fetch:(url,opts)=>new Promise(resolve=>requests.push({url,opts,resolve}))};
 const code=fs.readFileSync('public/apps/foundation/sessie/sessie-00.js','utf8')+fs.readFileSync('public/apps/foundation/sessie/sessie-00e.js','utf8');
 context.session=()=>session;context.slots=slots;
 vm.runInNewContext(code+`\nlees=session;function toegangSlot(reason){toegangBewijs=null;slots.push(reason);}function herstelToegangAchtergrond(){}window.api={check:controleerToegang,work:lokaalWerk};})(window);`,context);
 return {api:window.api,store,requests,events,slots,localStorage,session:s=>{session=s;}};
}
const grant=async(f,index=0)=>{f.requests[index].resolve({ok:true,json:async()=>({toegestaan:true,groep:'tiener'})});await new Promise(r=>setImmediate(r));};
test('profielcontrole negeert late toestemming van het vorige profiel en opent geen oude pagina voor een nieuwe identiteit',async()=>{
 const f=fixture(),p=f.api.check();f.session({code:'family',token:'second',profiel:{id:'parent'}});await grant(f);await p;
 assert.equal(f.events.length,0);await f.api.check();assert.equal(f.requests.length,1);assert.match(f.slots.at(-1),/profiel is gewijzigd/);
});
test('nieuwe controle annuleert oude lezing; late oude weigering sluit de huidige toestemming niet',async()=>{
 const f=fixture(),old=f.api.check(),fresh=f.api.check();assert.equal(f.requests[0].opts.signal.aborted,true);
 await grant(f,1);await fresh;const count=f.slots.length;
 f.requests[0].resolve({ok:false,json:async()=>({toegestaan:false})});await old;
 assert.equal(f.slots.length,count);assert.equal(f.api.work('cv',()=>true).geldig(),true);
});
test('toestelwerk volgt echte toegang, profielisolatie, grens, quota en gewijzigde bewaarversie',async()=>{
 const f=fixture(),work=f.api.work('cv',v=>v&&typeof v.text==='string');
 assert.throws(()=>work.lees(),/niet bevestigd/);assert.equal(work.bewaar({text:'voor toegang'}),false);
 const p=f.api.check();await grant(f);await p;assert.equal(work.lees(),null);
 assert.equal(work.bewaar({text:'eigen concept'}),true);assert.equal(f.store.size,1);
 assert.equal(work.bewaar({text:'x'.repeat(65536)}),false);
 f.localStorage.setItem=()=>{throw new Error('quota');};assert.equal(work.bewaar({text:'niet veilig'}),false);
 f.localStorage.setItem=(k,v)=>f.store.set(k,v);f.store.set('rtf_cv_family_child','{"text":"ander venster"}');
 assert.equal(work.bewaar({text:'oud venster'}),false);
 f.session({code:'family',token:'second',profiel:{id:'parent'}});assert.equal(work.geldig(),false);assert.equal(work.bewaar({text:'ander profiel'}),false);assert.throws(()=>work.lees());
 assert.equal(f.store.get('rtf_cv_family_child'),'{"text":"ander venster"}');
});
test('beschadigd werk wordt niet overschreven en een eigenaar kan geen ander appvak openen',async()=>{
 const f=fixture();f.store.set('rtf_cv_family_child','{broken');const p=f.api.check();await grant(f);await p;
 const work=f.api.work('cv',()=>true);assert.throws(()=>work.lees());assert.equal(work.bewaar({}),false);
 assert.equal(f.store.get('rtf_cv_family_child'),'{broken');assert.throws(()=>f.api.work('budget',()=>true),/Ongeldige eigenaar/);
});

test('tijdelijke toegangsstoring bewaart concept; definitieve weigering meldt intrekking',async()=>{
 const f=fixture(),first=f.api.check();await grant(f);await first;
 const work=f.api.work('cv',v=>v&&typeof v.text==='string');work.lees();assert.equal(work.bewaar({text:'eigen werk'}),true);
 const offline=f.api.check();f.requests[1].resolve({ok:false,status:503,json:async()=>({})});await offline;
 assert.equal(work.geldig(),false);assert.equal(work.eigenaarActueel(),true);assert.equal(f.events.some(e=>e.type==='rtf-toegang-vervallen'),false);
 assert.equal(f.store.get('rtf_cv_family_child'),'{"text":"eigen werk"}');
 const resume=f.api.check();await grant(f,2);await resume;assert.equal(work.geldig(),true);
 const denied=f.api.check();f.requests[3].resolve({ok:false,status:403,json:async()=>({toegestaan:false})});await denied;
 assert.equal(work.geldig(),false);assert.equal(f.events.filter(e=>e.type==='rtf-toegang-vervallen').length,1);
 assert.equal(work.bewaar({text:'geen toegang'}),false);
});

test('onbekende lokale opslag wordt eerst gelezen en nooit blind herhaald',async()=>{
 const f=fixture(),p=f.api.check();await grant(f);await p;
 const work=f.api.work('cv',v=>v&&typeof v.text==='string');work.lees();
 const read=f.localStorage.getItem;let writes=0,broken=false;
 f.localStorage.setItem=(k,v)=>{writes++;f.store.set(k,v);broken=true;};
 f.localStorage.getItem=k=>{if(broken)throw new Error('teruglezen onderbroken');return read(k);};
 assert.equal(work.bewaar({text:'één keer opgeslagen'}),false);assert.equal(writes,1);
 assert.equal(work.bewaar({text:'één keer opgeslagen'}),false);assert.equal(writes,1);
 broken=false;assert.equal(work.bewaar({text:'één keer opgeslagen'}),true);assert.equal(writes,1);
 assert.equal(work.bewaar({text:'volgende wijziging'}),false);assert.equal(writes,2);
 broken=false;assert.equal(work.bewaar({text:'volgende wijziging'}),true);assert.equal(writes,2);
});
test('herstel van een onbekende opslag overschrijft geen werk van een ander venster',async()=>{
 const f=fixture(),p=f.api.check();await grant(f);await p;
 const work=f.api.work('cv',v=>v&&typeof v.text==='string');work.lees();
 let writes=0;f.localStorage.setItem=(k,v)=>{writes++;f.store.set(k,v);throw new Error('antwoord kwijt');};
 assert.equal(work.bewaar({text:'eigen poging'}),false);
 f.store.set('rtf_cv_family_child','{"text":"ander venster"}');
 assert.equal(work.bewaar({text:'eigen poging'}),false);assert.equal(writes,1);
 assert.equal(f.store.get('rtf_cv_family_child'),'{"text":"ander venster"}');
});
test('een onbekende lokale schrijf krijgt na intrekking of profielwisseling geen bevestiging',async()=>{
 const f=fixture(),p=f.api.check();await grant(f);await p;
 const work=f.api.work('cv',v=>v&&typeof v.text==='string');work.lees();let writes=0;
 f.localStorage.setItem=(k,v)=>{writes++;f.store.set(k,v);throw new Error('bevestiging kwijt');};
 assert.equal(work.bewaar({text:'eigen werk'}),false);
 const denied=f.api.check();f.requests[1].resolve({ok:false,status:403,json:async()=>({toegestaan:false})});await denied;
 assert.equal(work.bewaar({text:'eigen werk'}),false);assert.equal(writes,1);
 f.session({code:'family',token:'second',profiel:{id:'parent'}});
 assert.equal(work.bewaar({text:'eigen werk'}),false);assert.equal(writes,1);
 assert.equal(f.store.get('rtf_cv_family_child'),'{"text":"eigen werk"}');
});
