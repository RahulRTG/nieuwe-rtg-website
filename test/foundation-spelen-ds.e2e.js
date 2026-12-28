/* Spelen blijft lokaal: geen ranglijst of blijvende prestatie, wel toetsenbord en Edge. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {inrichting}=require('./lib/foundation-route-browser');
const {context}=require('./lib/foundation-kind-browser');
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const {alleenDs,geenOverloop,beeld}=require('./lib/ds-toets');
const {letOpFouten}=require('./helper');
const f=inrichting(test);
const routes={memorie:'/apps/foundation/memorie.html',tellen:'/apps/foundation/tellen.html',kleuren:'/apps/foundation/kleuren.html'};
async function bezoek(naam,werk){const ctx=await context(f.browser,f.sessie),fouten=[];try{const p=await ctx.newPage();letOpFouten(p,fouten);await p.goto(f.srv.base+routes[naam]);await p.locator('.ds-edge__balk').waitFor({state:'attached'});await p.locator('#opnieuw').waitFor();await alleenDs(p);await werk(p);assert.deepEqual(fouten,[]);}finally{await ctx.close();}}
async function maten(p,naam){await weergaven(p,'foundation-'+naam);await p.setViewportSize({width:390,height:900});await p.locator('#opnieuw').scrollIntoViewIfNeeded();await beeld(p,'foundation-'+naam+'-spel');await p.evaluate(()=>document.documentElement.style.fontSize='32px');await geenOverloop(p);await p.evaluate(()=>document.documentElement.style.fontSize='');}
const kaarten=p=>p.locator('#bord .kaartje');
test('Memorie DS: samen spelen, focus, alle paren en oude timer na herstart',{skip:f.skip,timeout:90000},async()=>bezoek('memorie',async p=>{
 await p.clock.install();await p.locator('[data-s="2"]').click();assert.equal(await p.locator('[data-s="2"]').getAttribute('aria-pressed'),'true');
 // Ontdek zichtbare kaartnamen via echte tikken; er worden geen spelvariabelen uitgelezen.
 const namen=new Map();
 for(let i=0;i<6;i+=2){for(const j of [i,i+1]){await kaarten(p).nth(j).click();namen.set(j,(await kaarten(p).nth(j).getAttribute('aria-label')).split(' · ')[0]);assert.equal(await kaarten(p).nth(j).evaluate(e=>e===document.activeElement),true);}await p.clock.fastForward(1200);}
 const paren=new Map();for(const [i,n] of namen){if(!paren.has(n))paren.set(n,[]);paren.get(n).push(i);}
 for(const ids of paren.values()){for(const i of ids){if(await kaarten(p).nth(i).getAttribute('aria-disabled')!=='true')await kaarten(p).nth(i).click();}}
 assert.equal(await p.locator('.kaartje.gevonden').count(),6);assert.match(await p.locator('#melding').textContent(),/Samen alle paren/);assert.match(await p.locator('#stand').textContent(),/3 van 3 paren gevonden in dit spel/);
 await openActie(p,'Nieuw memoriespel starten');assert.equal(await p.locator('#stand').textContent(),'');assert.equal(await p.locator('.kaartje.gevonden').count(),0);
 // Een voorspelbare shuffle maakt het nieuwe-spel/timer-scenario reproduceerbaar.
 await p.evaluate(()=>{Math.random=()=>.5;});await p.locator('#opnieuw').click();await kaarten(p).nth(0).click();await kaarten(p).nth(1).click();assert.match(await p.locator('#melding').textContent(),/niet hetzelfde/);
 await p.locator('#opnieuw').click();await kaarten(p).nth(0).click();await p.clock.fastForward(1200);assert.equal(await kaarten(p).nth(0).getAttribute('aria-label'),'vis');assert.match(await p.locator('#beurt').textContent(),/speler 1/);
 await p.locator('[data-p="8"]').click();assert.equal(await kaarten(p).count(),16);assert.equal(await p.locator('[data-p="8"]').getAttribute('aria-pressed'),'true');await maten(p,'memorie');await p.reload();await kaarten(p).first().waitFor();assert.equal(await p.locator('#stand').textContent(),'');
}));
test('Tellen DS: tellen en terugleggen, rustige herkansing en sessiereset',{skip:f.skip,timeout:90000},async()=>bezoek('tellen',async p=>{
 const n=await p.locator('#veld .ding').count();await p.locator('#veld .ding').first().click();assert.equal(await p.locator('#veld .ding').first().getAttribute('aria-pressed'),'true');await p.locator('#veld .ding').first().click();assert.equal(await p.locator('.nr').count(),1);
 const keuzes=p.locator('#keuzes button');for(let i=0;i<await keuzes.count();i++){if(Number(await keuzes.nth(i).textContent())!==n){await keuzes.nth(i).click();break;}}
 assert.match(await p.locator('#melding').textContent(),/Bijna/);await keuzes.filter({hasText:new RegExp('^'+n+'$')}).click();assert.equal(await p.locator('#volgend').isVisible(),true);
 await p.locator('[data-m="pak"]').click();assert.equal(await p.locator('[data-m="pak"]').getAttribute('aria-pressed'),'true');const doel=Number((await p.locator('#vraag').textContent()).match(/\((\d+)\)/)[1]);
 await p.locator('#pakKlaar').click();assert.match(await p.locator('#melding').textContent(),/Pak er nog/);
 await p.locator('#veld .ding').first().click();await p.locator('#veld .ding').first().click();assert.equal(await p.locator('.gepakt').count(),0);
 for(let i=0;i<doel;i++)await p.locator('#veld .ding').nth(i).click();await p.locator('#pakKlaar').click();assert.match(await p.locator('#melding').textContent(),/Precies/);assert.equal(await p.locator('#pakKlaar').isVisible(),false);
 await openActie(p,'Nieuwe telronde starten');assert.equal(await p.locator('#stand').textContent(),'');assert.equal(await p.locator('.gepakt').count(),0);await maten(p,'tellen');await p.reload();await p.locator('#veld .ding').first().waitFor();assert.equal(await p.locator('#stand').textContent(),'');
}));
test('Kleuren DS: vier spelvormen, kleurvaste inhoud en lokale stand',{skip:f.skip,timeout:90000},async()=>bezoek('kleuren',async p=>{
 for(const modus of ['beide','kleur','vorm','anders']){
 await p.locator('[data-m="'+modus+'"]').click();const opdracht=await p.locator('#opdracht').textContent(),vakken=p.locator('#rooster .vak'),labels=await vakken.evaluateAll(es=>es.map(e=>e.getAttribute('aria-label')));
 let goed;if(modus==='beide')goed=labels.indexOf(opdracht.replace('Zoek de ',''));else if(modus==='kleur')goed=await vakken.evaluateAll((es,k)=>es.findIndex(e=>e.dataset.kleur===k),opdracht.replace('Zoek iets dat ','').replace(' is',''));else if(modus==='vorm')goed=labels.findIndex(l=>l.endsWith(opdracht.replace('Zoek de ','')));else goed=labels.findIndex(l=>labels.filter(v=>v===l).length===1);
 assert.ok(goed>=0);await vakken.nth((goed+1)%labels.length).click();assert.match(await p.locator('#melding').textContent(),/Nog niet/);await vakken.nth(goed).click();assert.match(await p.locator('#melding').textContent(),/Precies/);assert.equal(await p.locator('#volgend').isVisible(),true);
 }
 const kleuren=[];for(const m of ['licht','donker','bordeaux']){await p.evaluate(m=>RTGDs.weergave.zet(m),m);kleuren.push(await p.locator('#rooster svg').first().evaluate(e=>getComputedStyle(e).color));}assert.equal(new Set(kleuren).size,1);
 await openActie(p,'Nieuwe kleurenronde starten');assert.equal(await p.locator('#stand').textContent(),'');assert.equal(await p.locator('#volgend').isVisible(),false);await maten(p,'kleuren');await p.reload();await p.locator('#rooster .vak').first().waitFor();assert.equal(await p.locator('#stand').textContent(),'');
}));
