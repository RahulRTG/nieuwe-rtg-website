'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const J=require('../public/site/travel-journey-model');
test('one projection calculates baseline, delay and consequences without mutating preferences',()=>{
 const input={departure:'late',stay:'coast',evening:'dinner',work:'yes'},original={...input};
 const normal=J.project(input,0),delayed=J.project(input,90);
 assert.deepEqual(normal.milestones.slice(0,3).map(m=>m.after),['19:00','21:30','22:15']);
 assert.deepEqual(delayed.milestones.slice(0,3).map(m=>m.after),['20:30','23:00','23:45']);
 assert.equal(delayed.milestones[2].before,'22:15');assert.equal(delayed.dinnerIssue,true);
 assert.deepEqual(input,original);
 assert.equal(J.project({...input,stay:'town'},90).milestones[2].after,'23:25');
 assert.equal(J.project({...input,evening:'rest'},90).dinnerIssue,false);
 assert.equal(J.project({...input,departure:'early'},90).conflict,true,'delay does not imply a new check-in time');
 assert.match(J.project({...input,work:'no'},90).milestones[0].detail,/niet gedeeld/);
 assert.equal(J.project(input,Infinity).delay,0);assert.equal(J.clock(1500),'01:00 · volgende dag');
});
