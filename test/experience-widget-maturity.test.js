'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {build}=require('../scripts/lib/experience/widget-maturity');
const contract=require('../experience-architecture/coverage-contract.json');
const root=require('node:path').join(__dirname,'..');
const options={contract,evidence:{records:[]},source:'source',candidate:'candidate'};
test('alle catalogusingangen krijgen zeven afzonderlijke bewijseisen; preview is geen voltooiing',()=>{
  const report=build(root,options);
  assert.equal(report.summary.entries,313); assert.equal(report.summary.sourcePreviews,188);
  assert.equal(report.summary.ownerSurfaces,125); assert.equal(report.summary.unconnected,0);
  assert.equal(report.summary.qualified,0); assert.equal(report.summary.requiredProperties,313*7);
  assert.equal(report.status,'NOT_TESTED');
  for(const row of report.entries){assert.equal(row.properties.length,7);assert.equal(row.qualified,false);}
  assert.equal(report.entries.find(e=>e.id==='rtmail').maturity,'SOURCE_PREVIEW');
});
test('zelf ingevulde groene velden kwalificeren geen widget en bewijs wordt niet van een eigenaar geleend',()=>{
  const records=contract.livingWidgetChecks.map(c=>({subjectType:'widget',subjectId:'notities',dimension:c.dimension,
    requirement:'living-widget:'+c.id,status:'PROVEN',worktreeDirty:false,sourceHash:'source',commit:'candidate'}));
  const report=build(root,{...options,evidence:{records}});
  assert.equal(report.summary.qualified,0);
  assert.ok(report.entries.find(e=>e.id==='notities').properties.every(p=>p.status==='BLOCKED'));
  assert.ok(report.entries.find(e=>e.id==='geld-wallet').properties.every(p=>p.status==='NOT_TESTED'));
  const stale=build(root,{...options,candidate:'different',evidence:{records}});
  assert.ok(stale.entries.find(e=>e.id==='notities').properties.every(p=>p.status==='STALE'));
});
test('een ontbrekende bewijseis verkleint de noemer niet',()=>{
  assert.throws(()=>build(root,{...options,contract:{...contract,livingWidgetChecks:contract.livingWidgetChecks.slice(0,6)}}),/CONTRACT_INCOMPLETE/);
});

test('ontbrekende widgetinventaris is geblokkeerd en geen lege groene inventaris',()=>{
  const report=build(require('node:os').tmpdir(),options);
  assert.equal(report.status,'BLOCKED');
  assert.equal(report.reason,'WIDGET_INVENTORY_MISSING');
  assert.equal(report.summary.entries,null);
  assert.equal(report.summary.qualified,0);
});

test('zeven eisen vereisen alle 27 concrete scenario’s voor iedere ingang',()=>{
 const report=build(root,options);
 for(const row of report.entries){
  assert.equal(row.properties.reduce((n,p)=>n+p.requiredScenarios,0),27);
  for(const p of row.properties){assert.equal(p.provenScenarios,0);assert.ok(p.scenarios.every(s=>s.acceptance&&s.status==='NOT_TESTED'));}
 }
 for(const original of contract.livingWidgetChecks){
  const checks=structuredClone(contract.livingWidgetChecks),check=checks.find(c=>c.id===original.id);
  check.scenarios.pop();
  assert.throws(()=>build(root,{...options,contract:{...contract,livingWidgetChecks:checks}}),/SCENARIOS_INCOMPLETE/);
 }
});
test('een bronproef of scenario van een andere eigenaar sluit bewaren en herstel niet af',()=>{
 const records=[{subjectType:'widget',subjectId:'notities',dimension:'continuity',
  requirement:'living-widget:source-data:owner-read',status:'PROVEN',worktreeDirty:false,sourceHash:'source',commit:'candidate'}];
 const r=build(root,{...options,evidence:{records}});
 const notes=r.entries.find(e=>e.id==='notities');
 assert.equal(notes.properties[0].scenarios[0].status,'BLOCKED');
 assert.equal(notes.properties[3].status,'NOT_TESTED');assert.equal(notes.qualified,false);
 assert.equal(r.entries.find(e=>e.id==='agenda').properties[0].status,'NOT_TESTED');
});

test('getypeerde widgetproducer bindt alleen de acht werkelijk gemeten Vertaler-scenario’s',()=>{
 const producer=require('../scripts/lib/experience/widget-proofs');
 const cells=producer.bindings(producer.declaration);
 assert.throws(()=>producer.bindings({...producer.declaration,type:'widget-vertaler-recovery-v1'}),/producercontract/);
 assert.equal(cells.length,8);assert.ok(cells.every(c=>c.subjectId==='vertaler'&&c.subjectType==='widget'));
 assert.ok(cells.every(c=>!c.requirement.includes('access-rights')&&!c.requirement.includes('rahul-context')));
 assert.throws(()=>producer.bindings({...producer.declaration,subjectId:'notities'}),/producercontract/);
 assert.throws(()=>producer.bindings({...producer.declaration,instrument:'test/ander.js'}),/producercontract/);
 assert.throws(()=>producer.observe({diagnostic(){}},{},'1.0','chromium'),/waarneming ontbreekt/);
});

test('de uitvoeringsprojectie behoudt widgetreceipts zonder die tot schermbewijs te promoveren',()=>{
 const {executionProjection}=require('../scripts/lib/experience/coverage-output');
 const cell={requirement:'living-widget:unfinished-work:surface-switch',scope:{subjectType:'widget',subjectId:'vertaler'}};
 const result=executionProjection({logicalApps:[],screens:[],widgetMaturity:{entries:[{properties:[{scenarios:[{scopedProofs:[cell]}]}]}]}});
 assert.deepEqual(result.scopedProofs,[cell]);assert.deepEqual(result.configurationCoverage,[]);
});

test('Foundation-producer bindt uitsluitend drie echte owners en 24 herstelwaarnemingen',()=>{
 const p=require('../scripts/lib/experience/widget-proofs'),cells=p.bindings(p.foundationDeclaration);
 assert.throws(()=>p.bindings({...p.foundationDeclaration,type:'widget-foundation-recovery-v1'}),/producercontract/);
 assert.equal(cells.length,24);assert.deepEqual([...new Set(cells.map(c=>c.subjectId))],['foundation-cv','foundation-budget','foundation-presenteren']);
 assert.ok(cells.every(c=>c.configuration.persona==='rtf-profile'&&c.dimension==='continuity'));
 assert.throws(()=>p.bindings({...p.foundationDeclaration,scope:'alle-foundation-apps'}),/producercontract/);
 assert.throws(()=>p.observeFoundation({diagnostic(){}},'foundation-cv',{},'0','chromium'),/ontbreekt/);
});
