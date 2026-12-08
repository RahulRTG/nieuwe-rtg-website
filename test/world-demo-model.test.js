'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const M=require('../public/site/world-demo-model');
const T=require('../public/shared/edge/taakbeeld');
for(const id of Object.keys(M.definitions)){
 test(id+': explicit review, invalidation, undo, reset and genuine task projection',()=>{
  const s=M.create(id);assert.ok(M.evaluate(s).issues.length);assert.equal(M.confirm(s),false);
  M.review(s);assert.equal(M.confirm(s),false);
  for(const step of M.definitions[id].tour)for(const [k,v]of Object.entries(step.patch))M.change(s,k,v);
  assert.equal(M.evaluate(s).issues.length,0);assert.equal(M.confirm(s),false);
  M.review(s);assert.equal(M.confirm(s),true);assert.equal(s.phase,'ready');
  const rows=T.regels(M.evaluate(s).task);assert.ok(rows.some(r=>r.tekst.includes('niets verzonden')));
  assert.deepEqual(M.evaluate(s).task.uitgevoerd,[]);
  const f=M.definitions[id].fields[0];M.change(s,f[0],f[2][0][0]);assert.equal(s.phase,'editing');assert.equal(M.confirm(s),false);
  assert.equal(M.undo(s),true);assert.equal(s.phase,'editing');assert.equal(M.change(s,'role','admin'),false);
  assert.equal(M.create(id).journal.length,0);
 });
}
test('privacy withdrawal leaves unknowns and blocks shared preparation',()=>{
 const living=M.create('dinner');M.change(living,'calendar','no');assert.match(M.evaluate(living).issues.join(' '),/onbekend/);
 const work=M.create('work');M.change(work,'roster','no');assert.match(M.evaluate(work).issues.join(' '),/onbekend/);
 const family=M.create('family');M.change(family,'recipient','helper');
 assert.equal(M.evaluate(family).sharing[0],'De helper krijgt geen informatie.');
 M.change(family,'permission','yes');M.change(family,'time','late');M.review(family);assert.equal(M.confirm(family),true);
 M.change(family,'permission','no');assert.equal(M.confirm(family),false);
 assert.equal(M.evaluate(family).sharing[0],'De helper krijgt geen informatie.');
});
test('work never hides an uncovered period by shortening the shift',()=>{
 const s=M.create('work');M.change(s,'replacement','A');M.change(s,'shift','late');
 assert.match(M.evaluate(s).issues.join(' '),/eerste deel/);
});
test('a cinematic choice is atomic, undoable and invalidates review',()=>{
 const s=M.create('dinner'),original={...s.values};M.review(s);
 assert.equal(M.patch(s,{people:'4',time:'late'}),true);assert.equal(s.phase,'editing');
 assert.equal(M.undo(s),true);assert.deepEqual(s.values,original);
 assert.equal(M.patch(s,{people:'4',role:'admin'}),false);assert.deepEqual(s.values,original);
});
