'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const create = require('../public/ds/edge-levensloop');
function owner(log, state = { draft: 'Nog niet verzonden', route: '/notities/1' }) {
  return { version: 1, create: async receipt => {
    log.push(['create', receipt]);
    return {
      suspend: async () => { log.push(['suspend']); return { ok: true }; },
      resume: async mode => { log.push(['resume', mode]); return { ok: true }; },
      checkpoint: async () => { log.push(['checkpoint']); return { saved: true, id: 'owner-checkpoint', state }; },
      dispose: async () => { log.push(['dispose']); return { ok: true }; }
    };
  } };
}
test('vier zichtbare werelden starten nul zware apps; apparaatbudget begrenst geladen owners', async () => {
  const b = create({ memory: 2, cores: 2 }), log = [];
  for (const id of ['living','travel','work','foundation']) { b.register(id, owner(log)); await b.set(id, 'zichtbaar'); }
  assert.equal(log.length, 0); assert.equal(b.budget, 1);
  await b.set('living', 'actief'); await b.set('travel', 'actief');
  assert.equal(b.inspect().filter(x => x.mounted).length, 1);
  assert.deepEqual(log.map(x => x[0]), ['create','resume','suspend','checkpoint','dispose','create','resume']);
  await b.set('living', 'actief');
  assert.deepEqual(log.filter(x => x[0] === 'create').at(-1)[1], { saved: true, id: 'owner-checkpoint' });
  assert.equal(create({ memory: 8, cores: 4 }).budget, 2);
  assert.equal(create({ memory: 16, cores: 8 }).budget, 4);
});
test('inklap en hervat behouden owner; langdurige inactiviteit ruimt pas op na checkpoint', async () => {
  let time = 0; const b = create({ now: () => time, idleMs: 100 }), log = [];
  b.register('a', owner(log)); await b.set('a', 'actief'); await b.set('a', 'ingeklapt');
  await b.set('a', 'ingeklapt'); await b.set('a', 'actief');
  assert.equal(log.filter(x => x[0] === 'create').length, 1);
  await b.set('a', 'ingeklapt'); time = 101; await b.collect();
  assert.equal(b.inspect()[0].state, 'inactief'); assert.equal(b.inspect()[0].mounted, false);
});
test('onbevestigde opslag mag nooit invoer verliezen of volgende app starten', async () => {
  const b = create({ memory: 2 }), log = [];
  b.register('a', { version: 1, create: async () => ({ suspend: async () => ({ ok: true }), resume: async () => ({ ok: true }), checkpoint: async () => ({ saved: false }), dispose: async () => log.push('destroy') }) });
  b.register('b', owner(log)); await b.set('a', 'actief');
  await assert.rejects(b.set('b', 'actief'), /niet veilig/);
  assert.equal(b.inspect()[0].mounted, true); assert.equal(b.inspect()[1].mounted, false); assert.deepEqual(log, []);
});
test('leesverzoeken worden alleen binnen dezelfde app en sessie samengevoegd', async () => {
  const b = create(); b.register('a', owner([])); b.register('b', owner([]));
  let count = 0, resolve; const read = () => { count++; return new Promise(r => resolve = r); };
  const a = b.read('a', 'agenda', read), same = b.read('a', 'agenda', read);
  assert.equal(a, same); await Promise.resolve(); resolve('eigen data'); assert.equal(await same, 'eigen data'); assert.equal(count, 1);
  assert.equal(await b.read('b', 'agenda', async () => 'andere app'), 'andere app');
  let done; const stale = b.read('a', 'later', () => new Promise(r => done = r));
  await Promise.resolve(); await b.reset(); done('oude sessie'); await assert.rejects(stale, /Sessie gewijzigd/);
  assert.deepEqual(b.inspect(), []);
});
test('trage mount na sessiewissel wordt opgeruimd zonder hervatten', async () => {
  const b = create(); let finish, disposed = 0, resumed = 0;
  b.register('a', { version: 1, create: () => new Promise(r => finish = r) });
  const opening = b.set('a', 'actief'); await new Promise(r => setImmediate(r)); const reset = b.reset();
  finish({ dispose: async () => { disposed++; return { ok: true }; }, resume: async () => { resumed++; } });
  await Promise.all([opening, reset]); assert.equal(disposed, 1); assert.equal(resumed, 0);
});
test('falende cleanup verhindert het opruimen van andere owners niet', async () => {
  const b = create({ memory: 16, cores: 8 }), log = [];
  b.register('a', { version: 1, create: async () => ({ suspend: async () => ({ ok: true }), resume: async () => ({ ok: true }), checkpoint: async () => ({ saved: false }), dispose: async () => { throw new Error('cleanup'); } }) });
  b.register('b', owner(log)); await b.set('a', 'actief'); await b.set('b', 'actief');
  await assert.rejects(b.reset(), /Niet alle owners/); assert.equal(log.at(-1)[0], 'dispose');
});

