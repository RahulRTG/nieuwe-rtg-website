/* Projectie bewaart haar eigen sessie; DS voegt uitsluitend openbare uitleg toe. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {startServer,stop,laadPlaywright,browserOpties,geenBrowser,letOpFouten}=require('./helper');
const {alleenDs,geenOverloop,beeld}=require('./lib/ds-toets');
const pw=laadPlaywright();
test('Spelscherm: gedeelde DS-schil zonder persoonlijke context',{skip:geenBrowser(pw),timeout:120000},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-projectie-ds-'));
 const srv=await startServer({env:{SMTP_URL:'',RTG_DATA_DIR:dir,RTG_EXTERNE_AI_UIT:'1'}}),browser=await pw.chromium.launch(browserOpties(pw));
 try{
 const ctx=await browser.newContext({viewport:{width:390,height:900},serviceWorkers:'block',reducedMotion:'reduce'});
 await ctx.addInitScript(()=>{localStorage.setItem('rtg_member_token','PERSONAL-MUST-NOT-BE-USED');localStorage.setItem('rtg_office_token','OFFICE-MUST-NOT-BE-USED');localStorage.setItem('rtg_cookieinfo_v1','1');localStorage.setItem('rtg_toegankelijk',JSON.stringify({beweging:'stil'}));});
 const p=await ctx.newPage(),errors=[],personal=[];p.setDefaultTimeout(10000);letOpFouten(p,errors);
 p.on('request',r=>{if(/\/api\/(?:comm\/|agenda\/|notities\/|member\/connect|office\/)/.test(r.url())||/MUST-NOT-BE-USED/.test(r.headers().authorization||''))personal.push(r.url());});
 await p.goto(srv.base+'/apps/spelscherm.html');await p.locator('body[data-rtg-desktop-state="ready"]').waitFor();
 await p.waitForFunction(()=>!!window.RTGToegankelijk);assert.equal(await p.evaluate(()=>RTGToegankelijk.haal()),null);assert.equal(await p.locator('html').evaluate(e=>e.classList.contains('rtg-stil')),true);
 await p.locator('#koppelKnop').click();await p.getByText('Vul eerst de schermcode in.',{exact:true}).waitFor();
 await p.getByRole('button',{name:'Uitleg over het speelscherm',exact:true}).click();await p.getByRole('heading',{name:'Uw telefoon is de bediening',exact:true}).waitFor();await p.keyboard.press('Escape');assert.equal(await p.locator('#projectieHulp').isVisible(),false);
 const audit=require('../scripts/lib/desktop-ds'), row={route:'/apps/spelscherm.html',http:200};
 await audit(p,row,[]);assert.deepEqual(row.failures,[]);
 await p.evaluate(()=>{const e=document.createElement('div');e.id='audit-persoonlijk';e.className='wd-widget';document.body.appendChild(e);});
 await audit(p,row,[]);assert.ok(row.failures.includes('personal-chrome-on-shared-projection'));
 await p.locator('#audit-persoonlijk').evaluate(e=>e.remove());
 for(const width of [390,820,1440]){await p.setViewportSize({width,height:900});const colors=new Set();for(const mode of ['licht','donker','bordeaux']){await p.evaluate(m=>document.documentElement.dataset.dsWeergave=m,mode);colors.add(await p.evaluate(()=>getComputedStyle(document.body).backgroundColor));await geenOverloop(p);}assert.equal(colors.size,3);await beeld(p,'spelscherm-'+width);}
 await p.evaluate(()=>document.documentElement.dir='rtl');await geenOverloop(p);await p.evaluate(()=>{document.documentElement.dir='ltr';document.documentElement.style.fontSize='200%';});await p.setViewportSize({width:390,height:900});await geenOverloop(p);
 await alleenDs(p);assert.equal(await p.locator('.ds-edge__balk').count(),1);assert.equal(await p.locator('.wd-widget,[data-ds-edge="rahul"]').count(),0);assert.deepEqual(personal,[]);assert.deepEqual(errors,[]);await ctx.close();
 }finally{await browser.close();await stop(srv.child);fs.rmSync(dir,{recursive:true,force:true});}
});
