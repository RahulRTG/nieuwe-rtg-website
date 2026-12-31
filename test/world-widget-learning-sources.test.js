'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),crypto=require('node:crypto');
function projections(){const window={};vm.runInNewContext(fs.readFileSync('public/shared/interface/world-widget-data.js','utf8'),{window});return window.RTGWidgetData;}
test('leerpaspoort leest zonder dossier te maken en toont alleen de eigen fase',()=>{
 const db={data:{}},writes=[];
 const api=require('../server/kern/onderwijs').maakOnderwijs({db,save:()=>writes.push(1)}),view=projections();
 assert.equal(view.overview('rtgschool',api.mijn('eigen')).rows.length,0);assert.deepEqual(db.data,{});
 assert.equal(api.inschrijf('eigen',{fase:'havo'}).ok,true);
 const before=JSON.stringify(db.data),saved=writes.length;
 assert.equal(view.overview('rtgschool',api.mijn('eigen')).rows[0].title,'Havo');
 assert.equal(view.overview('foundation-leerpaspoort',api.mijn('ander')).rows.length,0);
 assert.match(view.overview('rtgschool',api.mijn('eigen')).note,/geen school of examenbureau/);
 assert.equal(JSON.stringify(db.data),before);assert.equal(writes.length,saved);
 for(const value of [undefined,[],false,'havo'])assert.throws(()=>view.overview('rtgschool',{fase:value}));
});
test('toetsplanner bewaart oude toetsen tijdens lezen; opruimen hoort bij een schrijfhandeling',()=>{
 const api=require('../server/kern/tiener')({save:()=>{},crypto}).tiener,empty={p:{}};
 assert.deepEqual(api.toetsen(empty).toetsen,[]);assert.deepEqual(empty.p,{});
 const s={p:{tiener:{toetsen:[{id:'oud',vak:'Geschiedenis',datum:'2000-01-01',plan:[]},{id:'nieuw',vak:'Wiskunde',wat:'Hoofdstuk 4',datum:'2099-01-01',plan:[]}],doelen:[],transacties:[]}}};
 const before=JSON.stringify(s),view=projections().overview('foundation-toetsen',api.toetsen(s));
 assert.equal(view.rows.length,1);assert.equal(view.rows[0].title,'Wiskunde');assert.equal(JSON.stringify(s),before);
 assert.equal(api.toetsMaak(s,{vak:'Engels',datum:'2099-02-01'}).ok,true);
 assert.equal(s.p.tiener.toetsen.some(t=>t.id==='oud'),false);
});
test('babyboekpreview maakt geen album en geeft geen fotolinks of profielidentiteiten vrij',()=>{
 let saves=0;const api=require('../server/kern/baby')({save:()=>saves++,crypto,media:{},anthropic:null}).baby;
 const s={g:{},p:{id:'ouder'}};
 assert.deepEqual(api.boekVan(s,{overzicht:true}).entries,[]);assert.deepEqual(s.g,{});
 s.g.babyboek={entries:Array.from({length:6},(_,i)=>({dag:'2026-12-'+(20+i),tekst:i?'Eerste stapjes':'',van:'Ouder',vanId:'privé-id',foto:'niet-openen.jpg'}))};
 const before=JSON.stringify(s),data=api.boekVan(s,{overzicht:true}),view=projections().overview('foundation-babyboek',data);
 assert.equal(data.entries.length,4);assert.equal(view.rows.length,3);assert.equal(view.more,true);
 assert.equal(JSON.stringify(data).includes('foto'),false);assert.equal(JSON.stringify(data).includes('privé-id'),false);
 assert.equal(view.rows[0].title,'2026-12-20');assert.equal(JSON.stringify(s),before);assert.equal(saves,0);
});
test('werkruimtepreview maakt ook voor de eigenaar geen werkruimte of sessietoken',()=>{
 const db={data:{}},routes={},forbidden=()=>{throw Error('preview mag niet schrijven of sessies maken');};
 require('../server/bedrijf/mijn')({app:{post:(path,...handlers)=>routes[path]=handlers.at(-1)},W:forbidden,save:forbidden,
  kern:{db,eigenaar:{isEigenaar:()=>true},accounts:{},crypto},sleutels:{geefLid:forbidden}});
 function read(key){let result;routes['/api/bedrijf/mijn']({session:{key,account:{}},body:{overzicht:true}},{json:j=>result=j});return result;}
 assert.deepEqual(read('eigen').werkruimtes,[]);assert.deepEqual(db.data,{});
 db.data.werkruimtes={A:{code:'A',naam:'Eigen werk',leden:{a:{rtgKey:'eigen',status:'actief',functie:'Ontwerper',rollen:[]}}},B:{code:'B',naam:'Andere organisatie',leden:{b:{rtgKey:'ander',status:'actief'}}},C:{code:'C',naam:'Voormalig werk',leden:{c:{rtgKey:'eigen',status:'uit'}}}};
 const before=JSON.stringify(db.data),data=read('eigen'),view=projections().overview('werk',data);
 assert.equal(view.rows.length,1);assert.equal(view.rows[0].title,'Eigen werk');assert.equal(view.rows[0].detail,'Ontwerper');
 assert.equal(Object.hasOwn(data.werkruimtes[0],'lidToken'),false);assert.equal(JSON.stringify(db.data),before);
});
test('Podiumpreview leest eigen kanaalmetadata zonder stream, chat, opruiming of betaling',()=>{
 const db={data:{}},forbidden=()=>{throw Error('preview mag geen kanaal openen of kijkers opruimen');};
 const opslag=require('../server/kern/eigencollectie')({db,domein:'kern/podium',bezit:{podiumKanalen:'lijst',podiumChat:'kaart',podiumMeldingen:'lijst'}});
 const api=require('../server/kern/podium/lijsten')({opslag,lijsten:forbidden,kanaalVan:forbidden,eigenBeeld:forbidden,zones:require('../server/kern/podium/zones')});
 assert.equal(api.mijnPodium('eigen',{overzicht:true}).kanaal,null);assert.deepEqual(db.data,{});
 db.data.podiumKanalen=[{key:'eigen',naam:'Eigen podium',status:'wacht',zone:'open',genre:'salon',kijkers:{oud:'2000-01-01'},verdiend:1000,geblokkeerd:['privé']},{key:'ander',naam:'Ander podium',status:'goedgekeurd',zone:'besloten',genre:'salon'}];
 const before=JSON.stringify(db.data),data=api.mijnPodium('eigen',{overzicht:true}),view=projections().overview('podium',data);
 assert.equal(view.rows[0].title,'Eigen podium');assert.match(view.rows[0].detail,/wacht/);assert.equal(view.rows.length,1);
 assert.equal(Object.hasOwn(data,'chat'),false);assert.equal(JSON.stringify(data).includes('privé'),false);assert.equal(JSON.stringify(db.data),before);
});
