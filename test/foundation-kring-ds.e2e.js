/* Contacten en Sociëteit delen de DS-shell; uitnodigen en verzenden blijven bij hun bron. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {inrichting}=require('./lib/foundation-route-browser');
const {context,post,klikAntwoord}=require('./lib/foundation-kind-browser');
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const {alleenDs,geenOverloop,beeld,nativeModalTab}=require('./lib/ds-toets');
const {letOpFouten}=require('./helper');
const f=inrichting(test),routes={vrienden:'/apps/foundation/vrienden.html',societeit:'/apps/foundation/societeit.html'};
async function bezoek(naam,sessie,werk){const c=await context(f.browser,sessie);try{const p=await c.newPage(),fouten=[];letOpFouten(p,fouten);p.on('dialog',d=>d.accept());await p.goto(f.srv.base+routes[naam]);await p.locator('.ds-edge__balk').waitFor({state:'attached'});try{await alleenDs(p);await werk(p);assert.deepEqual(fouten,[]);}catch(e){await beeld(p,'foundation-kring-fout-'+naam);throw e;}}finally{await c.close();}}
async function maten(p,naam){await weergaven(p,'foundation-kring-'+naam);await p.setViewportSize({width:390,height:900});await p.evaluate(()=>document.documentElement.style.fontSize='32px');await geenOverloop(p);await p.evaluate(()=>document.documentElement.style.fontSize='');}
async function jong(naam){const g=await post(f.srv.base,'/api/foundation/gezin/maak',{gezinsnaam:'Kring '+naam,naam:'Ouder '+naam,pin:'1234'});const k=await post(f.srv.base,'/api/foundation/gezin/profiel/maak',{code:g.code,token:g.token,naam,rol:'gezinslid',groep:'jong'});const s=await post(f.srv.base,'/api/foundation/gezin/profiel/kies',{gezinscode:g.gezinscode,profielId:k.profiel.id});return {...s,code:g.code};}
const sociaal=(s,pad,b={})=>post(f.srv.base,'/api/rtf/social/'+pad,{code:s.code,token:s.token,...b});
test('Contacten: beschermde leerling krijgt geen zoekactie of eigen pin in Edge',{skip:f.skip,timeout:90000},()=>bezoek('vrienden',f.sessie,async p=>{
 await p.getByRole('navigation',{name:'Delen van deze app'}).getByRole('button',{name:'Toevoegen',exact:true}).click();await p.locator('#beschermdBlok').waitFor();assert.equal(await p.locator('#zoekBlok').isVisible(),false);assert.equal(await p.locator('#mijnpin').isVisible(),false);
 assert.equal(await p.locator('[data-ds-actie="Contact zoeken"]').isVisible(),false);await maten(p,'beschermd');
}));
test('Contacten: Edge bereidt zoeken voor, expliciet verzoek, gesprek en teruglezen',{skip:f.skip,timeout:120000},async()=>{
 const ander=await jong('Contactproef');const gegevens=await sociaal(ander,'connections');
 await bezoek('vrienden',f.ouder,async p=>{
  await p.locator('#mijnpin').waitFor();await maten(p,'ouder');let verzonden=0;p.on('request',r=>{if(/social\/(connect|dm\/send|call)$/.test(r.url()))verzonden++;});
  await p.getByRole('navigation',{name:'Delen van deze app'}).getByRole('button',{name:'Toevoegen',exact:true}).click();await openActie(p,'Contact zoeken');assert.equal(await p.locator('#zoek').evaluate(e=>e===document.activeElement),true);assert.equal(verzonden,0);
  await p.locator('#zoek').fill(gegevens.codename);await klikAntwoord(p,'#zoekBtn','/api/rtf/social/find');await p.locator('[data-vz]').waitFor();await beeld(p,'foundation-kring-zoekresultaat');
  await klikAntwoord(p,'[data-vz]','/api/rtf/social/connect');const verzoek=(await sociaal(ander,'connections')).requests.find(r=>r.codename);assert.ok(verzoek);await sociaal(ander,'respond',{key:verzoek.key,action:'accept'});
  await p.reload();await p.getByRole('navigation',{name:'Delen van deze app'}).getByRole('button',{name:'Mijn vrienden',exact:true}).click();await p.locator('#vrienden').getByRole('button',{name:'Chat',exact:true}).last().click();await p.locator('#chatOv.open').waitFor();
  for(const w of [390,820,1440]){await p.setViewportSize({width:w,height:900});for(const m of ['licht','donker','bordeaux']){await p.evaluate(m=>RTGDs.weergave.zet(m),m);await geenOverloop(p);}await beeld(p,'foundation-kring-gesprek-'+w);}
  await p.locator('#chatIn').fill('Tot bij de speeltafel.');await klikAntwoord(p,'#chatSend','/api/rtf/social/dm/send');assert.match(await p.locator('#chatMsgs').textContent(),/Tot bij de speeltafel/);
  await p.locator('#chatX').click();await p.reload();await p.getByRole('navigation',{name:'Delen van deze app'}).getByRole('button',{name:'Mijn vrienden',exact:true}).click();await p.locator('#vrienden').getByRole('button',{name:'Chat',exact:true}).last().click();await p.waitForFunction(()=>document.querySelector('#chatMsgs').textContent.includes('Tot bij de speeltafel'));
  assert.ok((await sociaal(ander,'dm',{withKey:verzoek.key})).messages.some(m=>m.text==='Tot bij de speeltafel.'));
  for(let i=0;i<8;i++) await nativeModalTab(p,p.locator('#chatOv'));
  await p.keyboard.press('Escape');assert.equal(await p.locator('#chatOv').isVisible(),false);
  await p.route('**/api/rtf/social/dm',r=>r.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Niet beschikbaar'})}));
  await p.locator('#vrienden').getByRole('button',{name:'Chat',exact:true}).last().click();await p.waitForFunction(()=>document.querySelector('#chatMsgs').textContent.includes('konden niet worden geladen'));assert.ok(!(await p.locator('#chatMsgs').textContent()).includes('Tot bij de speeltafel'));
  await p.keyboard.press('Escape');
 });
});
test('Contacten: zoekstoring toont een bruikbare melding, geen oude resultaten',{skip:f.skip,timeout:60000},()=>bezoek('vrienden',f.ouder,async p=>{
 await p.getByRole('navigation',{name:'Delen van deze app'}).getByRole('button',{name:'Toevoegen',exact:true}).click();await p.locator('#zoekBlok').waitFor();await p.route('**/api/rtf/social/find',r=>r.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Niet beschikbaar'})}));
 await p.locator('#zoek').fill('Voorbeeld');await p.locator('#zoekBtn').click();await p.waitForFunction(()=>document.querySelector('#zoekRes').textContent.includes('Zoeken lukt nu niet'));
 assert.equal(await p.locator('#zoekRes button').count(),0);await geenOverloop(p);
}));
test('Sociëteit: drie voorbereidingen, bronkeuze en verwijderbare codenaam zonder uitnodiging',{skip:f.skip,timeout:120000},async()=>{
 const s=await jong('Voorbereider');await bezoek('societeit',s,async p=>{
  await maten(p,'societeit');let verzonden=0;p.on('request',r=>{if(r.url().endsWith('/spel/nieuw'))verzonden++;});
  for(const label of ['Quizduel','Schatduel','Rangschikduel']){
   await openActie(p,label+' voorbereiden');await p.locator('#sKies').waitFor();await p.waitForFunction(()=>!document.querySelector('#kiesLijst').textContent.includes('Even laden'));
   assert.equal(await p.locator('#kiesStart').isDisabled(),true);await maten(p,label+'-voorbereiding');
   if(label==='Quizduel'){await p.locator('#bronRij').getByRole('button',{name:'Schoolvragen'}).click();await p.locator('#stofKeuze').waitFor();assert.equal(await p.locator('#bronRij [aria-pressed="true"]').textContent(),'Schoolvragen');}
   await p.locator('#cnVeld').fill('Voorbeeld Persoon');await p.locator('#cnVoeg').click();assert.equal(await p.locator('#kiesStart').isDisabled(),false);
   await p.getByRole('button',{name:'Voorbeeld Persoon verwijderen'}).focus();await p.keyboard.press('Enter');assert.equal(await p.locator('#kiesStart').isDisabled(),true);
   await openActie(p,'Terug naar de spelkeuze');
  }
  assert.equal(verzonden,0);
 });
});
test('Sociëteit: drie echte duels met expliciete uitnodiging, aanname en resultaat',{skip:f.skip,timeout:120000},async()=>{
 const a=await jong('Duellist A'),b=await jong('Duellist B'),ca=await context(f.browser,a),cb=await context(f.browser,b),fouten=[];
 try{const p=await ca.newPage(),q=await cb.newPage();letOpFouten(p,fouten);letOpFouten(q,fouten);
 for(const [label,scherm] of [['Quizduel','#sQuiz'],['Schatduel','#sSchat'],['Rangschikduel','#sOrde']]){
  await p.goto(f.srv.base+routes.societeit);await openActie(p,label+' voorbereiden');await p.locator('#cnVeld').fill(b.profiel.codenaam);await p.locator('#cnVoeg').click();
  const r=await klikAntwoord(p,'#kiesStart','/api/rtf/spel/nieuw');await p.locator('#sWacht').waitFor();await maten(p,label+'-wachten');
  await q.goto(f.srv.base+routes.societeit);await klikAntwoord(q,'#uitnodigingen button','/api/rtf/spel/antwoord');await p.locator(scherm).waitFor();await q.locator(scherm).waitFor();await maten(p,label+'-spelen');
  await klikAntwoord(q,'#terugMenu','/api/rtf/spel/opgeven');await p.locator('#sUitslag').waitFor();assert.match(await p.locator('#uitslagSub').textContent(),/Niets wordt bewaard/);
  const st=await post(f.srv.base,'/api/rtf/spel/staat',{code:a.code,token:a.token,id:r.body.id});assert.equal(st.potje.status,'klaar');await beeld(p,'foundation-kring-'+label+'-uitslag');
 }
 assert.deepEqual(fouten,[]);
 }finally{await ca.close();await cb.close();}
});

test('Contacten: fotostudio opent lokaal, Escape sluit zonder publicatie',{skip:f.skip,timeout:60000},()=>bezoek('vrienden',f.ouder,async p=>{
 await p.getByRole('navigation',{name:'Delen van deze app'}).getByRole('button',{name:'Verhalen',exact:true}).click();
 await p.getByRole('button',{name:'Jouw verhaal',exact:true}).waitFor();let verzonden=0;p.on('request',r=>{if(/social\/(story|snap)\/send$/.test(r.url()))verzonden++;});
 const bestand=p.waitForEvent('filechooser');await p.getByRole('button',{name:'Jouw verhaal',exact:true}).focus();await p.keyboard.press('Enter');
 await (await bestand).setFiles({name:'proef.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jf5kAAAAASUVORK5CYII=','base64')});
 await p.locator('#studioOv.open').waitFor();await p.locator('#stTekst').fill('Mijn proefbeeld');
 for(const width of [390,820,1440]){await p.setViewportSize({width,height:900});for(const mode of ['licht','donker','bordeaux']){await p.evaluate(m=>RTGDs.weergave.zet(m),mode);await geenOverloop(p);const kleuren=await p.locator('#studioOv .ovkaart').evaluate(el=>{const proef=document.createElement('span');proef.style.background='var(--ds-grond)';el.append(proef);const grond=getComputedStyle(proef).backgroundColor;proef.remove();return {grond,vlak:getComputedStyle(el).backgroundColor,tekst:getComputedStyle(el.querySelector('#studioTitel')).color};});assert.equal(kleuren.vlak,kleuren.grond);assert.notEqual(kleuren.tekst,kleuren.vlak);await beeld(p,'foundation-kring-studio-'+width+'-'+mode);}}
 await p.keyboard.press('Escape');assert.equal(await p.locator('#studioOv').isVisible(),false);assert.equal(verzonden,0);
}));
