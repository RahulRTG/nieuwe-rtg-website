/* De gekozen zaak houdt gesprek, bevestiging en vervolgtekst bij dezelfde ledenbron. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const h=require('./helper'),pw=h.laadPlaywright();
test('Regie opent het brongesprek en behoudt vervolgwerk bij late antwoorden en fouten',{skip:h.geenBrowser(pw)},async()=>{
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-regie-chat-'));let srv,browser;
  try{
    srv=await h.startServer({env:{RTG_DATA_DIR:tmp,SMTP_URL:'',RTG_AI_UIT:'1',RTG_EXTERNE_AI_UIT:'1'}});
    async function api(pad,body,token){const r=await fetch(srv.base+'/api/'+pad,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+(token||'')},body:JSON.stringify(body||{})});assert.equal(r.status,200);return r.json();}
    const user=await api('auth/register',{name:'Regie gesprek',email:'regiegesprek@voorbeeld.test',phone:'0612345678',password:'geheim123',geboortedatum:'1980-01-01',tier:'rtg',pasApp:'rtg'}),token=user.token;
    const status=await api('onboarding/status',{},token);
    await api('onboarding/teken',{naam:'Regie gesprek',akkoord:true,contractVersion:status.contract.versie},token);
    const a=(await api('service/open',{onderwerp:'reis',titel:'Transfer volgen'},token)).zaak;
    const b=(await api('service/open',{onderwerp:'bestelling',titel:'Levering volgen'},token)).zaak;
    await api('service/bericht',{id:a.id,tekst:'Bestaand bericht over de transfer'},token);
    browser=await h.startBrowser(pw);
    const ctx=await browser.newContext({viewport:{width:1440,height:1000},serviceWorkers:'block'});
    await ctx.addInitScript(t=>{localStorage.setItem('rtg_member_token',t);localStorage.setItem('rtg_lang','nl');localStorage.setItem('rtg_cookieinfo_v1','1');},token);
    const page=await ctx.newPage(),errors=h.letOpFouten(page,[]),sent=[];
    page.on('request',r=>{if(r.url().endsWith('/api/service/bericht'))sent.push(r.postDataJSON());});
    await page.goto(srv.base+'/apps/app.html?pas=rtg',{waitUntil:'domcontentloaded'});
    const regie=page.locator('[data-rtg-module="coordination"]');
    await regie.getByText('Transfer volgen',{exact:true}).click();
    await regie.locator('[data-rtg-coordination-action="open"]').click();
    const chat=page.locator('[data-service-gesprek]'),input=chat.getByRole('textbox',{name:'Uw reactie op deze zaak'});
    await chat.getByText('Bestaand bericht over de transfer',{exact:true}).waitFor();
    async function hold(action){
      let arrive,release,finish;const received=new Promise(r=>arrive=r),gate=new Promise(r=>release=r),done=new Promise(r=>finish=r);
      const handler=async route=>{const response=await route.fetch();arrive();await gate;await route.fulfill({response});finish();};
      await page.route('**/api/service/bericht',handler);
      try{await action(received,()=>release());await done;}finally{release();await page.unroute('**/api/service/bericht',handler);}
    }
    await input.fill('Mijn bevestigde reactie');
    await hold(async(received,release)=>{
      await chat.getByRole('button',{name:'Reactie versturen',exact:true}).click();await received;
      assert.equal(await chat.getByRole('button',{name:'Reactie versturen',exact:true}).isDisabled(),true);
      await input.fill('Mijn volgende gedachte');release();
    });
    await chat.getByText('Mijn bevestigde reactie',{exact:true}).waitFor();
    assert.equal(await input.inputValue(),'Mijn volgende gedachte');assert.deepEqual(sent,[{id:a.id,tekst:'Mijn bevestigde reactie'}]);
    await chat.getByRole('button',{name:'Reactie versturen',exact:true}).click();
    await chat.getByText('Mijn volgende gedachte',{exact:true}).waitFor();assert.equal(await input.inputValue(),'');
    // Een oude bevestiging blijft bij A als intussen B is geopend.
    await input.fill('Laat antwoord voor transfer');
    await hold(async(received,release)=>{
      await chat.getByRole('button',{name:'Reactie versturen',exact:true}).click();await received;
      await page.evaluate(id=>RTGGids.open({zaak:id}),b.id);
      await chat.getByRole('textbox',{name:'Uw reactie op deze zaak'}).waitFor();await input.fill('Concept bij levering');release();
    });
    assert.equal(await input.inputValue(),'Concept bij levering');assert.equal(await chat.getByText('Laat antwoord voor transfer',{exact:true}).count(),0);
    const source=(await api('service/zaak',{id:a.id},token)).zaak;
    assert.equal(source.tijdlijn.filter(x=>x.tekst==='Laat antwoord voor transfer').length,1);
    assert.equal((await api('service/zaak',{id:b.id},token)).zaak.tijdlijn.filter(x=>x.wat==='bericht'&&x.tekst==='Concept bij levering').length,0);
    // Een succesclaim zonder domeinbevestiging of met de verkeerde zaak is geen ontvangst.
    for(const body of [{ok:false},{ok:true,zaak:{id:a.id}},{ok:true},null]){
      const handler=r=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify(body)});
      await page.route('**/api/service/bericht',handler);
      await chat.getByRole('button',{name:'Reactie versturen',exact:true}).click();
      await chat.getByText('Geen bevestiging ontvangen. Controleer het gesprek voordat u opnieuw verstuurt.',{exact:true}).waitFor();
      assert.equal(await input.inputValue(),'Concept bij levering');await page.unroute('**/api/service/bericht',handler);
    }
    for(const body of [{ok:true,zaak:{id:a.id,stand:'nieuw',tijdlijn:[{wat:'bericht',tekst:'Verkeerde broninhoud'}]}},{ok:true,zaak:{id:b.id,tijdlijn:[]}}]){
      const handler=r=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify(body)});
      await page.route('**/api/service/zaak',handler);
      await chat.getByRole('button',{name:'Gesprek verversen',exact:true}).click();
      await chat.getByText('Het gesprek is nu niet beschikbaar. Probeer opnieuw.',{exact:true}).waitFor();
      assert.equal(await chat.getByText('Verkeerde broninhoud',{exact:true}).count(),0);
      assert.equal(await input.inputValue(),'Concept bij levering');
      assert.equal(await chat.getByRole('button',{name:'Reactie versturen',exact:true}).isDisabled(),true);
      await page.unroute('**/api/service/zaak',handler);
    }
    const broken=r=>r.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'niet beschikbaar'})});
    await page.route('**/api/service/zaak',broken);
    await chat.getByRole('button',{name:'Gesprek verversen',exact:true}).click();
    await chat.getByText('Het gesprek is nu niet beschikbaar. Probeer opnieuw.',{exact:true}).waitFor();
    assert.equal(await input.inputValue(),'Concept bij levering');assert.equal(await chat.getByRole('button',{name:'Reactie versturen',exact:true}).isDisabled(),true);
    await page.unroute('**/api/service/zaak',broken);
    await chat.getByRole('button',{name:'Gesprek verversen',exact:true}).click();
    await chat.getByText('Nog geen berichten in deze zaak.',{exact:true}).waitFor();
    assert.equal(await input.inputValue(),'Concept bij levering');
    // Actorwisseling kan een reeds verzonden bericht niet terugdraaien, maar publiceert geen oude bron.
    await hold(async(received,release)=>{
      await chat.getByRole('button',{name:'Reactie versturen',exact:true}).click();await received;
      await page.evaluate(()=>localStorage.setItem('rtg_member_token','andere-sessie'));release();
    });
    await page.locator('.bss-hulp').waitFor({state:'detached'});
    assert.deepEqual(errors,[]);await ctx.close();
  }finally{if(browser)await browser.close();if(srv)await h.stop(srv.child);fs.rmSync(tmp,{recursive:true,force:true});}
});
