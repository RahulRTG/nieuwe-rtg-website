/* Echte leer-, geld- en buurtketens; geen positieve API-stubs. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {post,context}=require('./lib/foundation-kind-browser');
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const F=require('./lib/foundation-route-browser').inrichting(test),{skip,land,antwoord,bezoek,dialoog}=F;
const schermen={leren:'/apps/foundation/leren.html',geld:'/apps/foundation/geld-later.html',buurt:'/apps/foundation/meedoen-ontdekken.html'};
const id=s=>({code:s.code,token:s.token});
async function tabs(p,prefix,namen){for(const n of namen){await p.locator('[data-'+prefix+'-tab="'+n+'"]').click();await weergaven(p,'foundation-'+prefix+'-'+n);}}
test('Geld DS: budget en echte spaardoelen via Edge, saldo blijft ongemoeid',{skip,timeout:90000},async()=>bezoek('geld-later',async p=>{
 const voor=await post(F.srv.base,'/api/rtf/tiener/potje',id(F.sessie));
 await openActie(p,'Mijn geldzaken voorbereiden');await p.locator('#glBinnen').fill('100');await p.locator('#glBewaren').fill('30');await p.locator('#glUitgeven').fill('20');
 await openActie(p,'Maak mijn overzicht');assert.match(await p.locator('#glRegelUitkomst').textContent(),/50,00/);await weergaven(p,'foundation-geld-budget');
 await p.reload();await openActie(p,'Mijn geldzaken voorbereiden');assert.equal(await p.locator('#glBinnen').inputValue(),'100');
 await p.evaluate(()=>{window.herstel=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k.startsWith('rtf_geld_later_budget'))throw new DOMException('Full','QuotaExceededError');return window.herstel.call(this,k,v);};});
 await p.locator('#glBinnen').fill('200');await openActie(p,'Maak mijn overzicht');assert.match(await p.locator('#glRegelFout').textContent(),/Niet bewaard/);assert.match(await p.locator('#glRegelUitkomst').textContent(),/150,00/);
 await p.evaluate(()=>Storage.prototype.setItem=window.herstel);
 await p.locator('[data-gl-soort="spaardoel"]').click();await p.locator('#glDoelNaam').fill('Fiets');await p.locator('#glDoelBedrag').fill('80');
 await antwoord(p,'/api/rtf/tiener/doel-maak',()=>openActie(p,'Start mijn spaardoel'));
 await p.waitForFunction(()=>document.querySelector('#glRegelUitkomst').textContent.includes('staat in Zakgeld'));
 assert.equal(await p.locator('#glDoelNaam').inputValue(),'');assert.equal(await p.locator('#glRegelFout').textContent(),'');
 const na=await post(F.srv.base,'/api/rtf/tiener/potje',id(F.sessie));assert.equal(na.saldoCenten,voor.saldoCenten);assert.equal(na.doelen.filter(d=>d.naam==='Fiets').length,1);
 await weergaven(p,'foundation-geld-spaardoel');
 await p.route('**/api/rtf/tiener/doel-maak',r=>r.fulfill({status:403,contentType:'application/json',body:JSON.stringify({error:'Niet toegestaan'})}));
 await p.locator('#glDoelNaam').fill('Tweede doel');await p.locator('#glDoelBedrag').fill('40');await openActie(p,'Start mijn spaardoel');await p.waitForFunction(()=>document.querySelector('#glRegelFout').textContent==='Niet toegestaan');assert.equal(await p.locator('#glRegelUitkomst').textContent(),'');
 for(const n of ['cv','rechten']){await p.locator('[data-gl-soort="'+n+'"]').click();await weergaven(p,'foundation-geld-'+n);}
 await tabs(p,'gl',['vandaag','toekomst']);
}));
test('Buurt DS: echte openbare activiteit, lokale belangstelling, fouten en heropenen',{skip,timeout:90000},async()=>bezoek('meedoen-ontdekken',async p=>{
 const writes=[];p.on('request',r=>{if(r.method()==='POST'&&r.url().includes('/api/rtfos/'))writes.push(new URL(r.url()).pathname);});
 await p.locator('#moSteden [data-mo-stad="'+F.stad.id+'"]').waitFor();await openActie(p,'Een stad kiezen');await p.getByRole('dialog',{name:'Welke stad wilt u bekijken?'}).waitFor();await dialoog(p,'foundation-stadkeuze');
 await p.locator('#moStadDialoog [data-mo-stad="'+F.stad.id+'"]').click();await p.locator('#moVandaagLijst [data-mo-activiteit]').first().click();
 assert.equal(await p.locator('#moDetailTitel').textContent(),'Buurtatelier');
 await p.evaluate(()=>{window.herstel=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k.startsWith('rtf-meedoen-interesse'))throw new DOMException('Full','QuotaExceededError');return window.herstel.call(this,k,v);};});
 await openActie(p,'Belangstelling bewaren');assert.match(await p.locator('#moPlekStatus').textContent(),/Niet bewaard/);
 await p.evaluate(()=>Storage.prototype.setItem=window.herstel);await openActie(p,'Belangstelling bewaren');assert.match(await p.locator('#moPlekStatus').textContent(),/nog niet gereserveerd/);
 await weergaven(p,'foundation-buurt-detail');await openActie(p,'Informatie om verder te vragen');await p.getByRole('dialog',{name:'Zo vraagt u verder.'}).waitFor();await dialoog(p,'foundation-buurt-vraag');await p.getByRole('button',{name:'Begrepen',exact:true}).click();
 await p.reload();await p.locator('#moVandaagLijst [data-mo-activiteit]').first().click();assert.match(await p.locator('#moPlekStatus').textContent(),/op dit toestel bewaard/);
 await openActie(p,'Belangstelling verwijderen');assert.equal(await p.locator('#moPlekStatus').textContent(),'');
 await tabs(p,'mo',['vandaag','buurt','maken','kansen']);
 await p.locator('[data-mo-tab="buurt"]').click();await p.locator('[data-mo-filter="vandaag"]').click();assert.equal(await p.locator('[data-mo-filter="vandaag"]').getAttribute('aria-pressed'),'true');assert.equal(await p.locator('#moActiviteiten [data-mo-activiteit]').count(),0);
 assert.equal(writes.some(x=>!['steden','stad','campagnes'].some(n=>x==='/api/rtfos/publiek/'+n)),false,'belangstelling doet geen zakelijke aanvraag');
}));
test('Leren DS: eigen leerroute en modelvrije hulp via Edge, geen verzonnen leerbewijs',{skip,timeout:90000},async()=>bezoek('leren',async p=>{
 await p.waitForFunction(()=>!document.querySelector('#lgDag').textContent.includes('opgehaald'));
 await tabs(p,'lg',['vandaag','groei']);await openActie(p,'Leerhulp voorbereiden');await p.locator('#lgVraag').fill('Hoe kan ik breuken beter begrijpen?');
 const r=await antwoord(p,'/api/rtf/leerling/bijles/vraag',()=>openActie(p,'Help mij verder'));assert.equal(r.handmatig,true);
 await p.locator('#lgGesprek [data-ai-modus="handmatig"]').waitFor();await weergaven(p,'foundation-leren-hulp');
 await openActie(p,'Live les openen');await p.getByRole('dialog',{name:'Hoe wilt u beginnen?'}).waitFor();await dialoog(p,'foundation-leskeuze');await p.locator('[data-lg-les="leerling"]').click();
 await p.locator('#lCode').fill('ONGELDIGE-CODE');await p.locator('#lJoin').click();await p.waitForFunction(()=>document.querySelector('#lFout').textContent.length>0);assert.ok(p.url().endsWith('/leren.html'));
 await p.locator('#dlgLeerling [data-lg-sluit]').click();await p.reload();assert.equal(await p.locator('#lgVraag').inputValue(),'');
}));
test('Leren DS: begeleider maakt echte les, leerling opent deellink en doet bewust mee',{skip,timeout:90000},async()=>{
 let les;const ctx=await context(F.browser,F.ouder);await ctx.addInitScript(t=>localStorage.setItem('rtg_member_token',t),F.lidToken);try{const p=await ctx.newPage();await land(p,'leren',F.srv.base);await openActie(p,'Live les openen');await p.locator('[data-lg-les="docent"]').click();await p.locator('#dVak').fill('Rekenen');await dialoog(p,'foundation-lesmaken');
 const r=p.waitForResponse(r=>r.url().endsWith('/api/foundation/les/maak')).then(r=>assert.equal(r.status(),200));await p.locator('#dStart').click();await r;await p.waitForURL('**/bord.html?code=*');les={lescode:await p.locator('#lesCode').textContent()};assert.match(les.lescode,/^LES\.[A-F0-9]{32}$/);
 }finally{await ctx.close();}
 const kind=await context(F.browser,F.sessie);try{const p=await kind.newPage();let joins=0;p.on('request',r=>{if(r.url().includes('/api/foundation/les/join'))joins++;});
 await p.goto(F.srv.base+schermen.leren+'#les='+les.lescode);await p.locator('#dlgLeerling').waitFor({state:'visible'});assert.equal(new URL(p.url()).hash,'');assert.equal(await p.locator('#lCode').inputValue(),les.lescode);assert.equal(joins,0);await dialoog(p,'foundation-lesmeedoen');
 await p.locator('#lJoin').click();await p.waitForURL('**/schrift.html?code=*');assert.equal(joins,1);
 }finally{await kind.close();}
});
test('Lokale budgetten en belangstelling blijven bij het gekozen gezinsprofiel',{skip,timeout:60000},async()=>{
 const ctx=await context(F.browser,F.ouder);try{
 const key='rtf_geld_later_budget_v1_'+F.sessie.code+'_'+F.sessie.profiel.id;
 const interesse='rtf-meedoen-interesse-v1_'+F.sessie.code+'_'+F.sessie.profiel.id;
 await ctx.addInitScript(({key,interesse})=>{
  localStorage.setItem(key,JSON.stringify({binnen:999,bewaren:100,uitgeven:200}));
  localStorage.setItem(interesse,JSON.stringify(['Ander profiel']));
  localStorage.setItem('rtf_geld_later_budget_v1',JSON.stringify({binnen:777}));
 },{key,interesse});
 const p=await ctx.newPage();await land(p,'geld-later',F.srv.base);await openActie(p,'Mijn geldzaken voorbereiden');assert.equal(await p.locator('#glBinnen').inputValue(),'');
 await p.locator('#glBinnen').fill('50');await openActie(p,'Maak mijn overzicht');assert.equal(await p.evaluate(k=>JSON.parse(localStorage.getItem(k)).binnen,key),999);
 await land(p,'meedoen-ontdekken',F.srv.base);await p.locator('#moSteden [data-mo-stad="'+F.stad.id+'"]').click();await p.locator('#moVandaagLijst [data-mo-activiteit]').first().click();await openActie(p,'Belangstelling bewaren');
 assert.deepEqual(await p.evaluate(k=>JSON.parse(localStorage.getItem(k)),interesse),['Ander profiel']);
 const eigen='rtf-meedoen-interesse-v1_'+F.ouder.code+'_'+F.ouder.profiel.id;assert.equal(await p.evaluate(k=>JSON.parse(localStorage.getItem(k)).length,eigen),1);
 }finally{await ctx.close();}
});
