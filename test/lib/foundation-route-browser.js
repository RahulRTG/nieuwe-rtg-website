'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {startServer,stop,laadPlaywright,browserOpties,geenBrowser,keurLidGoed,kantoorAlsPersoon}=require('../helper');
const {registreerGratis}=require('../../scripts/lib/gratisaccount');
const {post,context}=require('./foundation-kind-browser');
const {alleenDs,geenOverloop,beeld}=require('./ds-toets');
const pw=laadPlaywright(),skip=geenBrowser(pw);
async function land(p,n,base){await p.goto(base+'/apps/foundation/'+n+'.html');await p.waitForFunction(()=>window.Sessie?.actief()&&!document.documentElement.classList.contains('rtf-toegang-dicht'));await p.locator('.ds-edge__balk').waitFor({state:'attached'});await alleenDs(p);}
async function dialoog(p,naam){
 for(const width of [390,820,1440]){await p.setViewportSize({width,height:900});for(const mode of ['licht','donker','bordeaux']){await p.evaluate(m=>RTGDs.weergave.zet(m),mode);await geenOverloop(p);}await beeld(p,naam+'-'+width);}
 await p.setViewportSize({width:390,height:900});
}
function inrichting(test){
let srv,tmp,browser,sessie,ouder,stad,lidToken;
test.before(async()=>{
 if(skip)return;
 tmp=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-gezinsschermen-ds-'));
 srv=await startServer({env:{RTG_DATA_DIR:tmp,RTG_DEMO:'1',RTG_KLOK:'2026-10-31T12:00:00Z',SMTP_URL:'',RTG_EXTERNE_AI_UIT:'1',RTG_AI_UIT:'1',LOCAL_AI_URL:''}});
 const a=await registreerGratis(srv.base);lidToken=a.token;await keurLidGoed(srv.base,a.token,a.codenaam,'1985-05-05');
 await post(srv.base,'/api/rtf/eigen-gezin/maak',{gezinsnaam:'Leerproef',naam:'Ouder',bevoegdGezin:true,privacyAkkoord:true},a.token);
 ouder=await post(srv.base,'/api/rtf/eigen-gezin/sessie',{},a.token);
 const k=await post(srv.base,'/api/rtf/eigen-gezin/kind',{naam:'Leerling',geboortedatum:'2011-01-01'},a.token);
 sessie=await post(srv.base,'/api/rtf/eigen-gezin/sessie',{profielId:k.profiel.id},a.token);
 const kantoor=await kantoorAlsPersoon(srv.base);assert.ok(kantoor);
 const beheer=(pad,data)=>post(srv.base,'/api/rtfos/'+pad,data,kantoor);
 stad=(await beheer('stad/maak',{naam:'Duinwijk'})).stad;
 await beheer('stad/status',{id:stad.id,status:'actief'});await beheer('stad/module',{id:stad.id,vlag:'events',aan:true});
 const a1=(await beheer('activiteit/maak',{stad:stad.id,naam:'Buurtatelier',soort:'workshop',capaciteit:12,wanneer:new Date(Date.now()+86400000).toISOString().slice(0,10),tijd:'14:00',locatie:'Buurthuis'})).activiteit;
 await beheer('stad/module',{id:stad.id,vlag:'volunteer_management',aan:true});
 const vrij=(await beheer('vrijwilliger/maak',{stad:stad.id,naam:'Begeleider proef',contact:'Niet openbaar'})).vrijwilliger;
 await beheer('vrijwilliger/zet',{id:vrij.id,status:'actief',volwassen:true,gedragscode:true,vogGeldigTot:'2028-01-01'});
 await beheer('activiteit/begeleiders',{id:a1.id,ids:[vrij.id]});
 await beheer('activiteit/zet',{id:a1.id,veiligheidsplan:'Begeleider houdt toezicht en belt bij nood 112.'});
 await beheer('activiteit/open',{id:a1.id});
 await post(srv.base,'/api/rtf/leerling/inschrijf',{code:sessie.code,token:sessie.token,fase:'po-g5'});
 browser=await pw.chromium.launch(browserOpties(pw));
});
test.after(async()=>{if(browser)await browser.close();if(srv)await stop(srv.child);if(tmp)fs.rmSync(tmp,{recursive:true,force:true});});
async function bezoek(naam,werk){const ctx=await context(browser,sessie);try{const p=await ctx.newPage();await land(p,naam,srv.base);await werk(p);}finally{await ctx.close();}}
async function antwoord(p,pad,werk){const r=p.waitForResponse(r=>r.url().endsWith(pad)&&r.request().method()==='POST');await werk();const res=await r;assert.equal(res.status(),200);return res.json();}


return {skip,land,antwoord,bezoek,dialoog,get srv(){return srv},get browser(){return browser},get sessie(){return sessie},get ouder(){return ouder},get stad(){return stad},get lidToken(){return lidToken}};
}
module.exports={inrichting};
