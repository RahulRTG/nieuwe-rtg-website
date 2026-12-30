/* /apps/foundation/school.html: gezin, leerling, personeel, directie en gesprek. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {startServer,stop,laadPlaywright,browserOpties,geenBrowser,letOpFouten}=require('./helper');
const {post,context}=require('./lib/foundation-kind-browser');
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const {alleenDs,geenOverloop,beeld,nativeModalTab}=require('./lib/ds-toets');
const pw=laadPlaywright(),skip=geenBrowser(pw);let srv,tmp,browser,sch,leraar,kl,ouder,kind;
const api=(p,b)=>post(srv.base,'/api/foundation'+p,b);
test.before(async()=>{
 if(skip)return;tmp=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-school-ds-'));
 srv=await startServer({env:{RTG_DATA_DIR:tmp,SMTP_URL:'',RTG_DEMO:'1',RTG_EXTERNE_AI_UIT:'1',RTG_AI_UIT:'1',LOCAL_AI_URL:''}});
 sch=await api('/school/school/maak',{naam:'De Leerplaats',plaats:'Delft'});
 const office=await post(srv.base,'/api/office/login',{code:'RTG-OFFICE'});
 await post(srv.base,'/api/office/school/decide',{code:sch.schoolCode,action:'goedkeuren'},office.token);
 leraar=await api('/school/personeel/aanmeld',{schoolCode:sch.schoolCode,naam:'Meester Bram',rol:'leraar'});
 await api('/school/personeel/besluit',{schoolCode:sch.schoolCode,beheerToken:sch.beheerToken,personeelId:leraar.personeelId,akkoord:true});
 kl=await api('/school/leraar/klas/maak',{schoolCode:sch.schoolCode,personeelToken:leraar.personeelToken,naam:'Klas 3A',fase:'po-g3'});
 const g=await api('/gezin/maak',{gezinsnaam:'Schoolproef',naam:'Ouder',pin:'1234'});
 const k=await api('/gezin/profiel/maak',{code:g.code,token:g.token,naam:'Leerling',rol:'kind',groep:'tiener',geboortedatum:'2011-08-20'});
 const t=await api('/gezin/profiel/kies',{gezinscode:g.gezinscode,profielId:k.profiel.id});
 ouder={code:g.code,token:g.token,profiel:{naam:'Ouder',beheerder:true}};
 kind={code:g.code,token:t.token,profiel:{...k.profiel,beheerder:false}};
 await api('/school/koppel',{...ouder,klasCode:kl.code,profielId:k.profiel.id});
 await api('/school/uitnodiging/antwoord',{...kind,klasCode:kl.code,akkoord:true});
 await api('/school/huiswerk/maak',{klasCode:kl.code,leraarToken:leraar.personeelToken,titel:'Lees hoofdstuk vier',vak:'Taal',deadline:new Date(Date.now()+86400000).toISOString().slice(0,10)});
 browser=await pw.chromium.launch(browserOpties(pw));
});
test.after(async()=>{if(browser)await browser.close();if(srv)await stop(srv.child);if(tmp)fs.rmSync(tmp,{recursive:true,force:true});});
async function open(s=kind){const ctx=await context(browser,s),p=await ctx.newPage(),fouten=[];letOpFouten(p,fouten);await p.goto(srv.base+'/apps/foundation/school.html');await p.locator('#schoolLijst .kaart').first().waitFor();return {ctx,p,fouten};}
async function antwoord(p,pad,werk){const wacht=p.waitForResponse(r=>r.url().endsWith(pad)&&r.request().method()==='POST');await werk();const r=await wacht;assert.equal(r.status(),200);return r.json();}
async function login(p,token){await openActie(p,'Leraaromgeving');await openActie(p,'Schooltoegang voorbereiden');assert.equal(await p.locator('#inCode').evaluate(e=>e===document.activeElement),true);await p.locator('#inCode').fill(sch.schoolCode);await p.locator('#inToken').fill(token);await p.locator('#inDoe').click();await p.locator('#lrOverzicht').waitFor();}

test('School DS: leerlingoverzicht, Edge bereidt aansluiting voor en huiswerk blijft expliciet',{skip,timeout:120000},async()=>{
 const {ctx,p,fouten}=await open();let writes=0;p.on('request',r=>{if(/\/school\/(koppel|huiswerk\/af)$/.test(new URL(r.url()).pathname))writes++;});
 try{
  await alleenDs(p);assert.match(await p.locator('#schoolLijst').innerText(),/Lees hoofdstuk vier/);
  await openActie(p,'Klasaansluiting voorbereiden');assert.equal(await p.locator('#kopCode').evaluate(e=>e===document.activeElement),true);assert.equal(writes,0);
  assert.equal(await p.getByRole('button',{name:'Privé met de leraar',exact:true}).count(),0);
  await weergaven(p,'school-leerling');
  await antwoord(p,'/api/foundation/school/huiswerk/af',()=>p.locator('#schoolLijst .rij').filter({hasText:'Lees hoofdstuk vier'}).getByRole('button').click());
  await p.locator('#schoolLijst .rij.af').waitFor();await p.reload();await p.locator('#schoolLijst .rij.af').waitFor();assert.equal(writes,1);assert.deepEqual(fouten,[]);
 }finally{await ctx.close();}
});
test('School DS: gesprek is native, Edge verstuurt niets en de leraar leest de expliciete reactie',{skip,timeout:120000},async()=>{
 const {ctx,p,fouten}=await open();let writes=0;p.on('request',r=>{if(r.url().endsWith('/school/bericht/gezin')&&r.postDataJSON()?.tekst)writes++;});
 try{
  await openActie(p,'Bericht voorbereiden · Klas 3A');await p.locator('#chatOv[open]').waitFor();await nativeModalTab(p,p.locator('#chatOv'));assert.equal(writes,0);
  for(const mode of ['licht','donker','bordeaux']){await p.evaluate(m=>RTGDs.weergave.zet(m),mode);await geenOverloop(p);await beeld(p,'school-gesprek-'+mode);}
  await p.locator('#chatIn').fill('Ik heb een vraag over hoofdstuk vier.');await antwoord(p,'/api/foundation/school/bericht/gezin',()=>p.locator('#chatStuur').click());assert.equal(writes,1);
  assert.match(await p.locator('#chatLijst').innerText(),/hoofdstuk vier/);await p.keyboard.press('Escape');assert.equal(await p.locator('#chatOv').evaluate(e=>e.open),false);
  const d=await api('/school/klas',{klasCode:kl.code,leraarToken:leraar.personeelToken});
  const b=await api('/school/bericht/leraar',{klasCode:kl.code,leraarToken:leraar.personeelToken,leerling:d.leerlingen[0].sleutel,kanaal:'gezin',tekst:''});assert.ok(b.berichten.some(b=>b.tekst.includes('hoofdstuk vier')));
  await p.route('**/api/foundation/school/bericht/gezin',r=>r.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'tijdelijk niet beschikbaar'})}));
  await openActie(p,'Bericht voorbereiden · Klas 3A');await p.getByText('Het gesprek kon niet worden geladen.',{exact:true}).waitFor();assert.doesNotMatch(await p.locator('#chatLijst').innerText(),/hoofdstuk vier/);assert.equal(writes,1);assert.deepEqual(fouten,[]);
 }finally{await ctx.close();}
});
test('School DS: ouderkeuze, private draad en drie weergaven op mobiel, tablet en desktop',{skip,timeout:120000},async()=>{
 const {ctx,p,fouten}=await open(ouder);try{
  await p.locator('#kopKind option').first().waitFor({state:'attached'});assert.match(await p.locator('#kopKind').innerText(),/Leerling/);
  await weergaven(p,'school-ouder');await p.getByRole('button',{name:'Privé met de leraar',exact:true}).click();await p.locator('#chatOv[open]').waitFor();assert.match(await p.locator('#chatTitel').innerText(),/Privé/);await p.locator('#chatX').click();assert.deepEqual(fouten,[]);
 }finally{await ctx.close();}
});
test('School DS: leraar maakt een klas en huiswerk vanuit voorbereide formulieren; directie leest dezelfde klas',{skip,timeout:120000},async()=>{
 const {ctx,p,fouten}=await open();let writes=0;p.on('request',r=>{if(/\/school\/(leraar\/klas\/maak|huiswerk\/maak)$/.test(new URL(r.url()).pathname))writes++;});
 p.on('dialog',d=>d.accept());
 try{
  await login(p,leraar.personeelToken);await openActie(p,'Nieuwe klas voorbereiden');assert.equal(writes,0);await p.getByLabel('Naam van de klas',{exact:true}).fill('Klas 4B');await p.getByLabel('Niveau van de klas, per schoolsoort geordend').selectOption('po-g4');
  await antwoord(p,'/api/foundation/school/leraar/klas/maak',()=>p.getByRole('button',{name:'Maak de klas',exact:true}).click());await p.locator('#lrOverzicht .kaart').filter({hasText:'Klas 4B'}).waitFor();assert.equal(writes,1);
  await weergaven(p,'school-leraar');await p.locator('#lrOverzicht .kaart').filter({hasText:'Klas 3A'}).getByRole('button',{name:'Open klas'}).click();await p.locator('#hwTitel').waitFor();
  await openActie(p,'Huiswerk voorbereiden');assert.equal(await p.locator('#hwTitel').evaluate(e=>e===document.activeElement),true);assert.equal(writes,1);
  await p.locator('#hwTitel').fill('Samen een tekst lezen');await p.locator('#hwVak').fill('Taal');await antwoord(p,'/api/foundation/school/huiswerk/maak',()=>p.getByRole('button',{name:'Opgeven',exact:true}).click());await p.locator('#lrDash .rij').filter({hasText:'Samen een tekst lezen'}).waitFor();assert.equal(writes,2);
  await weergaven(p,'school-klas');assert.deepEqual(fouten,[]);
 }finally{await ctx.close();}
 const tweede=await open(ouder);try{await login(tweede.p,sch.beheerToken);await tweede.p.getByText(/Klas 4B ·/).waitFor();await weergaven(tweede.p,'school-directie');assert.deepEqual(tweede.fouten,[]);}finally{await tweede.ctx.close();}
});
test('School DS: fout bij ophalen toont geen oude klas of misleidende telling',{skip,timeout:90000},async()=>{
 const {ctx,p,fouten}=await open();try{
  await p.route('**/api/foundation/school/mijn',r=>r.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'De schoolgegevens zijn tijdelijk niet beschikbaar.'})}));
  await p.reload();await p.locator('#schoolLijst [role="status"]').waitFor();assert.equal(await p.locator('#schoolKerncijfers').isVisible(),false);assert.equal(await p.locator('#koppelBlok').isVisible(),false);assert.doesNotMatch(await p.locator('#schoolLijst').innerText(),/Klas 3A/);await weergaven(p,'school-storing');assert.deepEqual(fouten,[]);
 }finally{await ctx.close();}
});
test('School DS: verloren antwoord na berichtopslag blijft onzeker en heropenen leest één opgeslagen bericht',{skip,timeout:90000},async()=>{
 const {ctx,p,fouten}=await open();let writes=0;p.on('request',r=>{if(r.url().endsWith('/school/bericht/gezin')&&r.postDataJSON()?.tekst)writes++;});
 try{
  await openActie(p,'Bericht voorbereiden · Klas 3A');await p.locator('#chatOv[open]').waitFor();
  await p.route('**/api/foundation/school/bericht/gezin',async r=>{if(!r.request().postDataJSON()?.tekst)return r.continue();const antwoord=await r.fetch();assert.equal(antwoord.status(),200);await r.abort('failed');});
  const tekst='Mijn opgeslagen vraag met verloren antwoord.';await p.locator('#chatIn').fill(tekst);await p.locator('#chatStuur').click();
  await p.getByText('Verzending niet bevestigd. Controleer het gesprek voordat je opnieuw verstuurt.',{exact:true}).waitFor();assert.equal(await p.locator('#chatIn').inputValue(),tekst);assert.equal(writes,1);
  await p.unroute('**/api/foundation/school/bericht/gezin');await p.close();
  const her=await ctx.newPage();letOpFouten(her,fouten);await her.goto(srv.base+'/apps/foundation/school.html');await her.locator('#schoolLijst .kaart').first().waitFor();await openActie(her,'Bericht voorbereiden · Klas 3A');await her.locator('#chatLijst .bub').filter({hasText:tekst}).waitFor();assert.equal(await her.locator('#chatLijst .bub').filter({hasText:tekst}).count(),1);
  const opgeslagen=await api('/school/bericht/gezin',{...kind,klasCode:kl.code,profielId:kind.profiel.id,kanaal:'gezin',tekst:''});assert.equal(opgeslagen.berichten.filter(b=>b.tekst===tekst).length,1);assert.deepEqual(fouten,[]);
 }finally{await ctx.close();}
});
