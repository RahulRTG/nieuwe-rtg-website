'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const make=require('../server/kern/stuur/edge-planmotor');
const {compileer}=require('../server/kern/stuur/plan');
const plan=compileer({doel:'Vertrouwelijk doel',stappen:[
  {id:'a',capability:'/api/reisbureau/boek',invoer:{notitie:'privé'}},
  {id:'b',capability:'/api/reisbureau/mijn',afhankelijkVan:['a']}
]},'member');
const env={RTG_MOTOR_REKEN_URL:'http://127.0.0.1:3100'};
test('native ontvangt alleen topologie; exacte overeenkomst vereist',async()=>{
  let input;
  const check=make({env,fetch:async(url,o)=>{input=JSON.parse(o.body);return Response.json({versie:1,golven:[[0],[1]]});}});
  assert.equal((await check(plan)).bron,'rust');
  assert.deepEqual(input,{versie:1,afhankelijkheden:[[],[0]]});
});
test('native uitval, afwijkend antwoord en overschrijding pauzeren zonder terugval',async()=>{
  for(const f of [async()=>{throw new Error('offline');},async()=>Response.json({versie:1,golven:[[1],[0]]}),async()=>new Response(' '.repeat(4097))]){
    const result=await make({env,fetch:f})(plan);assert.equal(result.geldig,false);assert.equal(result.bron,'rust');
  }
});
test('geen native configuratie blijft eerlijk JavaScript, afwijzing raakt geen motor',async()=>{
  const check=make({env:{},fetch:()=>{throw new Error('mag niet');}});
  assert.equal((await check(plan)).bron,'javascript');
  assert.equal((await check({uitvoerbaar:false})).geldig,false);
});
test('circuit stopt herhaalde falende motorcalls',async()=>{
  let calls=0; const check=make({env,fetch:async()=>{calls++;throw new Error('offline');}});
  for(let i=0;i<5;i++) assert.equal((await check(plan)).geldig,false);
  assert.equal(calls,3);
});

test('plancontrole is een leesvraag en bewaart geen antwoord in de idem-poort',()=>{
  assert.deepEqual(require('../server/lib/idemsleutels').sleutelVoor('POST','/api/member/doe/plan'),{leest:true});
});
