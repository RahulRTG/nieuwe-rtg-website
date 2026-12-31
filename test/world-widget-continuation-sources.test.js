/* Begrensde eigenaarsprojecties: geen schrijfbijwerkingen, geen verwisselde actor,
   geen geheime inhoud of demoapparaten. Lege opslag is niet hetzelfde als corruptie. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const forbidden=()=>{throw Error('write');};
test('Wachtsoorten houden de eigen persoon en soort gescheiden zonder alarm te veroorzaken',()=>{
 const db={data:{}},opslag=require('../server/kern/veiligheid/opslag')({db});
 const api=require('../server/kern/veiligheid/wacht')({opslag,save:forbidden,alarm:{},plek:{}});
 assert.deepEqual(api.wachtenVan('a',{overzicht:true,soort:'thuis'}).lopend,[]);assert.deepEqual(db.data,{});
 db.data.veilig={wachten:[{handle:'a',soort:'thuis',label:'Naar huis',status:'loopt',deadline:'2020-01-01',notitie:'PRIVATE'},
  {handle:'a',soort:'vitaal',label:'Vandaag',status:'genade',deadline:'2020-01-01',genadeTot:'2020-01-02'},
  {handle:'b',soort:'thuis',label:'Ander',status:'loopt'}, {handle:'a',soort:'thuis',status:'gestopt'}]};
 const before=JSON.stringify(db.data);
 for(const [soort,label] of [['thuis','Naar huis'],['vitaal','Vandaag']]){
  const r=api.wachtenVan('a',{overzicht:true,soort});assert.equal(r.lopend.length,1);assert.equal(r.lopend[0].label,label);
  assert.match(r.uitleg,/bevestigt niet/);assert.equal(JSON.stringify(r).includes('PRIVATE'),false);
 }
 assert.equal(api.wachtenVan('a',{overzicht:true,soort:'alles'}).status,400);assert.equal(JSON.stringify(db.data),before);
 db.data.veilig.wachten={};assert.throws(()=>api.wachtenVan('a',{overzicht:true,soort:'thuis'}),/ongeldige leesvorm/);
});
test('Connect houdt dossierfeiten en bewijsgraad bij de eigen sleutel',()=>{
 const db={data:{}},opslag=require('../server/kern/connect/opslag')({db,save:forbidden}),api=require('../server/kern/connect/leerdossier')({opslag,save:forbidden});
 assert.deepEqual(api.lees('a',{overzicht:true}).onderwerpen,[]);assert.deepEqual(db.data,{});
 db.data.connect={dossier:{a:Array.from({length:6},(_,i)=>({onderwerp:'Onderwerp '+i,trede:'gezien',bron:{geheim:'PRIVATE'}})),b:[{onderwerp:'Ander',trede:'gezien'}]}};
 const before=JSON.stringify(db.data),r=api.lees('a',{overzicht:true});assert.equal(r.onderwerpen.length,4);assert.ok(r.onderwerpen.every(x=>typeof x.graad==='string'));assert.match(r.nietGemeten,/geen beoordeling/);
 assert.equal(JSON.stringify(r).includes('PRIVATE'),false);assert.equal(JSON.stringify(db.data),before);
 db.data.connect.dossier.a=null;assert.throws(()=>api.lees('a',{overzicht:true}),/ongeldige dossierlijst/);
 db.data.connect=[];assert.throws(()=>api.lees('a',{overzicht:true}),/ongeldige leesvorm/);
});
test('Home toont alleen reeds opgeslagen scenes; Klankwerk uitsluitend eigen projectmetadata',()=>{
 const db={data:{}},home=require('../server/kern/homekit')({db,save:forbidden}).homekit,music=require('../server/kern/muziek')({db,save:forbidden,magBij:()=>{throw Error('shared access');}});
 assert.deepEqual(home.overzicht('a',{overzicht:true}).scenes,[]);assert.deepEqual(music.muziekMijn('a',{overzicht:true}).tracks,[]);assert.deepEqual(db.data,{});
 db.data.homekit={a:{scenes:[{naam:'Avond',standen:{slot:{opSlot:false}}}],apparaten:[{naam:'Demo'}]},b:{scenes:[{naam:'Ander'}]}};
 db.data.muziek=[{key:'a',naam:'Eigen werk',klaar:false,bewerkt:'2027-01-01',kanalen:[{geheim:'PRIVATE'}]},{key:'b',naam:'Gedeeld'}];
 const before=JSON.stringify(db.data);assert.deepEqual(home.overzicht('a',{overzicht:true}).scenes,[{naam:'Avond'}]);
 assert.deepEqual(music.muziekMijn('a',{overzicht:true}).tracks,[{naam:'Eigen werk',klaar:false,bewerkt:'2027-01-01'}]);assert.equal(JSON.stringify(db.data),before);
 db.data.homekit.a={};assert.throws(()=>home.overzicht('a',{overzicht:true}),/ongeldige leesvorm/);
});
test('Handelpreview hergebruikt de koper-, gunnings- en genrepoort zonder prijzen',()=>{
 const db={data:{}},api=require('../server/kern/handelsketen').maakHandelsketen({db,save:forbidden});
 assert.deepEqual(api.mijn({code:'a',type:'was'},{overzicht:true}),{handel:[]});assert.deepEqual(db.data,{});
 db.data.handel=[{koper:{code:'a'},titel:'Koop',status:'gepland',offertes:[{prijs:99}]},{koper:{code:'b'},gegundAan:{code:'a'},titel:'Lever',status:'gepland'},
  {koper:{code:'b'},genre:'was',titel:'Open',status:'aanvraag'},{koper:{code:'b'},genre:'anders',titel:'Verborgen',status:'aanvraag'}];
 const before=JSON.stringify(db.data),r=api.mijn({code:'a',type:'was'},{overzicht:true});assert.deepEqual(r.handel.map(x=>x.titel),['Open','Lever','Koop']);assert.equal(JSON.stringify(r).includes('prijs'),false);assert.equal(JSON.stringify(db.data),before);
});
test('Gevoelpreview vraagt geldige toestemming, leest alleen vandaag en bewaart niets',()=>{
 const api=require('../server/kern/welzijn')({save:forbidden}).welzijn,s={p:{rol:'kind'},g:{}};
 assert.equal(api.dagboek(s,{overzicht:true}).status,403);assert.equal(s.p.welzijn,undefined);
 s.g.toestemmingGezondheid={at:'2027-01-01'};const dag=require('../server/kern/tijdzone').datumIn();
 s.p.welzijn={stemmingen:[{dag,gevoel:'rustig',notitie:'PRIVATE'},{dag:'2000-01-01',gevoel:'moe'}]};
 const before=JSON.stringify(s);assert.deepEqual(api.dagboek(s,{overzicht:true}).stemmingen,[{gevoel:'rustig',dag}]);assert.equal(JSON.stringify(s),before);
 delete s.g.toestemmingGezondheid;assert.equal(api.dagboek(s,{overzicht:true}).status,403);
});
test('Foundationoverzichten behouden eigenaar, volgorde en open-stadsgrens zonder initialisatie',()=>{
 const db={data:{}},opslag=require('../server/kern/rtfos/opslag')({db}),api=require('../server/kern/rtfos/bronoverzichten')(opslag);
 assert.deepEqual(api.giftplannen('a').plannen,[]);assert.deepEqual(api.ruil('a').ruil,[]);assert.deepEqual(api.projecten('duurzaam').projecten,[]);assert.deepEqual(db.data,{});
 db.data.rtfos={giftplannen:[{codenaam:'a',stand:'voorstel',jaren:5,bedragCenten:900},{codenaam:'b',stand:'actief'}],
  ruil:[{codenaam:'a',titel:'Nieuw',at:'2027-01-02',contact:'PRIVATE'},{codenaam:'a',titel:'Oud',at:'2027-01-01'},{codenaam:'b',titel:'Ander',at:'2027-02-01'}],
  steden:[{id:'open',naam:'Open stad',status:'actief'},{id:'dicht',status:'gestopt'}],
  projecten:[{stad:'open',naam:'Bos',status:'actief',soort:'duurzaam',rekening:'PRIVATE'},{stad:'dicht',naam:'Verborgen',status:'actief',soort:'duurzaam'},{stad:'open',naam:'Idee',status:'idee',soort:'duurzaam'},{stad:'open',naam:'School',status:'actief',soort:'onderwijs'}]};
 const before=JSON.stringify(db.data);assert.deepEqual(api.ruil('a').ruil.map(x=>x.titel),['Nieuw','Oud']);assert.equal(api.giftplannen('a').plannen.length,1);
 assert.deepEqual(api.projecten('duurzaam').projecten,[{naam:'Bos',soort:'duurzaam',stad:'Open stad'}]);assert.equal(JSON.stringify(api.giftplannen('a')).includes('bedragCenten'),false);assert.equal(JSON.stringify(db.data),before);
 db.data.rtfos.ruil=null;assert.throws(()=>api.ruil('a'),/ongeldige leesvorm/);
});
test('Navigatie onthoudt verdwenen eigen keuzes zonder toestel-download te suggereren',()=>{
 const db={data:{}},api=require('../server/kern/navigatie/mijnkaarten')({db,save:forbidden});
 assert.deepEqual(api.navKaartenBeeld('a',{overzicht:true}).gebieden,[]);assert.deepEqual(db.data,{});
 db.data.navKaarten={a:{gekozen:['niet-meer-in-catalogus']},b:{gekozen:['ander']}};
 const before=JSON.stringify(db.data),r=api.navKaartenBeeld('a',{overzicht:true});assert.deepEqual(r.gebieden,[{naam:'niet-meer-in-catalogus',gebouwd:false,uitleg:'Niet meer aangeboden'}]);assert.match(r.uitleg,/bevestigt niet/);assert.equal(JSON.stringify(db.data),before);
 db.data.navKaarten.a={gekozen:null};assert.throws(()=>api.navKaartenBeeld('a',{overzicht:true}),/ongeldige leesvorm/);
});
test('Marketing beperkt managerinformatie; Boardroom behoudt eigen functievoorkeuren',()=>{
 const db={data:{}},marketing=require('../server/kern/marketing/balie')({db,save:forbidden}),board=require('../server/kern/lidboard').maakLidboard({db,save:forbidden});
 assert.deepEqual(marketing.lijst('a',{overzicht:true}).voorstellen,[]);assert.deepEqual(board.lidBoard('a',{overzicht:true}).functies,[]);assert.deepEqual(db.data,{});
 db.data.marketingbalie={a:[{soort:'bericht',status:'wacht',uitgang:'extern',concept:'PRIVATE'}],b:[{soort:'ander'}]};
 const id=board.LIDBOARD_CAPS.find(c=>!c.vast).id;db.data.ledenBoard={a:{[id]:false},b:{[id]:true}};
 const before=JSON.stringify(db.data);assert.deepEqual(marketing.lijst('a',{overzicht:true}).voorstellen,[{soort:'bericht',status:'wacht',uitgang:'extern'}]);assert.equal(board.lidBoard('a',{overzicht:true}).functies[0].aan,false);assert.equal(board.lidBoard('b',{overzicht:true}).functies[0].aan,true);assert.equal(JSON.stringify(db.data),before);
 db.data.marketingbalie.a={};assert.throws(()=>marketing.lijst('a',{overzicht:true}),/ongeldige leesvorm/);
 db.data.ledenBoard.a=null;assert.throws(()=>board.lidBoard('a',{overzicht:true}),/ongeldige leesvorm/);
});
test('Clips lezen eigen metadata; de browsergids toont uitsluitend gepubliceerde sites zonder bezoek te tellen',()=>{
 const db={data:{}},clips=require('../server/kern/clips').maakClips({db,save:forbidden}),web=require('../server/kern/webmaker')({db,save:forbidden});
 assert.deepEqual(clips.clipsFeed('a',{overzicht:true}).mijn,[]);assert.deepEqual(web.gids({overzicht:true}),[]);assert.deepEqual(db.data,{});
 db.data.clips=[{key:'a',titel:'Eigen clip',at:'2027-01-01',poster:'PRIVATE'},{key:'b',titel:'Ander'}];
 db.data.ledenSites={lijst:[{online:true,adres:'open.rtg',titel:'Open',bezoeken:4,blokken:[]},{online:false,adres:'prive.rtg',titel:'PRIVATE'}]};
 const before=JSON.stringify(db.data);assert.deepEqual(clips.clipsFeed('a',{overzicht:true}).mijn,[{titel:'Eigen clip',at:'2027-01-01'}]);assert.deepEqual(web.gids({overzicht:true}).map(s=>s.titel),['Open']);assert.equal(JSON.stringify(db.data),before);
 db.data.ledenSites=null;assert.throws(()=>web.gids({overzicht:true}),/ongeldige leesvorm/);
});
