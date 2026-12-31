'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const no=()=>{throw Error('preview must not write or broadcast');};
test('Gegevenspreview bewaart onbekend en opent geen inzagejournaal of inhoud',()=>{
 const api=require('../server/kern/identiteit/gegevenskaart').maakGegevenskaart({accounts:{getUserById:()=>({id:1,codename:'PRIVATE'}),getMemberState:()=>{throw Error('offline');},realNameOf:()=> 'PRIVATE',emailOf:()=>'',phoneOf:()=>''},inzagekaart:no});
 const r=api.kaartVan('a',{id:1},{overzicht:true});assert.equal(r.uitkomsten.length,3);assert.equal(r.onvolledig,true);assert.ok(r.uitkomsten.find(x=>x.naam==='Niet vast te stellen').aantal>0);assert.equal(JSON.stringify(r).includes('PRIVATE'),false);assert.match(r.uitleg,/inzagejournaal wordt hier niet gepeild/);
});
test('Werkplekpreview volgt actuele sleutels zonder bezetting, cijfers of lege opslag',()=>{
 const db={data:{}},api=require('../server/kern/werkplek')({db,save:no,crypto}).werkplek;
 assert.deepEqual(api.bedrijven({overzicht:true,key:'a'}).bedrijven,[]);assert.deepEqual(db.data,{});
 db.data.werkplekToegang={rtg:[{key:'a'}],rtf:[{key:'b'}]};const before=JSON.stringify(db.data);
 const r=api.bedrijven({overzicht:true,key:'a'});assert.equal(r.bedrijven.length,1);assert.equal(r.bedrijven[0].naam,'Rahul Travel Group');assert.deepEqual(Object.keys(r.bedrijven[0]),['naam','aard']);assert.equal(JSON.stringify(db.data),before);
 db.data.werkplekToegang.rtg=[];assert.equal(api.bedrijven({overzicht:true,key:'a'}).bedrijven.length,0);
 db.data.werkplekToegang.rtg={};assert.throws(()=>api.bedrijven({overzicht:true,key:'a'}),/ongeldige toegangslijst/);
});
test('Residencepreview leest alleen de eigen bewaarde suite en maakt geen penthouse of aanwezigheid',()=>{
 const db={data:{}},api=require('../server/kern/residentie').maakResidentie({db,save:no,schoon:s=>s,sseToCustomer:no}).residentie;
 assert.deepEqual(api.mijnSuite('a','A',{overzicht:true}).suites,[]);assert.deepEqual(db.data,{});
 db.data.residentie={suites:{a:{naam:'Mijn suite',open:false,meubels:[],codenaam:'PRIVATE'},b:{naam:'Andere suite',open:true}}};
 const before=JSON.stringify(db.data);assert.deepEqual(api.mijnSuite('a','A',{overzicht:true}).suites,[{naam:'Mijn suite',open:false}]);assert.equal(JSON.stringify(db.data),before);
 db.data.residentie.suites.a.open=true;assert.equal(api.mijnSuite('a','A',{overzicht:true}).suites[0].open,true);
 db.data.residentie.suites=[];assert.throws(()=>api.mijnSuite('a','A',{overzicht:true}),/ongeldige suitekaart/);
});
test('Krantenpreview toont alleen gepubliceerde kranten zonder lezen of conceptinhoud',()=>{
 const db={data:{}},api=require('../server/kern/journalistiek')({db,save:no,crypto});
 assert.deepEqual(api.krantGids({overzicht:true}),[]);assert.deepEqual(db.data,{});
 db.data.redacties=Object.fromEntries(Array.from({length:6},(_,i)=>['r'+i,{huisstijl:{naam:'Krant '+i,payoff:'Nieuws'},artikelen:[{status:'live',tekst:'PRIVATE',gelezen:3}]}]));
 db.data.redacties.concept={huisstijl:{naam:'Ongepubliceerd'},artikelen:[{status:'concept'}]};const before=JSON.stringify(db.data),r=api.krantGids({overzicht:true});assert.equal(r.length,4);assert.deepEqual(Object.keys(r[0]),['naam','payoff']);assert.equal(JSON.stringify(db.data),before);
});
test('Stadpreview deelt uitsluitend eigen zaakstatus en laat simulatie en geografische initialisatie uit',()=>{
 const db={data:{}},weefsel=require('../server/kern/stadsweefsel')({db,save:no,crypto});
 const api=require('../server/kern/stad/bewoner')({weefsel:weefsel.weefsel||weefsel,zorgBasis:no,simuleer:no}).api;
 assert.deepEqual(api.stadBewonerBeeld('a',{overzicht:true}).meldingen,[]);assert.deepEqual(db.data,{});
 db.data.weefselZaken=[{categorieLabel:'Verlichting',status:'open',waarnemingen:[{melder:'a',at:10,tekst:'PRIVATE'},{melder:'b',at:20,tekst:'OTHER'}]},{categorieLabel:'Ander',status:'klaar',waarnemingen:[{melder:'b',at:30}]}];
 const before=JSON.stringify(db.data),r=api.stadBewonerBeeld('a',{overzicht:true});assert.deepEqual(r.meldingen,[{naam:'Verlichting',status:'open',at:10}]);assert.equal(JSON.stringify(db.data),before);
 db.data.weefselZaken={};assert.throws(()=>api.stadBewonerBeeld('a',{overzicht:true}),/ongeldige zakenlijst/);
});
test('Gezinsapps volgen eigen profiel en huidige doelgroep zonder installeren',()=>{
 const db={data:{}},{maakRtfBieb,APPS}=require('../server/kern/rtfbieb'),api=maakRtfBieb({db,save:no}).rtfbieb;
 assert.deepEqual(api.mijnApps('a',{overzicht:true,groep:'mini'}),[]);assert.deepEqual(db.data,{});
 const klein=APPS.find(a=>a.doelgroep==='mini'),groot=APPS.find(a=>a.doelgroep==='tiener');assert.ok(klein&&groot);
 db.data.rtfAppInstallaties={a:[klein.id,groot.id],b:[groot.id]};const before=JSON.stringify(db.data);
 assert.deepEqual(api.mijnApps('a',{overzicht:true,groep:'mini'}),[{naam:klein.naam,categorie:klein.categorieLabel}]);assert.equal(JSON.stringify(db.data),before);
 db.data.rtfAppInstallaties.a={};assert.throws(()=>api.mijnApps('a',{overzicht:true,groep:'mini'}),/ongeldige installatielijst/);
});
test('Reisuitnodigingpreview lekt geen gastlink en migreert of activeert niets',()=>{
 const db={data:{}},api=require('../server/kern/reisuitnodiging').maakReisuitnodiging({db,save:no,crypto}).reisuitnodiging;
 assert.deepEqual(api.lijst('a',{overzicht:true}).uitnodigingen,[]);assert.deepEqual(db.data,{});
 db.data.reisUitnodigingen={a:{door:'a',bestemming:'Antibes',at:'2027-01-01',code:'PRIVATE',onderdelen:[]},b:{door:'b',bestemming:'Ander',at:'2027-01-02'}};
 const before=JSON.stringify(db.data),r=api.lijst('a',{overzicht:true});assert.deepEqual(r.uitnodigingen,[{titel:'Antibes',at:'2027-01-01'}]);assert.equal(JSON.stringify(db.data),before);assert.match(r.uitleg,/actuele geldigheid/);
});
test('Campuspreview controleert leerlingpas op de server, nooit groep of handle uit widgetinvoer',()=>{
 let handler,allowed=false,received;
 require('../server/routes/rtfbieb')({app:{post:(path,...handlers)=>{if(path==='/api/rtf/bieb/mijn')handler=handlers.at(-1);}},rtf:{verifieerProfiel:()=>({handle:'eigen',p:{groep:'kind'}}),leerlingPassen:()=>({leeftijdBevestigd:allowed,leerling:allowed})},leerGezinsbieb:{rtfbieb:{mijnApps:(handle,opts)=>{received={handle,opts};return [];}}}});
 let code=200,body;const res={status:n=>{code=n;return res;},json:j=>{body=j;}};
 const req={body:{overzicht:true,scherm:'campus',handle:'ander',groep:'volw'}};handler(req,res);assert.equal(code,403);assert.equal(received,undefined);
 allowed=true;code=200;handler(req,res);assert.equal(code,200);assert.deepEqual(body,{apps:[]});assert.deepEqual(received,{handle:'eigen',opts:{overzicht:true,groep:'kind'}});
});
test('Personeelpreview bindt klokmomenten aan zaak en persoon zonder uren, plaats of vertrouwenslijn',()=>{
 let handler;const db={data:{klok:{Z:[{staffId:'a',in:'2027-01-01',out:null,name:'PRIVATE',plekIn:{lat:52}},{staffId:'b',in:'2027-02-01'}],ANDER:[{staffId:'a',in:'2028-01-01'}]}}};
 require('../server/routes/staff/dienst')({app:{post:(path,...handlers)=>{if(path==='/api/staff/mine')handler=handlers.at(-1);}},db,fluister:{},klokVan:no,trustVan:no,werkbeleidPauzeStand:no});
 let code=200,body;const res={status:n=>{code=n;return res;},json:j=>{body=j;}};
 const req={supplier:{code:'Z'},actor:{staffId:'a'},body:{overzicht:true,staffId:'b',code:'ANDER'}};
 const before=JSON.stringify(db.data);handler(req,res);assert.deepEqual(body.diensten,[{naam:'Dienst',in:'2027-01-01',out:null}]);assert.equal(JSON.stringify(db.data),before);
 handler({...req,actor:{}},res);assert.equal(code,403);
 db.data.klok.Z={};assert.throws(()=>handler(req,res),/ongeldige lijst/);
});
