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