test('sessiewissel tijdens pauzeren start geen owner uit de oude sessie', async () => {
  const b = create({ memory: 2 }), log = []; let finish;
  const a = owner(log), make = a.create;
  a.create = async receipt => { const instance = await make(receipt); instance.suspend = () => new Promise(resolve => { finish = resolve; }); return instance; };
  b.register('a', a); b.register('b', owner(log)); await b.set('a', 'actief');
  const opening = b.set('b', 'actief'); await new Promise(resolve => setImmediate(resolve));
  const reset = b.reset(); finish({ ok: true }); await Promise.all([opening, reset]);
  assert.equal(log.filter(x => x[0] === 'create').length, 1);
  assert.equal(log.filter(x => x[0] === 'resume').length, 1);
  assert.deepEqual(b.inspect(), []);
});

test('sessiewissel tijdens checkpoint voert geen oude overgang verder uit', async () => {
  const b = create({ memory: 2 }), log = []; let finish;
  const a = owner(log), make = a.create;
  a.create = async receipt => { const instance = await make(receipt); instance.checkpoint = () => new Promise(resolve => { finish = resolve; }); return instance; };
  b.register('a', a); b.register('b', owner(log)); await b.set('a', 'actief');
  const opening = b.set('b', 'actief'); await new Promise(resolve => setImmediate(resolve));
  const reset = b.reset(); finish({ saved: true, id: 'oude-sessie' }); await Promise.all([opening, reset]);
  assert.equal(log.filter(x => x[0] === 'create').length, 1);
  assert.equal(log.filter(x => x[0] === 'dispose').length, 1);
  assert.deepEqual(b.inspect(), []);
});

test('mislukte eerste resume kan alsnog sluiten en de aangemaakte owner opruimen', async () => {
  const b = create(); let disposed = 0;
  b.register('a', { version: 1, create: async () => ({
    resume: async () => { throw new Error('mount-failed'); }, suspend: async () => ({ ok: true }),
    checkpoint: async () => ({ saved: true, id: 'lege-start' }), dispose: async () => { disposed++; return { ok: true }; }
  }) });
  await assert.rejects(b.set('a', 'actief'), /mount-failed/);
  await b.set('a', 'gesloten'); assert.equal(disposed, 1); assert.equal(b.inspect()[0].mounted, false);
});


