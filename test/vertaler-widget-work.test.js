'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../public/apps/vertaler/app/02-werk.js'),'utf8');
async function owner(){
 const data=new Map(),elements={'#invoer':{value:'Eigen concept'},'#taalVan':{value:'nl'},'#taalNaar':{value:'en'},'#uitPaneel':{textContent:''}};
 const state={writes:0,failRead:false,failWrite:false,interrupt:false,allowed:true};
 const storage={getItem(k){if(state.failRead)throw Error('readback');return data.get(k)??null;},
  setItem(k,v){if(state.failWrite)throw Error('quota');data.set(k,v);state.writes++;if(state.interrupt)state.failRead=true;}};
 const context=vm.createContext({window:{addEventListener(){}},localStorage:storage,$:s=>elements[s],
  hist:[],vast:[],werkKey:null,werkVersie:null,werkOnzeker:null,hersteld:null,werkVeilig:false,
  zelfdeSessie:()=>state.allowed,token:'unit-owner',transport:new AbortController(),spraak:null,wacht:null,meldT:null,
  clearTimeout,wisResultaat(){},tekenLijsten(){},meld(){},
  fetch:async()=>({ok:true,json:async()=>({user:{account:true,id:7}})})});
 vm.runInContext(source,context);await context.openWerk();context.werkGereed=true;
 return {state,data,elements,context,key:'rtg_vertaal_eigen_v1:7',checkpoint:()=>context.window.RTGVertaler.edgeCheckpoint()};
}
test('Vertaler verzoent een geslaagde schrijf met verloren teruglezing zonder dubbele schrijf',async()=>{
 const f=await owner();f.state.interrupt=true;
 assert.equal(f.checkpoint().saved,false);assert.equal(f.state.writes,1);
 assert.equal(f.checkpoint().saved,false);assert.equal(f.state.writes,1);
 f.state.failRead=false;f.state.interrupt=false;
 assert.equal(f.checkpoint().saved,true,'eigen teruglezing bevestigt de onbekende schrijf');assert.equal(f.state.writes,1);
 assert.equal(f.checkpoint().saved,true);assert.equal(f.state.writes,1);
 assert.equal(JSON.parse(f.data.get(f.key)).draft.text,'Eigen concept');
});
test('Vertaler weigert onbekend werk van een ander venster te overschrijven',async()=>{
 const f=await owner();f.state.interrupt=true;assert.equal(f.checkpoint().saved,false);
 f.data.set(f.key,'ander venster');f.state.failRead=false;f.state.interrupt=false;
 assert.equal(f.checkpoint().saved,false);assert.equal(f.state.writes,1);assert.equal(f.data.get(f.key),'ander venster');
});
test('Vertaler kan na een mislukte schrijf opnieuw bewaren, na controle van de oude stand',async()=>{
 const f=await owner();f.state.failWrite=true;assert.equal(f.checkpoint().saved,false);
 assert.equal(f.state.writes,0);f.state.failWrite=false;
 assert.equal(f.checkpoint().saved,true);assert.equal(f.state.writes,1);
});
test('Vertaler bewaart gewijzigd concept pas na verzoening van de eerdere schrijf',async()=>{
 const f=await owner();f.state.interrupt=true;assert.equal(f.checkpoint().saved,false);
 f.elements['#invoer'].value='Nieuwe tekst';f.state.failRead=false;f.state.interrupt=false;
 assert.equal(f.checkpoint().saved,true);assert.equal(f.state.writes,2);
 assert.equal(JSON.parse(f.data.get(f.key)).draft.text,'Nieuwe tekst');
});
test('ingetrokken sessie krijgt geen bevestiging van een onbekende Vertaler-schrijf',async()=>{
 const f=await owner();f.state.interrupt=true;assert.equal(f.checkpoint().saved,false);
 f.state.failRead=false;f.state.allowed=false;
 assert.equal(f.checkpoint().saved,false);assert.equal(f.state.writes,1);
 f.context.sluitSessie();assert.equal(f.elements['#invoer'].value,'');assert.equal(f.context.werkOnzeker,null);
});
