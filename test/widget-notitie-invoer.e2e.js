/* Echte bronbewaring, met uitsluitend de ontvangst van het antwoord vertraagd. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const h=require('./helper'),pw=h.laadPlaywright();
test('Notities behoudt vervolgwerk tijdens bewaren, vastpinnen, archiveren en delen', {skip:h.geenBrowser(pw)},async()=>{
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-note-input-'));let srv,browser;
  try{
    srv=await h.startServer({env:{RTG_DATA_DIR:tmp,SMTP_URL:'',RTG_EXTERNE_AI_UIT:'1'}});
    async function api(pad,body,token){const r=await fetch(srv.base+'/api/'+pad,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+(token||'')},body:JSON.stringify(body||{})});assert.equal(r.status,200);return r.json();}
    async function member(n){return api('auth/register',{name:'Invoerproef '+n,email:'invoer'+n+'@voorbeeld.test',phone:'061234567'+n,password:'geheim123',geboortedatum:'1980-01-01',tier:'rtg'});}
    const owner=await member(1),peer=await member(2),token=owner.token;
    const code=(await api('state',{},peer.token)).state.user.codename;
    const a=await api('notities/bewaar',{titel:'Werknotitie',tekst:'Eerste tekst'},token);
    const list=await api('notities/bewaar',{soort:'lijst',titel:'Taken',items:[{t:'Eerste taak',af:false}]},token);
    const read=async id=>(await api('notities/mijn',{},token)).eigen.find(n=>n.id===id);
    browser=await h.startBrowser(pw);
    const ctx=await browser.newContext({serviceWorkers:'block'});
    await ctx.addInitScript(t=>{localStorage.setItem('rtg_member_token',t);localStorage.setItem('rtg_lang','nl');localStorage.setItem('rtg_cookieinfo_v1','1');},token);
    const page=await ctx.newPage(),errors=h.letOpFouten(page,[]);
    async function open(id){await page.goto(srv.base+'/apps/notities.html?notitie='+id);await page.locator('#ntScrim[open]').waitFor();}
    async function hold(pad,button,edit){
      let arrive,release,finish;const received=new Promise(r=>arrive=r),gate=new Promise(r=>release=r),done=new Promise(r=>finish=r);
      const url='**/api/notities/'+pad;
      const handler=async route=>{const response=await route.fetch();arrive();await gate;await route.fulfill({response});finish();};
      await page.route(url,handler);
      try{await page.locator(button).click();await received;await edit();release();await done;await page.unroute(url,handler);}
      finally{release();}
    }
    await open(a.id);
    await page.locator('#ntTekst').fill('Verzonden tekst');
    await hold('bewaar','#ntBewaar',()=>page.locator('#ntTekst').fill('Nieuwere tekst'));
    await page.waitForFunction(()=>document.querySelector('#ntMelding').textContent.includes('Bewaard'));
    assert.equal(await page.locator('#ntScrim[open]').count(),1,'een bevestiging mag vervolgwerk niet sluiten');
    assert.equal(await page.locator('#ntTekst').inputValue(),'Nieuwere tekst');
    assert.equal((await read(a.id)).tekst,'Verzonden tekst');
    await page.locator('#ntBewaar').click();await page.locator('#ntScrim').waitFor({state:'hidden'});
    assert.equal((await read(a.id)).tekst,'Nieuwere tekst','vervolg gebruikt de zojuist bevestigde revisie');
    // Pin- en archiefacties bewaren dezelfde inhoud; nieuwe invoer blijft staan.
    for(const [button,field] of [['#ntVast','vast'],['#ntArchief','archief']]){
      await open(a.id);
      await hold('bewaar',button,()=>page.locator('#ntTitel').fill('Vervolg '+field));
      await page.waitForFunction(()=>document.querySelector('#ntMelding').textContent.includes('nieuwe wijzigingen'));
      assert.equal(await page.locator('#ntScrim[open]').count(),1);
      assert.equal((await read(a.id))[field],true);
      // De zichtbare schakelaar moet de bevestigde toestand omkeren, niet herhalen.
      await page.locator(button).click();await page.locator('#ntScrim').waitFor({state:'hidden'});
      assert.equal((await read(a.id))[field],false);
      assert.equal((await read(a.id)).titel,'Vervolg '+field);
    }
    await open(list.id);
    await hold('bewaar','#ntBewaar',async()=>{
      await page.locator('#ntTaken [data-t="0"]').fill('Aangepaste taak');
      await page.locator('#ntNieuwTaak').fill('Nog niet toegevoegd');
    });
    await page.waitForFunction(()=>document.querySelector('#ntMelding').textContent.includes('nieuwe wijzigingen'));
    assert.equal((await read(list.id)).items[0].t,'Eerste taak');
    assert.equal(await page.locator('#ntNieuwTaak').inputValue(),'Nog niet toegevoegd');
    await page.locator('#ntNieuwTaak').press('Enter');
    await page.locator('#ntBewaar').click();await page.locator('#ntScrim').waitFor({state:'hidden'});
    assert.deepEqual((await read(list.id)).items.map(x=>x.t),['Aangepaste taak','Nog niet toegevoegd']);
    await open(a.id);await page.locator('#ntCode').fill(code);
    await hold('deel','#ntDeel',()=>page.locator('#ntCode').fill('Volgende ontvanger'));
    await page.waitForFunction(()=>document.querySelector('#ntMelding').textContent.includes('Gedeeld'));
    assert.equal(await page.locator('#ntCode').inputValue(),'Volgende ontvanger');
    assert.ok((await api('notities/mijn',{},peer.token)).gedeeld.some(n=>n.id===a.id));
    await page.locator('#ntDicht').click();
    await page.evaluate(id=>RTGNotities.hervat(id),list.id);await page.locator('#ntScrim[open]').waitFor();
    assert.equal(await page.locator('#ntCode').inputValue(),'','ontvanger reist niet naar een andere bron');
    await page.locator('#ntDicht').click();
    await page.evaluate(()=>document.querySelector('#nieuwNotitie').click());
    await page.locator('#ntScrim[open]').waitFor();
    await page.locator('#ntTitel').fill('Nieuwe bron');
    await page.locator('#ntTekst').fill('Eerste bewaring');
    await hold('bewaar','#ntBewaar',()=>page.locator('#ntTekst').fill('Vervolg na aanmaken'));
    await page.waitForFunction(()=>document.querySelector('#ntMelding').textContent.includes('nieuwe wijzigingen'));
    assert.equal(await page.locator('#ntDeelWrap').isVisible(),true,'de bevestigde nieuwe bron kan meteen worden gedeeld');
    const made=(await api('notities/mijn',{},token)).eigen.filter(n=>n.titel==='Nieuwe bron');
    assert.equal(made.length,1);
    assert.equal(new URL(page.url()).searchParams.get('notitie'),made[0].id);
    await page.locator('#ntBewaar').click();await page.locator('#ntScrim').waitFor({state:'hidden'});
    const after=(await api('notities/mijn',{},token)).eigen.filter(n=>n.titel==='Nieuwe bron');
    assert.equal(after.length,1,'vervolg maakt geen tweede notitie');
    assert.equal(after[0].tekst,'Vervolg na aanmaken');
    assert.deepEqual(errors,[]);await ctx.close();
  }finally{if(browser)await browser.close();if(srv)await h.stop(srv.child);fs.rmSync(tmp,{recursive:true,force:true});}
});
