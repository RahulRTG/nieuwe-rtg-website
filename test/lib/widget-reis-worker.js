/* Echte domeineigenaren op een eigen PostgreSQL; geen HTTP- of apparaatbewijs.
   De ouder synchroniseert twee reeds gestarte processen voor dezelfde write. */
'use strict';
(async()=>{
 const root=require('node:path').join(__dirname,'../..'),d=require(root+'/server/db'),crypto=require('node:crypto');d.load();await d.startPostgres();
 const [mode,raw]=process.argv.slice(2),p=JSON.parse(raw||'{}');
 const nu=()=>new Date().toISOString();
 const concept={id:'RW-123456789A',versie:2};
 const bewaren=require(root+'/server/kern/rechterhand/reisconcept')({bewerkCollectie:d.bewerkCollectie,rid:()=>crypto.randomBytes(4).toString('hex'),nu});
 const aanvragen=require(root+'/server/kern/reisbureau-aanvraag')({crypto,nu,bewerkCollectie:d.bewerkCollectie});
 if(p.barrier){process.send({ready:true});await new Promise(r=>process.once('message',r));}
 let result;
 if(mode==='prepare')result=await d.bewerkCollectie({fluister:'kaart',lifestyle:'kaart',partnerTrips:'lijst',reisAanvragen:'lijst'},s=>{
  s.lifestyle.a={};s.partnerTrips=[];s.reisAanvragen=[];s.fluister.a={concepten:[{...concept,eigenaar:'a',gewijzigd:nu(),waarden:{bestemming:'Rome',reizigers:3,dagen:4,budgetPP:800,nachten:true}}]};
  s.partnerTrips.push({id:'widget-pg-reis',title:'Rome proef',dest:'Rome',netto:500});return {prepared:true};
 },{duurzaam:true});
 else if(mode==='promote')result=await bewaren(p.key||'a',{concept});
 else if(mode==='request')result=await aanvragen({key:p.key||'a',tier:'lifestyle'},'Proef',{tripId:'widget-pg-reis',reisboekId:p.reisId,personen:3});
 else if(mode==='read')result={lifestyle:d.db.data.lifestyle,requests:d.db.data.reisAanvragen};
 else if(mode==='remove')result=await require(root+'/server/kern/rechterhand/reisboek-schrijf')({rid:()=>crypto.randomBytes(4).toString('hex'),nu,schoon:(v,n)=>String(v||'').slice(0,n),isDatum:()=>false},d.bewerkCollectie)('reisWeg','a',{id:p.reisId});
 else throw Error('Onbekende proefactie');
 if(p.crash){require('node:assert/strict').equal(result.ok,true,JSON.stringify(result));process.kill(process.pid,'SIGKILL');}
 process.stdout.write('WIDGET_RESULT:'+JSON.stringify(result)+'\n',()=>process.exit(0));
})().catch(e=>{console.error(e);process.exit(1);});
