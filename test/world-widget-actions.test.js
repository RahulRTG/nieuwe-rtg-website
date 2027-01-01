'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), vm = require('node:vm'), fs = require('node:fs');
function fixture() {
  const requests = [], events = {}; let current = true, profile = 'first';
  const w = { Sessie: { huidig: () => ({code:'family',token:'family-token',profiel:{id:profile}}) }, addEventListener: (key,fn) => {events[key]=fn;}, removeEventListener: key => {delete events[key];}, RTGModuleSDK: { define: (_, make) => make } };
  vm.runInNewContext(fs.readFileSync('public/shared/interface/world-widget-data.js', 'utf8'), { window: w, AbortController });
  const module = w.RTGWidgetData.definition()({ session: { unchanged: () => current },
    request: (url, body, options) => new Promise((resolve, reject) => requests.push({ url, body, signal: options.signal, resolve, reject })) });
  const run = (af = true) => module.actions['desktop.task.check'].run({ id: 'list-1', index: 0, af });
  return { run, requests, module, events, family: () => {profile='second';events['rtf-session-changed']();}, change: () => { current = false; } };
}
const tick = () => new Promise(resolve => setImmediate(resolve));
test('meerdere widgets delen dezelfde lopende taakmutatie; tegengesteld commando wacht', async () => {
  const f = fixture(), a = f.run(), b = f.run(); assert.equal(a, b);
  await assert.rejects(f.run(false), e => e.outcome === 'blocked');
  await tick(); assert.equal(f.requests.length, 1);
  f.requests[0].resolve({ ok: true }); assert.equal((await a).ok, true); await b;
  const next = f.run(false); await tick(); assert.equal(f.requests.length, 2);
  f.requests[1].resolve({ ok: true }); await next; f.module.destroy();
});
for (const failure of ['network', 'malformed', 'server']) test('onzekere taakuitkomst blokkeert herhaling: ' + failure, async () => {
  const f = fixture(), a = f.run(); await tick();
  if (failure === 'malformed') f.requests[0].resolve({});
  else f.requests[0].reject(Object.assign(new Error('uitval'), failure === 'server' ? { status: 503 } : {}));
  await assert.rejects(a, e => e.outcome === 'unknown');
  await assert.rejects(f.run(), e => e.outcome === 'unknown');
  await assert.rejects(f.run(false), e => e.outcome === 'unknown');
  assert.equal(f.requests.length, 1); f.module.destroy();
});
test('bevestigde afwijzing is geen onbekende uitkomst', async () => {
  const f = fixture(), a = f.run(); await tick();
  f.requests[0].reject(Object.assign(new Error('geen toegang'), { status: 403 }));
  await assert.rejects(a, e => e.outcome === 'blocked'); f.module.destroy();
});
test('oude sessie begint geen mutatie en levert geen late succesbevestiging', async () => {
  const f = fixture(); f.change(); await assert.rejects(f.run(), e => e.status === 401); assert.equal(f.requests.length, 0);
  const g = fixture(), a = g.run(); await tick(); g.change(); g.requests[0].resolve({ ok: true });
  await assert.rejects(a, e => e.status === 401); f.module.destroy(); g.module.destroy();
});
test('Edge noemt alleen expliciete bevestiging succesvol en bundelt dubbele bediening', async () => {
  const w = { RTGDs: { hulp: {} }, localStorage: { getItem() {} } };
  vm.runInNewContext(fs.readFileSync('public/ds/edge-activiteit.js', 'utf8'), { window: w, document: {} });
  const activity = w.RTGDs.edgeActiviteit;
  let done, calls = 0;
  const run = () => { calls++; return new Promise(r => { done = r; }); };
  const a = activity.run(run, 'desktop.task.check', { id: 'x', index: 0, af: true });
  const b = activity.run(run, 'desktop.task.check', { id: 'x', index: 0, af: true }); assert.equal(a, b);
  await tick(); done({ ok: true }); await a; assert.equal(calls, 1);
  await assert.rejects(activity.run(async () => ({}), 'desktop.task.check', { id: 'x', index: 0, af: false }), /unknown/);
});

