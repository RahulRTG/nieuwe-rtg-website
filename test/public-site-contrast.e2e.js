'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {startServer,stop,laadPlaywright,startBrowser,geenBrowser,wachtOpRust}=require('./helper');const pw=laadPlaywright();
function scan(){
 const rgb=c=>{const a=c.match(/[\d.]+/g);if(!a)return null;const v=a.map(Number);if(c.startsWith('color(srgb'))return[v[0]*255,v[1]*255,v[2]*255,v[3]??1];return[v[0],v[1],v[2],v[3]??1];};
 const lum=a=>{const c=a.slice(0,3).map(v=>(v/=255)<=.04045?v/12.92:((v+.055)/1.055)**2.4);return c[0]*.2126+c[1]*.7152+c[2]*.0722;};const issues=[],manual=[];
 for(const e of document.querySelectorAll('h1,h2,h3,h4,p,a,button,label,summary,small,span,li,dt,dd,th,td,strong,b,em,i,div')){
 if(!e.checkVisibility({checkOpacity:true,checkVisibilityCSS:true})||e.closest('[inert],[aria-hidden="true"]')||e.matches(':disabled')||!Array.from(e.childNodes).some(n=>n.nodeType===3&&n.textContent.trim()))continue;
 const s=getComputedStyle(e),text=e.textContent.trim().slice(0,100);if(!text)continue;
 let bg=[255,255,255,1],chain=[],image=false;for(let p=e;p;p=p.parentElement){chain.unshift(p);}
 for(const p of chain){const st=getComputedStyle(p),c=rgb(st.backgroundColor);if(st.backgroundImage!=='none')image=true;if(c){bg=c.slice(0,3).map((v,i)=>v*c[3]+bg[i]*(1-c[3])).concat(1);if(c[3]===1)image=st.backgroundImage!=='none';}}
 const color=rgb(s.color);if(!color)continue;const fg=color.slice(0,3).map((v,i)=>v*color[3]+bg[i]*(1-color[3]));const a=lum(fg),b=lum(bg),ratio=(Math.max(a,b)+.05)/(Math.min(a,b)+.05),large=parseFloat(s.fontSize)>=24||(parseFloat(s.fontSize)>=18.66&&parseInt(s.fontWeight)>=700);
 const item={text,tag:e.tagName,cls:e.className,color:s.color,bg,ratio:Math.round(ratio*100)/100};
 if(image){manual.push(item);continue;}if(ratio<(large?3:4.5))issues.push(item);
 }return{issues,manual};
}
test('all public routes and click-through scenes have readable solid-surface text',{skip:geenBrowser(pw),timeout:240000},async()=>{
 const external=process.env.RTG_CONTRAST_BASE,srv=external?{base:external}:await startServer({env:{RTG_AI_UIT:'1'}});let browser;const report=[];
 try{browser=await startBrowser(pw);const routes=['/','/explore/'];for(const folder of ['werelden','passen','techniek'])for(const name of fs.readdirSync('public/site/'+folder))if(name.endsWith('.html'))routes.push('/site/'+folder+'/'+name);routes.push('/site/404.html');
 for(const width of [390,1440]){const page=await browser.newPage({viewport:{width,height:1000},reducedMotion:'reduce'});await page.addInitScript(()=>localStorage.setItem('rtg_lang','nl'));
 async function record(route){await page.evaluate(()=>document.querySelectorAll('details').forEach(e=>e.open=true));report.push({route,width,...await page.evaluate(scan)});}
 for(const route of routes){await page.goto(srv.base+route);await wachtOpRust(page);await record(route);
 if(route==='/'){
 const links=page.locator('.ds-beleving-navigatie button');for(let i=0;i<await links.count();i++){const label=await links.nth(i).innerText();await links.nth(i).click();await record('click:'+label);await page.evaluate(()=>RTGPublicApp.shell.collapse());}
 const ids=await page.locator('[data-scene]').evaluateAll(es=>es.map(e=>e.id));for(const id of ids){await page.evaluate(id=>RTGPublicApp.open(id),id);await wachtOpRust(page);await record('#'+id);
 const choices=page.locator('.pp-detail-content [data-role-select],.pp-detail-content [data-graph-topic],.pp-detail-content [data-explore-world]');for(let i=0;i<await choices.count();i++){await choices.nth(i).click();await record('#'+id+':choice'+i);}
 if(['verbinding','explore','mensen','werelden'].includes(id)){const detail=page.locator('.pp-detail-content');if(await detail.count()){await detail.first().waitFor({state:'visible',timeout:10000});await detail.first().locator('details').evaluateAll(es=>es.forEach(e=>e.open=false));await detail.first().screenshot({path:'/tmp/rtg-contrast-'+id+'-'+width+'.png'});}}await page.evaluate(()=>RTGPublicApp.shell.collapse());}
 for(const world of ['living','travel','work','foundation']){await page.evaluate(w=>RTGPublicApp.open('world:'+w),world);await record('world:'+world);await page.evaluate(()=>RTGPublicApp.shell.collapse());}
 }
 }await page.close();}
 fs.writeFileSync('/tmp/rtg-public-contrast-report.json',JSON.stringify(report,null,2));
 assert.deepEqual(report.filter(r=>r.issues.length).map(r=>({route:r.route,width:r.width,issues:r.issues})),[]);
 }finally{if(browser)await browser.close();if(!external)await stop(srv);}
});
