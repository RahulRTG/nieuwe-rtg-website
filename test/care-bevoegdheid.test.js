'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const maak=require('../server/kern/care/bevoegdheid');
const a={id:'a',behandelaars:[{id:'p',lid:7}]}, b={aanbiederId:'a',behandelaarId:'p'};
function wereld(){
 let geldig=true;
 const persoonseis=require('../server/kern/persoonseis')({
  sleutelLid:id=>'account-'+id,identiteitVan:()=>({geverifieerd:true}),
  vakbewijsHeeft:(key,soort,opt)=>({ok:key==='account-7' && soort==='big' && opt.aftekening===true && geldig})
 });
 return {mag:maak({persoonseis}),intrekken:()=>{geldig=false;}};
}
test('medische inzage is persoonlijk, actueel en aan de toegewezen behandelaar gebonden',()=>{
 const w=wereld();assert.equal(w.mag(a,b,{lid:7}),true);
 assert.equal(w.mag(a,b,{lid:8,manager:true}),false);
 assert.equal(w.mag(a,b,{manager:true,role:'eigenaar'}),false);
 w.intrekken();assert.equal(w.mag(a,b,{lid:7}),false);
});
test('een ontbrekende toewijzing of fout in bevoegdheidscontrole geeft geen medische toegang',()=>{
 const w=wereld();assert.equal(w.mag({id:'a',behandelaars:[]},b,{lid:7}),false);
 assert.equal(maak({})(a,b,{lid:7}),false);
 assert.equal(maak({persoonseis:{persoonVanActor(){throw Error('niet beschikbaar');}}})(a,b,{lid:7}),false);
});
test('alleen de expliciete demo-opstelling heeft een synthetische uitzondering',()=>{
 assert.equal(maak({demoAanbod:true})(a,b,null),true);
 assert.equal(maak({demoAanbod:'true'})(a,b,null),false);
});

test('ontbrekende of lege casusidentiteit verleent geen medische bevoegdheid',()=>{
 const w=wereld();
 for(const id of [undefined,null,'',' ',7]){
  assert.equal(w.mag({id:'a',behandelaars:[{id,lid:7}]},{aanbiederId:'a',behandelaarId:id},{lid:7}),false);
  assert.equal(w.mag({id,behandelaars:[{id:'p',lid:7}]},{aanbiederId:id,behandelaarId:'p'},{lid:7}),false);
 }
 assert.equal(w.mag(a,null,{lid:7}),false);
});
test('dubbele behandelaaridentiteit is geen eenduidige casustoewijzing',()=>{
 const w=wereld();
 for(const lid of [7,8])assert.equal(w.mag({...a,behandelaars:[{id:'p',lid:7},{id:'p',lid}]},b,{lid:7}),false);
});
test('beschadigde behandelaarslijst valt gesloten en gooit geen fout',()=>{
 const w=wereld();
 for(const behandelaars of [null,{},'p',[null]])assert.equal(w.mag({...a,behandelaars},b,{lid:7}),false);
});