test('herstel leest de actuele eigenaarstand zonder een onbekende mutatie opnieuw te versturen', async()=>{
 const f=fixture(),a=f.run();await tick();f.requests[0].reject(new Error('offline'));await assert.rejects(a,e=>e.outcome==='unknown');
 const action=f.module.actions['desktop.task.inspect'];
 const inspect=action.run({id:'list-1',index:0,text:'Mijn taak'});await tick();
 assert.equal(f.requests.length,2);assert.equal(f.requests[1].url,'/api/notities/mijn');
 f.requests[1].resolve({eigen:[{id:'list-1',items:[{t:'Mijn taak',af:true}]}],gedeeld:[]});
 const result=await inspect;assert.equal(result.observed,true);assert.equal(result.executed,false);
 const next=f.run(false);await tick();assert.equal(f.requests.length,3);f.requests[2].resolve({ok:true});await next;f.module.destroy();
});
test('herstel weigert een vervangen taak en laat de onzekere uitkomst geblokkeerd',async()=>{
 const f=fixture(),a=f.run();await tick();f.requests[0].reject(new Error('offline'));await assert.rejects(a);
 const p=f.module.actions['desktop.task.inspect'].run({id:'list-1',index:0,text:'Mijn taak'});await tick();
 f.requests[1].resolve({eigen:[{id:'list-1',items:[{t:'Een andere taak',af:true}]}],gedeeld:[]});
 await assert.rejects(p,/task-changed/);await assert.rejects(f.run(),e=>e.outcome==='unknown');
 assert.equal(f.requests.length,2);f.module.destroy();
});
test('herstel onder een gewijzigde identiteit mag geen taakstand bevestigen',async()=>{
 const f=fixture(),a=f.run();await tick();f.requests[0].reject(new Error('offline'));await assert.rejects(a);
 const p=f.module.actions['desktop.task.inspect'].run({id:'list-1',index:0,text:'Mijn taak'});await tick();f.change();
 f.requests[1].resolve({eigen:[{id:'list-1',items:[{t:'Mijn taak',af:true}]}],gedeeld:[]});
 await assert.rejects(p,e=>e.status===401);f.module.destroy();
});

for(const transition of ['storage','pageshow','family']) test('onzekere ledenhandeling blijft geblokkeerd na '+transition,async()=>{
 const f=fixture(),pending=f.run();await tick();f.requests[0].reject(new Error('offline'));await assert.rejects(pending,e=>e.outcome==='unknown');
 if(transition==='family')f.family();else f.events[transition]({key:'app_session_settings'});
 await assert.rejects(f.run(),e=>e.outcome==='unknown');assert.equal(f.requests.length,1);
 f.module.destroy();assert.equal(f.events.pageshow,undefined);
});
test('gezinswissel behoudt lopende ledenmutatie en bundeling',async()=>{
 const f=fixture(),a=f.run();await tick();const signal=f.requests[0].signal;
 f.family();assert.equal(signal.aborted,false);assert.equal(f.run(),a);
 await assert.rejects(f.run(false),e=>e.outcome==='blocked');
 f.requests[0].resolve({ok:true});assert.equal((await a).ok,true);assert.equal(f.requests.length,1);f.module.destroy();
});
test('werkelijke ledenwissel breekt lopende mutatie af en weigert late bevestiging',async()=>{
 const f=fixture(),a=f.run();await tick();f.change();f.events.pageshow();
 assert.equal(f.requests[0].signal.aborted,true);f.requests[0].resolve({ok:true});await assert.rejects(a,e=>e.status===401);
 await assert.rejects(f.run(),e=>e.status===401);assert.equal(f.requests.length,1);f.module.destroy();
});