function appSurface(manager,adapter){
 const fs=require('node:fs'),vm=require('node:vm');
 const el=()=>({children:[],dataset:{},hidden:false,classList:{add(){}},append(...nodes){this.children.push(...nodes);},appendChild(node){this.children.push(node);}});
 const R={hulp:{el},edgeAansluitingen:{demo:adapter}};
 vm.runInNewContext(fs.readFileSync('public/ds/edge-appvlak.js','utf8'),{window:{RTGDs:R,location:{origin:'https://rtg.test'}},document:{},URL});
 return R.edgeAppvlak({id:'demo',name:'Demo',url:'/apps/demo.html'},'LivingOS',manager,'living:demo',el);
}
test('wereldwerkvlak start geen late vervolgactie na reset of vernietiging',async()=>{
 for(const phase of ['queued','creating','resuming'])for(const mode of ['reset','destroy','both']){
  const reset=mode!=='destroy';
  const b=create();let finish,actions=0,resumes=0,creates=0;
  const instance={suspend:async()=>({ok:true}),checkpoint:async()=>({saved:true,id:'draft'}),dispose:async()=>({ok:true}),
   resume:async()=>{resumes++;if(phase==='resuming')await new Promise(r=>{finish=r;});return {ok:true};}};
  const surface=appSurface(b,{version:1,create:async()=>{creates++;if(phase==='creating')await new Promise(r=>{finish=r;});return instance;},open(){actions++;}});
  surface.edgeOpen('newList');
  if(phase!=='queued')await new Promise(r=>setImmediate(r));
  if(mode!=='reset')surface.edgeDestroy();const cleanup=reset?b.reset():Promise.resolve();
  if(finish)finish();await cleanup;await new Promise(r=>setImmediate(r));
  assert.equal(actions,0,'gesloten werkvlak mag geen vervolgactie starten');
  assert.equal(surface.children[0].hidden,false,'laat antwoord wijzigt oude presentatie niet');
  const before=creates;surface.edgeOpen('newList');await new Promise(r=>setImmediate(r));assert.equal(creates,before);
  if(reset&&phase!=='resuming')assert.equal(resumes,0);
  await b.reset();
 }
});
test('dubbele activering tijdens openen voert de owneractie maar eenmaal uit',async()=>{
 const b=create();let finish,actions=0,creates=0;
 const surface=appSurface(b,{version:1,create:async()=>{creates++;return {suspend:async()=>({ok:true}),checkpoint:async()=>({saved:true,id:'draft'}),dispose:async()=>({ok:true}),resume:async()=>{await new Promise(r=>{finish=r;});return {ok:true};}};},open(){actions++;}});
 surface.edgeOpen('newList');surface.edgeOpen('newList');await new Promise(r=>setImmediate(r));
 finish();await new Promise(r=>setImmediate(r));assert.equal(actions,1);assert.equal(creates,1);assert.equal(surface.children[0].hidden,true);
 surface.edgeOpen('newList');await new Promise(r=>setImmediate(r));assert.equal(actions,2,'nieuwe bewuste bediening na openen blijft mogelijk');
 await b.reset();
});


test('alle native adapters weigeren checkpoint en vervolgactie na navigatie naar een andere eigenaar',async()=>{
 const fs=require('node:fs'),vm=require('node:vm');
 const specs=[['notities','notities','RTGNotities','notities:bord:v1'],['vertaler','vertaler','RTGVertaler','vertaler:werk:v1'],
  ['foundation-cv','foundation/cv','RTGFoundationCV','foundation-cv:werk:v1'],['foundation-budget','foundation/budget','RTGFoundationBudget','foundation-budget:werk:v1'],
  ['foundation-presenteren','foundation/presenteren','RTGFoundationPresenteren','foundation-presenteren:werk:v1']];
 for(const [id,path,api,receipt] of specs){
  let frame,clicks=0,reads=0,removed=0;
  const R={sessie:()=> 'eigen-account'},document={createElement(){
   frame={contentWindow:{location:{pathname:'/apps/'+path+'.html'},[api]:{edgeCheckpoint(){reads++;return {saved:true,id:receipt};}}},
    contentDocument:{getElementById:()=>({disabled:false,click(){clicks++;}})},remove(){removed++;}};return frame;
  }};
  vm.runInNewContext(fs.readFileSync('public/ds/edge-notities.js','utf8'),{window:{RTGDs:R,addEventListener(){},removeEventListener(){}},document,setTimeout,clearTimeout});
  const surface={appendChild(){},querySelector:()=>frame},adapter=R.edgeAansluitingen[id],instance=adapter.create(surface);
  const opening=instance.resume();frame.onload();await opening;
  assert.equal(instance.checkpoint().saved,true,id);reads=0;
  frame.contentWindow.location.pathname='/apps/andere-eigenaar.html';
  assert.equal(adapter.checkpoint(frame).saved,false,'andere eigenaar mag geen checkpoint bevestigen: '+id);
  assert.throws(()=>instance.checkpoint(),/open werk/,id);
  assert.throws(()=>instance.suspend(),/open werk/,id);
  adapter.open(surface,'newList');
  assert.equal(reads,0,'vreemde eigenaar mag geen checkpoint bevestigen');assert.equal(clicks,0);assert.equal(removed,0,'onbekend werk blijft behouden');
  frame.contentWindow.location.pathname='/apps/'+path+'.html';
  assert.equal(instance.checkpoint().saved,true);adapter.open(surface,'newList');assert.equal(clicks,id==='notities'?1:0);
  assert.equal(instance.suspend().ok,true);assert.equal(removed,1);instance.dispose();
 }
});
