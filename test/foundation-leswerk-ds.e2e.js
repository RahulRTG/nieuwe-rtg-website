'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {inrichting}=require('./lib/foundation-route-browser');
const {context,post}=require('./lib/foundation-kind-browser');
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const {geenOverloop,beeld}=require('./lib/ds-toets');
const f=inrichting(test);
// /apps/foundation/bord.html en /apps/foundation/schrift.html behouden echte tijdelijke schoolpassen.
test('Leswerk DS: opgave, schrift, herladen, toetsenbord en Edge zonder mutatie',{skip:f.skip,timeout:120000},async()=>{
 const les=await post(f.srv.base,'/api/foundation/les/maak',{vak:'Taal',naam:'Begeleider',idem:'ds-leswerk'},f.lidToken);
 const leerling=await post(f.srv.base,'/api/foundation/les/join',{lescode:les.lescode,naam:'Leerling'},f.lidToken);
 const docent=await context(f.browser,f.ouder),kind=await context(f.browser,f.sessie);
 async function open(ctx,naam,key,pas){const p=await ctx.newPage();await p.goto(f.srv.base+'/apps/foundation/leren.html');await p.evaluate(({key,pas})=>RTGSchoolSession.zet(key,pas),{key,pas});await p.goto(f.srv.base+'/apps/foundation/'+naam+'.html');return p;}
 try{
 const b=await open(docent,'bord','rtf_docent',{code:les.lesId,token:les.token});
 const s=await open(kind,'schrift','rtf_leerling',{code:les.lesId,token:leerling.token,naam:'Leerling'});
 await b.locator('#bereid').waitFor();await b.waitForFunction(()=>document.querySelector('#bord').width>1);
 await b.locator('#app .top h1').scrollIntoViewIfNeeded();await beeld(b,'foundation-bord-bovenaan');
 await b.locator('#bord').scrollIntoViewIfNeeded();await f.antwoord(b,'/api/foundation/bord/stroke',async()=>{const r=await b.locator('#bord').boundingBox();await b.mouse.move(r.x+30,r.y+30);await b.mouse.down();await b.mouse.move(r.x+130,r.y+90);await b.mouse.up();});
await s.locator('[data-add="tekst"]').waitFor({state:'attached'});
 let writes=0;b.on('request',r=>{if(r.url().endsWith('/api/foundation/opgave'))writes++;});
 await openActie(b,'Opgave voorbereiden');assert.equal(await b.locator('#opgTekst').evaluate(e=>e===document.activeElement),true);assert.equal(writes,0);
 await b.locator('#opgTekst').fill('Schrijf een zin over de zee.');await f.antwoord(b,'/api/foundation/opgave',()=>b.locator('#opgZet').click());
 await s.locator('[data-tab="opgaven"]').click();await s.getByText('Schrijf een zin over de zee.',{exact:true}).waitFor();
 await s.locator('[data-tab="schrift"]').click();await s.locator('[data-add="tekst"]').focus();await s.keyboard.press('Enter');await s.locator('#pgTitel').fill('Mijn les');await s.locator('#schrijf').fill('De zee is rustig.');
 await s.waitForFunction(()=>document.querySelector('#bewaard').textContent==='opgeslagen');
 await beeld(s,'foundation-schrift-bladzijde');
 await s.reload();await s.locator('[data-tab="schrift"]').click();await s.waitForFunction(()=>document.querySelector('#schrijf')?.value==='De zee is rustig.');
 await b.locator('#llLijst [data-sid]').first().focus();await b.keyboard.press('Enter');await b.locator('#dlgSchrift').getByText('De zee is rustig.',{exact:true}).waitFor();await b.keyboard.press('Escape');assert.equal(await b.locator('#llLijst [data-sid]').first().evaluate(e=>e===document.activeElement),true);
 await s.locator('[data-tab="bram"]').click();let vragen=0;s.on('request',r=>{if(r.url().endsWith('/api/foundation/ai'))vragen++;});await openActie(s,'Leerhulp voorbereiden');assert.equal(await s.locator('#vraag').evaluate(e=>e===document.activeElement),true);assert.equal(vragen,0);
 for(const [p,naam] of [[b,'bord'],[s,'schrift']]){await p.evaluate(()=>document.activeElement?.blur());await weergaven(p,'foundation-'+naam);await p.setViewportSize({width:390,height:900});await p.evaluate(()=>document.documentElement.style.fontSize='32px');await geenOverloop(p);await p.evaluate(()=>document.documentElement.style.fontSize='');}
 await b.locator('#btnZij').click();assert.equal(await b.locator('#zij').isVisible(),false);await b.locator('#btnZij').click();assert.equal(await b.locator('#zij').isVisible(),true);
 }finally{await docent.close();await kind.close();}
});
