/* Meet de 330 geïnventariseerde documenten op een geïsoleerde lokale testserver.
   Echte testaccounts/API-fixtures; geen productiegegevens of ruimere rechten.
   Dit is een geometrie- en toestandsinventaris, geen visuele vrijgave.
   AUDIT_ROUTES beperkt de bronpaden; AUDIT_OUTPUT kiest de bewijsmap. */
'use strict';
const fs=require('node:fs'),path=require('node:path');
const {startServer,stop,laadPlaywright,browserOpties,elevateTier}=require('../test/helper');
const rows=fs.readFileSync('docs/ontwerp/edge-definitief/SCHERMMIGRATIE.csv','utf8').trim().split('\n').slice(1).map(l=>l.split(',')[0]);
const subset=process.env.AUDIT_ROUTES?process.env.AUDIT_ROUTES.split(','):rows;
const output=process.env.AUDIT_OUTPUT||'.review/schermkwaliteit';fs.mkdirSync(output,{recursive:true});
(async()=>{let server,browser;const results=[];try{
 server=await startServer({env:{RTG_AI_UIT:'1',SMTP_URL:'',OFFICE_CODE:'VISUAL-QUALITY'}});
 const api=async(p,x,t)=>{const r=await fetch(server.base+p,{method:'POST',headers:{'Content-Type':'application/json',...(t?{Authorization:'Bearer '+t}:{})},body:JSON.stringify(x)});const b=await r.json();if(!r.ok)throw Error(p+' '+r.status);return b;};
 const account=await api('/api/auth/register',{name:'Kwaliteitsreview',email:'kwaliteit'+Date.now()+'@e.test',phone:'0612345678',password:'geheim123',geboortedatum:'1985-01-01',tier:'rtg'});
 const office=await api('/api/office/login',{code:'VISUAL-QUALITY'});await elevateTier(server.base,account.token,'lifestyle',office.token);
 await api('/api/agenda/bewaar',{titel:'Ontwerpbespreking',datum:new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Amsterdam'}),tijd:'15:30',plek:'Studio B'},account.token);
 await api('/api/notities/bewaar',{soort:'lijst',titel:'Voor vertrek',items:[{t:'Reisdocumenten controleren',af:false}]},account.token);
 const r=await api('/api/member/rechterhand/reis/zet',{naam:'Côte d’Azur',bestemming:'Antibes, Frankrijk',van:'2027-01-12',tot:'2027-01-16'},account.token);
 await api('/api/member/rechterhand/reis/item',{reisId:r.reis.id,lijst:'legs',van:'Amsterdam',naar:'Nice',datum:'2027-01-12',tijd:'14:20',vervoer:'Vlucht'},account.token);
 browser=await laadPlaywright().chromium.launch(browserOpties(laadPlaywright()));let next=0,done=0;
 await Promise.all(Array.from({length:3},async()=>{while(next<subset.length){const source=subset[next++],route=source.startsWith('public/')?'/'+source.slice(7):source==='index.html'?'/':'/'+source;
 for(const [width,theme] of [[390,'bordeaux'],[390,'licht'],[390,'donker'],[1440,'licht']]){
  const ctx=await browser.newContext({viewport:{width,height:960},serviceWorkers:'block',reducedMotion:'reduce',timezoneId:'Europe/Amsterdam'});
  await ctx.addInitScript(({token,office,theme})=>{if(window.self!==window.top)return;localStorage.setItem('rtg_member_token',token);localStorage.setItem('rtg_office_token',office);localStorage.setItem('rtg_lang','nl');localStorage.setItem('rtg_cookieinfo_v1','1');localStorage.setItem('rtg.ds.weergave',theme);localStorage.setItem('rtg.ds.dichtheid','compact');},{token:account.token,office:office.token,theme});
  const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));const entry={source,route,width,theme};
  try{const response=await p.goto(server.base+route,{waitUntil:'domcontentloaded',timeout:20000});entry.status=response?.status();await p.evaluate(()=>Promise.race([document.fonts.ready,new Promise(r=>setTimeout(r,5000))]));await p.waitForTimeout(700);await p.evaluate(async()=>{await Promise.race([new Promise(r=>setTimeout(r,5000)),Promise.all([...document.images].filter(i=>{const r=i.getBoundingClientRect();return r.top<innerHeight&&r.bottom>0;}).map(i=>i.decode().catch(()=>{})))]);});
   entry.measure=await p.evaluate(()=>{const visible=e=>!!e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden';const all=[...document.querySelectorAll('body *')].filter(visible);const text=document.body.innerText;return{title:document.title,world:document.body.dataset.rtgWorld,family:document.body.dataset.dsSchermtype||document.body.dataset.dsScherm,bodyClass:document.body.className,overflow:document.documentElement.scrollWidth-innerWidth,h1:all.filter(e=>e.tagName==='H1').map(e=>e.textContent.trim()),main:all.filter(e=>e.tagName==='MAIN').length,header:all.filter(e=>e.tagName==='HEADER').map(e=>({class:e.className,height:Math.round(e.getBoundingClientRect().height),text:e.innerText.slice(0,160)})),out:all.filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&(r.right>innerWidth+2||r.left< -2)&&!e.closest('.ds-edge,[hidden]');}).slice(0,10).map(e=>({tag:e.tagName,cls:e.className,id:e.id,width:Math.round(e.getBoundingClientRect().width)})),unnamed:all.filter(e=>/^(INPUT|SELECT|TEXTAREA)$/.test(e.tagName)&&e.type!=='hidden'&&!e.getAttribute('aria-label')&&!e.getAttribute('aria-labelledby')&&!e.labels?.length&&!e.title).slice(0,15).map(e=>({tag:e.tagName,id:e.id,ph:e.placeholder})),text:text.slice(0,900),edge:!!document.querySelector('.ds-edge'),edgeBox:(()=>{const e=document.querySelector('.ds-edge');if(!e)return null;const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,stand:e.dataset.dsEdgeStand,hidden:e.hidden,button:e.querySelector('.ds-edge__ontvouw')?.getBoundingClientRect().toJSON()};})(),gate:/log in|inloggen|geen toegang|aanmelden|toegang nodig|alleen voor|kies uw rol|ruimte blijft.{0,15}dicht|kies.{0,15}profiel|werkplek niet beschikbaar|campus is gesloten/i.test(text.slice(0,500))};});
   entry.image=source.replace(/[^a-z0-9]/gi,'_')+'-'+width+'-'+theme+'.png';await p.screenshot({path:path.join(output,entry.image),timeout:10000});
  }catch(e){entry.failure=e.message.split('\n')[0];}entry.errors=errors;results.push(entry);await ctx.close();
 }done++;if(done%10===0||done===subset.length){fs.writeFileSync(path.join(output,'meting.json'),JSON.stringify(results,null,2));console.log(done+'/'+subset.length);}
 }}));
 fs.writeFileSync(path.join(output,'meting.json'),JSON.stringify(results,null,2));console.log('KLAAR',results.length);
}finally{if(browser)await browser.close();if(server)await stop(server.child);}})().catch(e=>{console.error(e);process.exitCode=1;});
