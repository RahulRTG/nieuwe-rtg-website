'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {inrichting}=require('./lib/foundation-route-browser');
const {context,post}=require('./lib/foundation-kind-browser');
const {kantoorAlsPersoon}=require('./helper');
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const {geenOverloop}=require('./lib/ds-toets');
const f=inrichting(test);
// /apps/foundation/geven.html en /apps/foundation/klimaatfonds.html: echte server, geen zakelijke mutatie via Edge.
for(const naam of ['geven','klimaatfonds'])test(naam+' DS: Edge bereidt voor, drie thema’s, mobiel en grote tekst',{skip:f.skip,timeout:90000},async()=>{
 const kantoor=await kantoorAlsPersoon(f.srv.base);
 if(naam==='geven'){
  await post(f.srv.base,'/api/rtfos/gift/stand/zet',{ontvanger:{soort:'wallet',code:'RTF-WALLET'},vormen:['eenmalig'],anbi:'aangevraagd'},kantoor);
  await post(f.srv.base,'/api/rtfos/gift/stand/zet',{stand:'open'},kantoor);
 }else await post(f.srv.base,'/api/lab2/lab/maak',{stad:'Duinstad',naam:'Living Lab Duinstad'},kantoor);
 const ctx=await context(f.browser,f.ouder);await ctx.addInitScript(t=>localStorage.setItem('rtg_member_token',t),f.lidToken);
 try{
  const p=await ctx.newPage();let writes=0;p.on('request',r=>{if(/\/(gift\/bevestig|bewoner\/(thema|stem))$/.test(r.url()))writes++;});
  await p.goto(f.srv.base+'/apps/foundation/'+naam+'.html');
  if(naam==='klimaatfonds'){await p.locator('[data-lab]').first().click();await p.locator('#themas .leeg').waitFor();}
  await p.locator('#bereid').waitFor();
  await openActie(p,naam==='geven'?'Gift voorbereiden':'Idee voorbereiden');
  assert.equal(await p.locator(naam==='geven'?'#euro':'#nieuwIdee').evaluate(e=>e===document.activeElement),true);
  await weergaven(p,'foundation-'+naam);
  await p.setViewportSize({width:390,height:900});await p.evaluate(()=>document.documentElement.style.fontSize='32px');await geenOverloop(p);assert.equal(writes,0);
 }finally{await ctx.close();}
});
