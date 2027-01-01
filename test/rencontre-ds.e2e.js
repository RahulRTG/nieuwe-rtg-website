/* Echte ledenpoorten en profielopslag; DS/Edge voegen geen toestemming toe. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {startServer,stop,kantoorAlsPersoon,elevateTier,laadPlaywright,browserOpties,geenBrowser,letOpFouten}=require('./helper');
const {weergaven,openActie}=require('./lib/persoonlijk-ds');
const pw=laadPlaywright(),skip=geenBrowser(pw);let srv,tmp,browser,token,office;
const PNG='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
async function api(pad,body={},tok=token){const r=await fetch(srv.base+pad,{method:'POST',headers:{'Content-Type':'application/json',...(tok?{Authorization:'Bearer '+tok}:{})},body:JSON.stringify(body)});const d=await r.json();assert.equal(r.status,200,JSON.stringify(d));return d;}
test.before(async()=>{if(skip)return;tmp=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-rencontre-ds-'));srv=await startServer({env:{RTG_DATA_DIR:tmp,SMTP_URL:'',RTG_AI_UIT:'1'}});office=await kantoorAlsPersoon(srv.base,'RTG-OFFICE');
 const r=await api('/api/auth/register',{name:'Proef Ontmoeten',email:'ontmoeten@ds.test',password:'geheim123',geboortedatum:'1985-05-05',geslacht:'v',tier:'rtg'},null);token=r.token;
 await elevateTier(srv.base,token,'lifestyle',office);await api('/api/verify/upload',{image:PNG});await api('/api/verify/selfie',{image:PNG});
 const st=await api('/api/state'),pend=await api('/api/office/verifications',{},office),mij=pend.pending.find(x=>x.codename===st.state.user.codename);assert.ok(mij);
 await api('/api/office/verify',{userId:mij.id,decision:'approve',faceMatch:true,geslacht:'v'},office);
 browser=await pw.chromium.launch(browserOpties(pw));
});
test.after(async()=>{if(browser)await browser.close();if(srv)await stop(srv);if(tmp)fs.rmSync(tmp,{recursive:true,force:true});});
async function pagina(tok){const ctx=await browser.newContext({viewport:{width:390,height:900},reducedMotion:'reduce',serviceWorkers:'block'});await ctx.addInitScript(t=>{if(t)localStorage.setItem('rtg_member_token',t);localStorage.setItem('rtg_lang','nl');localStorage.setItem('rtg_cookieinfo_v1','1');},tok);const p=await ctx.newPage();p.setDefaultTimeout(15000);return {p,ctx};}
for(const route of ['/apps/vonk.html','/apps/rendezvous.html']){
 const naam=route.includes('rendezvous')?'rendezvous':'vonk';
 test(naam+': gesloten toegang in drie thema’s',{skip,timeout:120000},async()=>{const {p,ctx}=await pagina(null);try{await p.goto(srv.base+route);await p.locator('.dating-gate').waitFor();await p.waitForFunction(()=>window.RTGDs&&RTGDs.weergave);await weergaven(p,naam+'-toegang');assert.equal(await p.locator('.connection-edge__action').count(),0);}finally{await ctx.close();}});
 test(naam+': profiel, voorbereiding via Edge en duurzame opslag',{skip,timeout:120000},async()=>{const {p,ctx}=await pagina(token),fouten=[];letOpFouten(p,fouten);try{
  await p.goto(srv.base+route);await p.waitForFunction(()=>window.RTGDs&&RTGDs.weergave);await p.locator('.connection-edge__action').first().waitFor();
  if(naam==='vonk'){
   await openActie(p,'Profiel');await p.locator('#pOver').waitFor();await weergaven(p,'vonk-profiel');await p.locator('#pOver').fill('Een rustige wandeling en een goed gesprek.');
   await p.locator('#pBewaar').click();await p.waitForFunction(()=>/bewaard/i.test(document.querySelector('#melding')?.textContent||''));
   await p.reload();await openActie(p,'Profiel');await p.waitForFunction(()=>document.querySelector('#pOver')?.value==='Een rustige wandeling en een goed gesprek.');
   await openActie(p,'Matches');await p.locator('.vonk-connections-head').waitFor();await weergaven(p,'vonk-verbindingen');
  }else{
   await p.locator('#rvEditProfile').click();await p.locator('#over').waitFor();await weergaven(p,'rendezvous-profiel');await p.locator('#over').fill('Kunst, reizen en een goed gesprek.');
   await p.locator('#bewaar').click();await p.waitForFunction(()=>/bewaard/i.test(document.querySelector('#saveStatus')?.textContent||document.querySelector('#melding')?.textContent||''));
   await p.reload();await p.locator('#rvEditProfile').click();await p.waitForFunction(()=>document.querySelector('#over')?.value==='Kunst, reizen en een goed gesprek.');
   let verzonden=0;p.on('request',r=>{if(new URL(r.url()).pathname.endsWith('/concierge/request'))verzonden++;});await openActie(p,'Concierge');await p.locator('#conciergeRequest').waitFor();assert.equal(verzonden,0);await weergaven(p,'rendezvous-concierge');
   await openActie(p,'Society');await p.locator('#pin').waitFor();await weergaven(p,'rendezvous-kring');
  }
  assert.deepEqual(fouten,[]);
 }finally{await ctx.close();}});
}

test('Vonk en Rendez-vous: wederzijds contact, gesprek en veiligheidsvenster',{skip,timeout:120000},async()=>{
 async function lid(n){const r=await api('/api/auth/register',{name:'Gespreksproef '+n,email:'gesprek'+n+'@ds.test',password:'geheim123',geboortedatum:'1985-05-05',geslacht:'v',tier:'rtg'},null);const t=r.token;await elevateTier(srv.base,t,'lifestyle',office);await api('/api/verify/upload',{image:PNG},t);await api('/api/verify/selfie',{image:PNG},t);const st=await api('/api/state',{},t),pend=await api('/api/office/verifications',{},office),m=pend.pending.find(x=>x.codename===st.state.user.codename);assert.ok(m);await api('/api/office/verify',{userId:m.id,decision:'approve',faceMatch:true,geslacht:'v'},office);return t;}
 const a=await lid('a'),b=await lid('b');
 for(const t of [a,b])await api('/api/vonk/profiel',{over:'Samen wandelen aan zee.',stad:'Ibiza',lat:38.98,lng:1.30,leeftijdMin:25,leeftijdMax:60,maxKm:100,interesses:['kustwandeling'],geslacht:'v',zoekt:['v']},t);
 const sb=await api('/api/vonk/selectie',{},b),ca=sb.mensen.find(x=>x.gemeen.includes('kustwandeling'));assert.ok(ca);await api('/api/vonk/like',{codenaam:ca.codenaam},b);
 const {p,ctx}=await pagina(a),fouten=[];letOpFouten(p,fouten);
 try{
  await p.goto(srv.base+'/apps/vonk.html');await p.locator('[data-profile]').first().waitFor();await weergaven(p,'vonk-selectie');await p.locator('[data-profile]').first().click();await p.locator('#candidateDialog[open]').waitFor();
  const {studioweergaven}=require('./lib/opname-ds');await studioweergaven(p,'vonk-profiel-detail');await p.locator('[data-dialog-like]').click();await p.locator('[data-cc-text]').waitFor();
  await p.locator('[data-cc-text]').fill('Tot bij de wandeling.');await p.locator('[data-cc-send]').click();await p.getByText('Tot bij de wandeling.',{exact:true}).waitFor();await weergaven(p,'vonk-gesprek');
  await p.locator('[data-safe]').first().click();await p.locator('#safetyDialog[open]').waitFor();await studioweergaven(p,'vonk-veiligheid');await p.getByRole('button',{name:'Annuleren',exact:true}).click();assert.equal((await api('/api/vonk/mijn',{},a)).matches.length,1);
  for(const t of [a,b])await api('/api/member/rendezvous/profiel/zet',{aan:true,over:'Een gesprek over kustwandelingen.',locaties:'Ibiza',wensen:'kustwandeling'},t);
  const ka=await api('/api/member/rendezvous/kandidaten',{},a),kb=await api('/api/member/rendezvous/kandidaten',{},b);const aa=ka.kandidaten.find(x=>x.over==='Een gesprek over kustwandelingen.'),bb=kb.kandidaten.find(x=>x.over==='Een gesprek over kustwandelingen.');assert.ok(aa&&bb);
  await api('/api/member/rendezvous/like',{id:aa.id},a);await api('/api/member/rendezvous/like',{id:bb.id},b);
  await p.goto(srv.base+'/apps/rendezvous.html');await p.locator('[data-matches]').first().click();await p.locator('[data-cc-text]').waitFor();await p.locator('[data-cc-text]').fill('Een wandeling op Ibiza.');await p.locator('[data-cc-send]').click();await p.getByText('Een wandeling op Ibiza.',{exact:true}).waitFor();await weergaven(p,'rendezvous-gesprek');
  await p.reload();await p.locator('[data-matches]').first().click();await p.getByText('Een wandeling op Ibiza.',{exact:true}).waitFor();assert.deepEqual(fouten,[]);
 }finally{await ctx.close();}
});
