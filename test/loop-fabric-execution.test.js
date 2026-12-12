'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('fs');
const {build,OUT}=require('../scripts/loop-fabric-execution');

test('Execution Matrix dekt iedere capability exact eenmaal en is reproduceerbaar',()=>{
  const matrix=build(),disk=JSON.parse(fs.readFileSync(OUT,'utf8'));
  assert.deepEqual(disk,matrix,'LOOP-FABRIC-EXECUTION-MATRIX.json loopt achter op de code -- draai: npm run loopfabric:execution');
  const ids=matrix.batches.flatMap(batch=>batch.capabilities);
  const registered=require('../server/functies/register').FUNCTIES.map(row=>row.id).sort();
  assert.deepEqual([...ids].sort(),registered);assert.equal(new Set(ids).size,registered.length);
  for(const batch of matrix.batches){assert.ok(['GO','PHASE','STOP'].includes(batch.status));
    assert.ok(Number.isInteger(batch.blastRadius.kernelModules));assert.ok(batch.blastRadius.dataSchema);
    assert.ok(batch.blastRadius.privacyImpact);assert.ok(batch.blastRadius.authorityImpact);}
});

test('alleen de bewezen eindpoort is GO; technische batches faseren en high-volume stopt',()=>{
  const byId=Object.fromEntries(build().batches.map(row=>[row.id,row]));
  assert.equal(byId.B00_FINAL_GUARDS.status,'GO');
  assert.equal(byId.B00_FINAL_GUARDS.blastRadius.newSharedPrimitive,'geen');
  assert.equal(byId.B06_HIGH_VOLUME.status,'STOP');
  assert.equal(byId.B08_HUMAN_PROGRAMS.status,'PHASE');
  assert.equal(byId.B09_REGULATED_PRIVATE.status,'PHASE');
  assert.ok(byId.B01_PROVEN_CLOSURE.readiness.NEEDS_TECHNICAL_PREREQUISITE>0);
});
