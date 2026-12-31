'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {startServer,stop,laadPlaywright,startBrowser,geenBrowser,letOpFouten}=require('./helper');
const {edgeKeuze}=require('./edge-weergave-helper');
const pw=laadPlaywright();
test('nieuwe bronprojecties tonen eigen tekst veilig in mobiele Edge', {skip:geenBrowser(pw),timeout:90000}, async()=>{
  const srv=await startServer({env:{RTG_AI_UIT:'1'}});let browser;
  async function post(url,body,token){
    const r=await fetch(srv.base+url,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});
    const j=await r.json();assert.equal(r.status,200,JSON.stringify(j));return j;
  }
  try{
    const member=await post('/api/auth/register',{name:'Widget eigenaar',email:'projectie'+Date.now()+'@test.example',phone:'0612345678',password:'geheim123',geboortedatum:'1980-05-05',tier:'rtg'});
    const title='Eigen gedachte <img src=x onerror=alert(1)>';
    await post('/api/gedachten/zet',{tekst:title},member.token);
    await post('/api/home/onderhoud/meld',{titel:'Mijn raam herstellen',plek:'Woonkamer'},member.token);
    await post('/api/onderwijs/inschrijf',{fase:'havo'},member.token);
    const office=await post('/api/office/login',{code:'RTG-OFFICE'});
    await post('/api/rtgone/intentie',{huis:'rtg',titel:'Eigen werkdoel',waarom:'Widgetcontrole',idem:'browser-rtg'},office.token);
    await post('/api/mediaos/lijst/maak',{naam:'Eigen ideeënlijst',idem:'browser-media'},member.token);
    const roster=await post('/api/supplier/roster',{code:'KIKUNOI'});
    const supplier=await post('/api/supplier/login',{code:'KIKUNOI',staffId:roster.staff.find(x=>x.role==='manager').id,pin:'1234'});
    await post('/api/supplier/horeca/haccp/punt',{naam:'Eigen meetpunt',min:0,max:4},supplier.token);
    const before=await post('/api/gedachten',{},member.token);
    const sourceTitle=before.notities[0].tekst;
    browser=await startBrowser(pw);
    const ctx=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce',serviceWorkers:'block'});
    await ctx.addInitScript(token=>{localStorage.setItem('rtg_member_token',token);localStorage.setItem('rtg_lang','nl');localStorage.setItem('rtg_cookieinfo_v1','1');},member.token);
    await ctx.addInitScript(tokens=>{localStorage.setItem('rtg_sup_token',tokens.supplier);localStorage.setItem('rtg_office_token',tokens.office);},{supplier:supplier.token,office:office.token});
    const p=await ctx.newPage(),errors=letOpFouten(p,[]);p.setDefaultTimeout(15000);
    await p.goto(srv.base+'/apps/rtg.html');
    await p.getByRole('button',{name:'Open Edge',exact:true}).click();
    await edgeKeuze(p,'Edge stand','werkruimte');
    await p.getByRole('button',{name:'Toon Widgets',exact:true}).click();
    await p.getByRole('button',{name:'Wijzig widgets',exact:true}).click();
    for(const id of ['gedachten','onderhoud','maison','horeca-haccp','merken','mijn-relaties','bewijsmap','rtgone','media','rtgschool','werk','platformregister'])await p.locator('[data-widget-keuze="'+id+'"]').check();
    await p.getByRole('button',{name:'Wijzig widgets',exact:true}).click();
    for(const [id,value,state] of [['gedachten',sourceTitle,'ready'],['onderhoud','Mijn raam herstellen','ready'],['maison',null,'locked'],['horeca-haccp','Eigen meetpunt','ready'],['merken','Kantoorsessie','ready'],['mijn-relaties','Dit overzicht is onvolledig','ready'],['bewijsmap','Niet bevestigd','ready'],['rtgone','Eigen werkdoel','ready'],['media','Eigen ideeënlijst','ready'],['rtgschool','Havo','ready'],['werk','geen werkruimte of sessie','ready'],['platformregister','Kantoorsessie','ready']]){
      const widget=p.locator('.ds-edgewerk__widgets [data-widget="'+id+'"]');
      await widget.scrollIntoViewIfNeeded();
      await widget.locator('[data-state="'+state+'"]').waitFor();
      if(value){const content=await widget.innerText();assert.ok(content.includes(value),id+': '+content);if(id==='rtgone')assert.ok(content.includes('RTG en gedeeld'));}
      assert.equal(await widget.locator('img[src="x"]').count(),0);
    }
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    assert.deepEqual(errors,[]);
    const saved=await post('/api/gedachten',{},member.token);
    assert.deepEqual(saved.notities,before.notities);
    await ctx.close();
  }finally{if(browser)await browser.close();await stop(srv);}
});
