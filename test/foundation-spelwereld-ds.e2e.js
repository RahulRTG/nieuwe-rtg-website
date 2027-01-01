/* Spelkeuze en lokale oefening op DS; uitdagen blijft een expliciete domeinactie. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {inrichting}=require('./lib/foundation-route-browser');
const {context,post,klikAntwoord}=require('./lib/foundation-kind-browser');
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const {alleenDs,geenOverloop,beeld}=require('./lib/ds-toets');
const {letOpFouten,kantoorAlsPersoon}=require('./helper');
const f=inrichting(test),routes={speeltuin:'/apps/foundation/speeltuin.html',speelhal:'/apps/foundation/speelhal.html',arena:'/apps/foundation/arena.html'};
async function bezoek(naam,werk,aanmelden=true){
 const c=await context(f.browser,f.sessie);if(!aanmelden)await c.addInitScript(()=>localStorage.removeItem('rtf_sessie'));
 try{const p=await c.newPage(),fouten=[];letOpFouten(p,fouten);await p.goto(f.srv.base+routes[naam]);await p.locator('.ds-edge__balk').waitFor({state:'attached'});await alleenDs(p);await werk(p);assert.deepEqual(fouten,[]);}finally{await c.close();}
}
async function maten(p,naam){await weergaven(p,'foundation-spelwereld-'+naam);await p.setViewportSize({width:390,height:900});await p.evaluate(()=>document.documentElement.style.fontSize='32px');await geenOverloop(p);await p.evaluate(()=>document.documentElement.style.fontSize='');}
async function terug(p){await openActie(p,'Terug naar de spelkeuze');await p.locator('#menu:not(.weg)').waitFor();}
for(const naam of ['speeltuin','speelhal'])test(naam+': alle spelvormen, Edge, vrije canvasruimte en lokale herstart',{skip:f.skip,timeout:120000},()=>bezoek(naam,async p=>{
 await p.locator('[data-spel]').first().waitFor();await maten(p,naam+'-keuze');let opgeslagen=0;
 p.on('request',r=>{if(/\/api\/.*(?:score|progress|prestatie|ranglijst|spel\/nieuw)/.test(r.url()))opgeslagen++;});
 const spellen=await p.locator('[data-spel]').evaluateAll(es=>es.map(e=>({id:e.dataset.spel,label:e.getAttribute('data-ds-actie')})));
 assert.equal(spellen.length,naam==='speeltuin'?6:7);
 for(const spel of spellen){
  await openActie(p,spel.label);await p.locator('#bovenrij').waitFor();assert.equal(await p.locator('#menu').isVisible(),false);assert.equal(await p.locator('#terugMenu').evaluate(e=>e===document.activeElement),true);
  assert.ok((await p.locator('#opdracht').textContent()).trim());
  const canvas=await p.locator('#doek').boundingBox();assert.ok(canvas.height>300&&canvas.width===390);assert.ok(canvas.y+canvas.height<=800,'onderrand vrij voor Edge');
  await p.locator('#doek').click({position:{x:190,y:300}});await geenOverloop(p);await beeld(p,'foundation-spelwereld-'+naam+'-'+spel.id);
  if(spel.id==='kwast'){
   assert.equal(await p.locator('#kwastrij').isVisible(),true);await p.mouse.move(90,250);await p.mouse.down();await p.mouse.move(240,370,{steps:8});await p.mouse.up();
   const voor=await p.locator('#doek').evaluate(e=>e.toDataURL());await p.locator('#nieuwVel').click();const na=await p.locator('#doek').evaluate(e=>e.toDataURL());assert.notEqual(voor,na);
  }
  await terug(p);assert.equal(await p.locator('[data-spel="'+spel.id+'"]').evaluate(e=>e===document.activeElement),true);
 }
 assert.equal(opgeslagen,0);await p.reload();await p.locator('#menu:not(.weg)').waitFor();assert.equal(await p.locator('#bovenrij').isVisible(),false);
}));
test('Arena: Sprint solo volledig uitspelen, geen opslag en opnieuw beginnen',{skip:f.skip,timeout:90000},()=>bezoek('arena',async p=>{
 await p.locator('[data-start]').first().waitFor();await maten(p,'arena-keuze');let mutaties=0;p.on('request',r=>{if(/\/spel\/(nieuw|zet|opgeven)$/.test(r.url()))mutaties++;});
 await openActie(p,'Sprint solo oefenen');await p.locator('#sFlits').waitFor();await maten(p,'arena-sprint');
 for(let i=0;i<10;i++){
  const [a,op,b]=(await p.locator('#flitsSom').textContent()).split(' '),x=Number(a),y=Number(b);const antwoord=op==='+'?x+y:op==='-'?x-y:op==='x'?x*y:x/y;
  for(const cijfer of String(antwoord))await p.locator('[data-t="'+cijfer+'"]').click();await p.locator('[data-t="ok"]').click();
 }
 await p.locator('#sUitslag').waitFor();assert.match(await p.locator('#uitslagSub').textContent(),/10 van de 10 goed.*niets wordt bewaard/);await maten(p,'arena-uitslag');assert.equal(mutaties,0);
 await openActie(p,'Terug naar de spelkeuze');await p.reload();await openActie(p,'Sprint solo oefenen');assert.match(await p.locator('#flitsNr').textContent(),/Som 1 van 10 · 0 goed/);
}));
test('Arena: drie duelvoorbereidingen sturen niets en tonen beschikbare kring',{skip:f.skip,timeout:90000},()=>bezoek('arena',async p=>{
 await p.locator('[data-start]').first().waitFor();let verzonden=0;p.on('request',r=>{if(r.url().endsWith('/spel/nieuw'))verzonden++;});
 for(const label of ['Flitsduel voorbereiden','Reactieduel voorbereiden','Geheugenduel voorbereiden']){
  await openActie(p,label);await p.waitForFunction(()=>!document.querySelector('#kiesLijst').textContent.includes('Even laden'));
  assert.equal(await p.locator('#kiesStart').isDisabled(),true);assert.match(await p.locator('#kiesLijst').textContent(),/Nog niemand/);await maten(p,label.split(' ')[0]);
  await openActie(p,'Terug naar de spelkeuze');
 }
 assert.equal(verzonden,0);
}));
test('Arena: reactietimer kan na stoppen geen oud resultaat openen',{skip:f.skip,timeout:90000},()=>bezoek('arena',async p=>{
 await p.locator('[data-start]').first().waitFor();await openActie(p,'Reflex solo oefenen');await p.clock.install();
 for(let i=0;i<5;i++){await p.locator('#licht').focus();await p.keyboard.press('Enter');await p.keyboard.press('Enter');if(i<4)await p.clock.fastForward(800);}
 await p.locator('#terugMenu').click();await p.clock.fastForward(5000);assert.equal(await p.locator('#sMenu').isVisible(),true);assert.equal(await p.locator('#sUitslag').isVisible(),false);
 await p.clock.resume();await maten(p,'arena-na-stop');
}));
test('Arena: zonder gezinssessie blijft de bestaande toegangsdeur staan',{skip:f.skip,timeout:60000},()=>bezoek('arena',async p=>{
 await p.waitForFunction(()=>!document.querySelector('[data-start]'));assert.match(await p.locator('#main').textContent(),/gezin|profiel/i);assert.equal(await p.locator('#kiesStart').count(),0);await maten(p,'arena-geen-sessie');
},false));

// Twee echte testgezinnen in een bevestigde klas; geen positieve API-stubs.
async function duo(){
 const basis=f.srv.base,maak=(pad,b)=>post(basis,'/api/foundation'+pad,b);
 const leden=[];
 for(const naam of ['Mila','Noor']){
  const g=await maak('/gezin/maak',{gezinsnaam:'Spelproef '+naam,naam:'Ouder '+naam,pin:'1234'});
  const k=await maak('/gezin/profiel/maak',{code:g.code,token:g.token,naam,rol:'kind',groep:'tiener'});
  const s=await maak('/gezin/profiel/kies',{gezinscode:g.gezinscode,profielId:k.profiel.id});
  leden.push({...s,code:g.code,ouder:g.token,profielId:k.profiel.id});
 }
 const school=await maak('/school/school/maak',{naam:'Spelproefschool',plaats:'Duinwijk'}),kantoor=await kantoorAlsPersoon(basis);
 await post(basis,'/api/office/school/decide',{code:school.schoolCode,action:'goedkeuren'},kantoor);
 const docent=await maak('/school/personeel/aanmeld',{schoolCode:school.schoolCode,naam:'Begeleider proef',rol:'leraar'});
 await maak('/school/personeel/besluit',{schoolCode:school.schoolCode,beheerToken:school.beheerToken,personeelId:docent.personeelId,akkoord:true});
 const klas=await maak('/school/leraar/klas/maak',{schoolCode:school.schoolCode,personeelToken:docent.personeelToken,naam:'Klas 3'});
 for(const s of leden){await maak('/school/koppel',{code:s.code,token:s.ouder,klasCode:klas.code,profielId:s.profielId});await maak('/school/uitnodiging/antwoord',{code:s.code,token:s.token,klasCode:klas.code,akkoord:true});}
 return leden;
}
test('Arena: drie echte duels, expliciet uitnodigen en aannemen, codenaam en domeinuitslag',{skip:f.skip,timeout:120000},async()=>{
 const [a,b]=await duo(),ca=await context(f.browser,a),cb=await context(f.browser,b),fouten=[];
 try{
  const p=await ca.newPage(),q=await cb.newPage();letOpFouten(p,fouten);letOpFouten(q,fouten);
  for(const [label,scherm] of [['Flitsduel','#sFlits'],['Reactieduel','#sReactie'],['Geheugenduel','#sGeheugen']]){
   await p.goto(f.srv.base+routes.arena);await openActie(p,label+' voorbereiden');await p.locator('.persoon').waitFor();
   assert.equal(await p.locator('.persoon').count(),1);assert.ok(!(await p.locator('#kiesLijst').textContent()).includes('Noor'));
   await p.locator('.persoon').focus();await p.keyboard.press('Enter');assert.equal(await p.locator('.persoon').getAttribute('aria-pressed'),'true');
   await beeld(p,'foundation-spelwereld-'+label+'-selectie');
   const r=await klikAntwoord(p,'#kiesStart','/api/rtf/spel/nieuw');await p.locator('#sWacht').waitFor();await maten(p,label+'-wachten');
   await q.goto(f.srv.base+routes.arena);await q.locator('#uitnodigingen button').waitFor();await klikAntwoord(q,'#uitnodigingen button','/api/rtf/spel/antwoord');
   await p.locator(scherm).waitFor();await q.locator(scherm).waitFor();await maten(p,label+'-duel');
   if(scherm==='#sGeheugen')assert.ok((await p.locator('.pad').first().boundingBox()).height>=100,'geheugenvakken behouden een ruim tikvlak');
   await klikAntwoord(q,'#terugMenu','/api/rtf/spel/opgeven');await p.locator('#sUitslag').waitFor();
   const staat=await post(f.srv.base,'/api/rtf/spel/staat',{code:a.code,token:a.token,id:r.body.id});assert.equal(staat.potje.status,'klaar');
   assert.match(await p.locator('#uitslagSub').textContent(),/Niets wordt bewaard/);await beeld(p,'foundation-spelwereld-'+label+'-resultaat');
  }
  assert.deepEqual(fouten,[]);
 }finally{await ca.close();await cb.close();}
});
