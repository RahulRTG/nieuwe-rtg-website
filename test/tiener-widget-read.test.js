'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const crypto=require('node:crypto');
const make=require('../server/kern/tiener');
test('Zakgeld-preview boekt achterstallig weekgeld niet en maakt geen profielopslag',()=>{
 let saves=0;const api=make({save:()=>saves++,crypto}).tiener;
 const empty={p:Object.freeze({})};
 assert.equal(api.potjeOverzicht(empty).saldoCenten,0);assert.equal(saves,0);
 const p={tiener:{transacties:[],doelen:[]},zakgeld:{perWeek:100,laatst:Date.now()-8*86400000}};
 const before=JSON.stringify(p),s={p};
 assert.equal(api.potjeOverzicht(s).bijwerkenNodig,true);
 assert.equal(JSON.stringify(p),before);assert.equal(saves,0);
 assert.equal(api.potje(s).saldoCenten,100);assert.equal(saves,1);
 assert.equal(api.potjeOverzicht(s).bijwerkenNodig,false);assert.equal(saves,1);
});
