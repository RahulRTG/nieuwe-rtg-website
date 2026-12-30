'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
function setup(){const window={};vm.runInNewContext(fs.readFileSync('public/shared/interface/workspace-orchestrator.js','utf8'),{window});return window.RTGWorkspaceOrchestrator();}
function add(o,module,id){o.register({id:module,priority:10},id);}
test('reissignaal raakt zijn eigen exemplaar, niet de reis die toevallig de appnaam draagt',()=>{
 const o=setup();add(o,'travel','travel');add(o,'travel','reis-japan');add(o,'safety','veilig');
 o.handle({event:'travel.driver.attached',source:'travel',instanceId:'reis-japan',payload:{instanceId:'travel'}});
 assert.equal(o.layout()['reis-japan'].surface,'panel');assert.equal(o.layout().travel.surface,'inherit');assert.equal(o.layout().veilig.surface,'peek');
 o.unregister('reis-japan');o.apply({travel:'focus'});
 o.handle({event:'travel.driver.attached',source:'travel',instanceId:'reis-japan'});
 assert.equal(o.layout().travel.surface,'focus');
});
test('een gesprek kiest geen willekeurige reis bij meerdere werkstukken',()=>{
 const o=setup();add(o,'messages','gesprek');add(o,'travel','travel');add(o,'travel','reis-twee');
 o.handle({event:'messages.driver-details.detected',source:'messages',instanceId:'gesprek'});
 assert.equal(o.layout().travel.surface,'inherit');assert.equal(o.layout()['reis-twee'].surface,'inherit');
 o.unregister('travel');o.handle({event:'messages.driver-details.detected',source:'messages',instanceId:'gesprek'});
 assert.equal(o.layout()['reis-twee'].surface,'peek');
});
test('kritieke veiligheidsregeling bereikt alle relevante exemplaren en behoudt andere modules',()=>{
 const o=setup();for(const [m,id] of [['safety','veilig-a'],['safety','veilig-b'],['messages','gesprek-a'],['messages','gesprek-b'],['travel','reis-a'],['travel','reis-b'],['notes','werk']])add(o,m,id);
 o.handle({event:'safety.incident.started',source:'safety',instanceId:'veilig-a',payload:{severity:'critical'}});
 for(const [id,x] of Object.entries(o.layout()))assert.equal(x.surface,x.module==='safety'?'focus':x.module==='messages'?'suspended':x.module==='travel'?'panel':'inherit',id);
});
test('een verkeerde of verdwenen eventbron krijgt geen besturing over zusterexemplaren',()=>{
 const o=setup();add(o,'messages','gesprek');add(o,'travel','reis');add(o,'safety','veilig');
 for(const e of [{source:'messages',instanceId:'gesprek'},{source:'travel',instanceId:'weg'},{source:'travel',instanceId:'gesprek'}])o.handle({...e,event:'travel.driver.attached'});
 assert.equal(o.layout().reis.surface,'inherit');assert.equal(o.layout().veilig.surface,'inherit');
});
