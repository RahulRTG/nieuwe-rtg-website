/* Een laat documentantwoord behoort aan zijn oorspronkelijke openbeurt. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const h=require('./helper'),pw=h.laadPlaywright();
test('late documentantwoorden behouden het andere en opnieuw geopende werkstuk', {skip:h.geenBrowser(pw)},async()=>{
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-file-replies-'));let srv,browser;
  try {
    srv=await h.startServer({env:{RTG_DATA_DIR:tmp,SMTP_URL:'',RTG_EXTERNE_AI_UIT:'1'}});
    async function api(pad,body,token){const r=await fetch(srv.base+pad,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+(token||'')},body:JSON.stringify(body||{})});assert.equal(r.status,200);return r.json();}
    async function member(n){return api('/api/auth/register',{name:'Antwoordproef '+n,email:'antwoord'+n+'@voorbeeld.test',phone:'061234567'+n,password:'geheim123',geboortedatum:'1980-01-01',tier:'rtg'});}
    const user=await member(1),other=await member(2),token=user.token;
    const code=(await api('/api/state',{},other.token)).state.user.codename;
    async function upload(naam,tekst){return (await api('/api/bestanden/upload',{naam,dataUrl:'data:text/plain;base64,'+Buffer.from(tekst).toString('base64')},token)).id;}
    const a=await upload('Amsterdam.txt','Bron Amsterdam'),b=await upload('Rotterdam.txt','Bron Rotterdam');
    browser=await h.startBrowser(pw);const ctx=await browser.newContext({serviceWorkers:'block'});
    await ctx.addInitScript(t=>{localStorage.setItem('rtg_member_token',t);localStorage.setItem('rtg_lang','nl');localStorage.setItem('rtg_cookieinfo_v1','1');},token);
    const page=await ctx.newPage(),errors=h.letOpFouten(page,[]);
    await page.goto(srv.base+'/apps/bestanden.html?bestand='+a);await page.locator('#bkScrim.open').waitFor();
    await page.locator('#bkKijk').getByText('Bron Amsterdam').waitFor();
    // Vertraag alleen het antwoord. De echte serveractie heeft al plaatsgevonden.
    async function hold(pad){
      await page.evaluate(pad=>{
        const method=pad==='mijn'?'laad':'api',call=RTGBestanden[method];
        window.__heldReady=false;window.__releaseHeld=null;
        RTGBestanden[method]=function(p,b){
          const result=call(p,b);if(method==='api'&&p!==pad)return result;
          RTGBestanden[method]=call;
          window.__heldReply=result.then(reply=>new Promise(resolve=>{window.__releaseHeld=()=>resolve(reply);window.__heldReady=true;}));
          return window.__heldReply;
        };
      },pad);
    }
    async function release(){await page.evaluate(async()=>{window.__releaseHeld();await window.__heldReply;});}
    async function switchTo(id){await page.locator('#bkDicht').click();await page.evaluate(id=>RTGBestandenPaneel.hervat(id),id);await page.locator('#bkScrim.open').waitFor();}
    await hold('wijzig');await page.locator('#bkNaam').fill('Amsterdam bewaard.txt');await page.locator('#bkBewaar').click();
    await page.waitForFunction(()=>window.__heldReady);await switchTo(b);await page.locator('#bkNaam').fill('Rotterdam eigen concept.txt');
    await release();
    assert.equal(await page.locator('#bkScrim.open').count(),1,'laat bewaren van A sluit B niet');
    assert.equal(await page.locator('#bkNaam').inputValue(),'Rotterdam eigen concept.txt');
    assert.equal((await api('/api/bestanden/mijn',{},token)).items.find(f=>f.id===a).naam,'Amsterdam bewaard.txt');
    await switchTo(a);await hold('deel');await page.locator('#bkCode').fill(code);await page.locator('#bkDeel').click();
    await page.waitForFunction(()=>window.__heldReady);await switchTo(b);assert.equal(await page.locator('#bkCode').inputValue(),'','ontvanger van A verhuist niet naar B');
    await page.locator('#bkCode').fill('Mijn volgende ontvanger');await release();
    assert.equal(await page.locator('#bkCode').inputValue(),'Mijn volgende ontvanger');
    assert.equal(await page.locator('#bkGedeeld').textContent(),'');
    assert.equal(await page.evaluate(()=>RTGBestandenPaneel.huidig().gedeeldMet.length),0);
    // Ook hetzelfde bron-id opnieuw openen is een andere openbeurt.
    await page.locator('#bkDicht').click();await hold('haal');
    await page.evaluate(id=>RTGBestandenPaneel.hervat(id),a);await page.waitForFunction(()=>window.__heldReady);
    await switchTo(a);await page.locator('#bkKijk').getByText('Bron Amsterdam').waitFor();await release();
    assert.equal(await page.locator('#bkKijk pre').count(),1,'oude preview wordt niet aan heropend document toegevoegd');
    // Een download uit een gesloten paneel mag niet alsnog starten.
    await page.evaluate(()=>{window.__downloads=0;const click=HTMLAnchorElement.prototype.click;HTMLAnchorElement.prototype.click=function(){if(this.download)window.__downloads++;return click.call(this);};});
    await hold('haal');
    await page.locator('#bkHaal').click();await page.waitForFunction(()=>window.__heldReady);await switchTo(b);await release();
    assert.equal(await page.evaluate(()=>window.__downloads),0);
    assert.equal(await page.evaluate(()=>RTGBestandenPaneel.huidig().id),b);
    // Een hervatverzoek dat nog leest, mag na een nieuwere paneelkeuze niet terugkomen.
    await page.locator('#bkDicht').click();await hold('mijn');
    await page.evaluate(id=>{window.__resume=RTGBestandenPaneel.hervat(id);},a);
    await page.waitForFunction(()=>window.__heldReady);
    await page.evaluate(id=>{RTGBestandenPaneel.open(id);RTGBestandenPaneel.sluit();},b);
    await release();assert.equal(await page.evaluate(()=>window.__resume),false);
    assert.equal(await page.locator('#bkScrim.open').count(),0);
    assert.deepEqual(errors,[]);await ctx.close();
  }finally{if(browser)await browser.close();if(srv)await h.stop(srv.child);fs.rmSync(tmp,{recursive:true,force:true});}
});
