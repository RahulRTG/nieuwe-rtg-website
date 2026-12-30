/* Nieuwe Agenda-bron wordt direct vindbaar in widget en Edge, terwijl vervolgwerk open blijft. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const h=require('./helper'),pw=h.laadPlaywright();
test('Agenda verbindt bevestigde bron, widget en Edge zonder vervolgwerk te sluiten', {skip:h.geenBrowser(pw)},async()=>{
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-agenda-signal-'));let srv,browser;
  try{
    srv=await h.startServer({env:{RTG_DATA_DIR:tmp,SMTP_URL:'',RTG_EXTERNE_AI_UIT:'1'}});
    async function api(pad,body,token){const r=await fetch(srv.base+'/api/'+pad,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+(token||'')},body:JSON.stringify(body||{})});assert.equal(r.status,200);return r.json();}
    const user=await api('auth/register',{name:'Agenda signaal',email:'agendasignaal@voorbeeld.test',phone:'0612345678',password:'geheim123',geboortedatum:'1980-01-01',tier:'rtg'}),token=user.token;
    const peer=await api('auth/register',{name:'Genodigde',email:'agendagenodigde@voorbeeld.test',phone:'0712345678',password:'geheim123',geboortedatum:'1980-01-01',tier:'rtg'});
    const code=(await api('state',{},peer.token)).state.user.codename;
    const day=new Date().toISOString().slice(0,10);
    const old=await api('agenda/bewaar',{titel:'Bestaande afspraak',datum:day,tijd:'10:00'},token);
    browser=await h.startBrowser(pw);
    const ctx=await browser.newContext({viewport:{width:1440,height:1000},serviceWorkers:'block'});
    await ctx.addInitScript(t=>{localStorage.setItem('rtg_member_token',t);localStorage.setItem('rtg_lang','nl');localStorage.setItem('rtg_cookieinfo_v1','1');},token);
    const page=await ctx.newPage(),errors=h.letOpFouten(page,[]);
    await page.goto(srv.base+'/apps/wonen.html');
    await page.locator('.wd-favorites [data-resume-appointment="'+old.id+'"]').click();
    const editor=page.frameLocator('iframe[data-widget-instance="widget-1"]');
    await editor.locator('#afScrim.open').waitFor();await editor.locator('#afDicht').click();
    await editor.locator('body').evaluate(()=>document.querySelector('#nieuwBtn').click());
    await editor.locator('#afScrim.open').waitFor();
    await editor.locator('#afTitel').fill('Nieuwe vertrekafspraak');await editor.locator('#afDatum').fill(day);
    await editor.locator('#afTijd').fill('11:30');await editor.locator('#afNotitie').fill('Privé verstuurde inhoud');
    await page.evaluate(()=>{window.agendaSignals=[];document.addEventListener('rtg-widget-changed',e=>agendaSignals.push(e.detail));});
    let arrive,release,finish;const received=new Promise(r=>arrive=r),gate=new Promise(r=>release=r),done=new Promise(r=>finish=r);
    const handler=async route=>{const response=await route.fetch();arrive();await gate;await route.fulfill({response});finish();};
    await page.route('**/api/agenda/bewaar',handler);
    try{
      await editor.locator('#afBewaar').click();await received;
      assert.deepEqual(await page.evaluate(()=>agendaSignals),[]);
      await editor.locator('#afNotitie').fill('Privé vervolg nog niet ingestuurd');
      release();await done;await page.unroute('**/api/agenda/bewaar',handler);
    }finally{release();}
    await page.waitForFunction(()=>window.agendaSignals.length===1);
    const made=(await api('agenda/mijn-lijst',{},token)).items.filter(x=>x.titel==='Nieuwe vertrekafspraak');
    assert.equal(made.length,1);const id=made[0].id;
    await page.waitForFunction(id=>!!document.querySelector('.wd-favorites [data-resume-appointment="'+id+'"]'),id);
    await page.waitForFunction(id=>RTGEdgeRahulzicht.lees(window)?.context?.verwijzingen?.[0]?.id===id,id);
    const projection=await page.evaluate(()=>RTGEdgeRahulzicht.lees(window).context);
    assert.doesNotMatch(JSON.stringify(projection),/Privé|verstuurde inhoud|vervolg nog/);
    const frame=page.frames().find(f=>f.url().includes('/apps/agenda.html'));
    assert.equal(new URL(frame.url()).searchParams.get('afspraak'),id);
    assert.equal(await frame.title(),'Nieuwe vertrekafspraak');
    assert.equal(await editor.locator('#afScrim.open').count(),1);
    assert.equal(await editor.locator('#afNotitie').inputValue(),'Privé vervolg nog niet ingestuurd');
    assert.deepEqual(await page.evaluate(()=>agendaSignals),[{id:'agenda'}]);
    assert.equal(await editor.locator('#afWeg').isVisible(),true);
    assert.equal(await editor.locator('#afMeet').isVisible(),true);
    await editor.locator('#afCode').fill(code);await editor.locator('#afNodig').click();
    await page.waitForFunction(()=>window.agendaSignals.length===2);
    await editor.locator('#afDeelnemers').getByText(code).waitFor();
    assert.equal((await api('agenda/mijn-lijst',{},peer.token)).items.length,1);
    assert.equal(await editor.locator('#afNotitie').inputValue(),'Privé vervolg nog niet ingestuurd');
    // Vervolgbewaring blijft dezelfde bron; de widget leest de nieuwe tijd.
    await editor.locator('#afTijd').fill('12:45');await editor.locator('#afBewaar').click();
    await editor.locator('#afScrim.open').waitFor({state:'hidden'});
    await page.waitForFunction(()=>document.querySelector('.wd-favorites').textContent.includes('12:45'));
    const saved=(await api('agenda/mijn-lijst',{},token)).items.filter(x=>x.titel==='Nieuwe vertrekafspraak');
    assert.equal(saved.length,1);assert.equal(saved[0].id,id);assert.equal(saved[0].notitie,'Privé vervolg nog niet ingestuurd');
    const conflict=await frame.evaluate(id=>RTGAgenda.api('bewaar',{id,revisie:1,titel:'Oud verzoek'}),id);
    assert.equal(conflict.status,409);assert.equal((await page.evaluate(()=>agendaSignals)).length,3);
    await frame.evaluate(()=>RTGAgenda.api('mijn-lijst'));
    assert.equal((await page.evaluate(()=>agendaSignals)).length,3,'geen ververslus bij lezen');
    const removed=await frame.evaluate(id=>RTGAgenda.api('verwijder',{id}),id);assert.equal(removed.status,200);
    await page.waitForFunction(id=>!document.querySelector('.wd-favorites [data-resume-appointment="'+id+'"]'),id);
    assert.deepEqual(await page.evaluate(()=>agendaSignals),[{id:'agenda'},{id:'agenda'},{id:'agenda'},{id:'agenda'}]);
    assert.deepEqual(errors,[]);await ctx.close();
  }finally{if(browser)await browser.close();if(srv)await h.stop(srv.child);fs.rmSync(tmp,{recursive:true,force:true});}
});
