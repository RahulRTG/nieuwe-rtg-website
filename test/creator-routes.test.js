'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

test('overzicht en export muteren nooit de creator, ook niet bij de eerste lezing',()=>{
  let saves=0;
  const c=require('../server/kern/creator').maakCreator({db:{capsVan:()=>['creator']},crypto:require('node:crypto'),save:()=>saves++});
  for(const s of [{code:'LEEG'},{code:'BESTAAND',creator:{niche:'Ambacht'}}]){
    const voor=structuredClone(s);
    for(let i=0;i<3;i++){c.overzicht(s);c.groeiOverzicht(s,{manager:true});c.exportGroei(s,{manager:true});}
    assert.deepEqual(s,voor);
  }
  assert.equal(saves,0);
});

function routesFixture(creator){
  const routes=new Map(); let sync=0;
  const supplierAuth=()=>{};
  require('../server/routes/supplier/creator')({
    app:{post(p,auth,handler){assert.equal(auth,supplierAuth);routes.set(p,handler);}},supplierAuth,
    creator:{isCreator:s=>s.code==='MAKER',overzicht:()=>({stats:{zelfOpgegevenVolgers:0}}),groeiOverzicht:()=>({doelen:['privé']}),...creator},
    logActivity:()=>{},sseToSupplier:()=>sync++,managerOnly(req,res){if(req.actor.manager)return true;res.status(403).json({error:'Alleen manager'});return false;}
  });
  const roep=async(p,body={},actor={manager:true},code='MAKER')=>{
    const res={statusCode:200,status(n){this.statusCode=n;return this;},set(){return this;},json(b){this.body=b;return this;}};
    await routes.get('/api/supplier/creator/'+p)({body,actor,supplier:{code}},res,e=>{throw e;});return res;
  };
  return{roep,sync:()=>sync};
}
test('alle nieuwe schrijvers en export zijn manager-only; teamoverzicht lekt geen proefdata',async()=>{
  const f=routesFixture({});
  for(const pad of ['doel','proef','waarneming','evaluatie','export'])assert.equal((await f.roep(pad,{}, {manager:false})).statusCode,403);
  assert.equal((await f.roep('doel',{}, {manager:true},'ANDER')).statusCode,409);
  assert.equal((await f.roep('overzicht',{}, {manager:false})).body.groei,undefined);
  assert.deepEqual((await f.roep('overzicht')).body.groei.doelen,['privé']);
});
test('route wacht op commit, geeft status door en stuurt geen succes-sync bij fouten of replay',async()=>{
  let vrij, klaar=false;
  const f=routesFixture({zetDoel:()=>new Promise(r=>{vrij=r;})});
  const p=f.roep('doel').then(r=>{klaar=true;return r;});
  await Promise.resolve();assert.equal(klaar,false);assert.equal(f.sync(),0);
  vrij({status:503,error:'Niet vastgelegd'});
  assert.equal((await p).statusCode,503);assert.equal(f.sync(),0);
  const g=routesFixture({zetDoel:async(s,b,actor)=>{assert.equal(actor.manager,true);return{ok:true,herhaald:true,ontvangst:{id:'een'}};}});
  assert.equal((await g.roep('doel')).body.herhaald,true);assert.equal(g.sync(),0);
});
