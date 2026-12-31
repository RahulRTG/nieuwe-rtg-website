/* De operationele toestelmodule in echte tabbladen: dezelfde sleutel en geen
   bewijs voor een opslagtransactie die niet vastgelegd is. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { startServer, stop, browserOpties, geenBrowser } = require('./helper');
const { laadBrowser } = require('./browser');
const pw = laadBrowser();
test('toestelsleutel blijft gelijk over tabbladen en over herladen; opslagabort geeft geen bewijs',
  { skip: geenBrowser(pw), timeout: 60000 }, async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-sleutelopslag-'));
    let srv, browser;
    try {
      srv = await startServer({ env: { RTG_DATA_DIR: dir, SMTP_URL: '' } });
      browser = await pw.chromium.launch(browserOpties());
      const ctx = await browser.newContext(), pages = [];
      let aantal = 0, vrij;
      const wacht = new Promise(resolve => { vrij = resolve; });
      await ctx.exposeBinding('rtgTestBarrier', async () => { if (++aantal === 3) vrij(); await wacht; });
      for (let i = 0; i < 3; i++) {
        const page = await ctx.newPage();
        await page.goto(srv.base + '/site/404.html');
        await page.addScriptTag({ url: '/shared/toestelsleutel.js' });
        await page.evaluate(() => {
          const genereer = crypto.subtle.generateKey.bind(crypto.subtle);
          crypto.subtle.generateKey = async (...args) => { await window.rtgTestBarrier(); return genereer(...args); };
        });
        pages.push(page);
      }
      const bewijzen = await Promise.all(pages.map(page => page.evaluate(() => RTGToestel.bewijs('parallel'))));
      assert.equal(aantal, 3, 'alle tabbladen bereikten generatie voordat een sleutel bestond');
      assert.deepEqual(bewijzen[1].jwk, bewijzen[0].jwk);
      assert.deepEqual(bewijzen[2].jwk, bewijzen[0].jwk);
      const { klopt } = require('../server/kern/identiteit/toestelsleutels');
      for (const b of bewijzen) assert.equal(await klopt(b.jwk, 'parallel', Buffer.from(b.handtekening, 'base64url')), true);
      const page = pages[0];
      await page.reload();
      await page.addScriptTag({ url: '/shared/toestelsleutel.js' });
      assert.deepEqual((await page.evaluate(() => RTGToestel.bewijs('herladen'))).jwk, bewijzen[0].jwk);
      const exportWeigert = await page.evaluate(async () => {
        const paar = await new Promise((resolve, reject) => {
          const r = indexedDB.open('rtg-toestel', 1);
          r.onerror = () => reject(r.error);
          r.onsuccess = () => {
            const db = r.result, t = db.transaction('sleutels'), q = t.objectStore('sleutels').get('toestel-v1');
            q.onsuccess = () => resolve(q.result); t.oncomplete = () => db.close();
          };
        });
        try { await crypto.subtle.exportKey('jwk', paar.privateKey); return false; } catch (_) { return true; }
      });
      assert.equal(exportWeigert, true);
      assert.equal(await page.evaluate(() => RTGToestel.vergeet()), true);
      const abort = await page.evaluate(async () => {
        const put = IDBObjectStore.prototype.put;
        IDBObjectStore.prototype.put = function (...args) {
          const r = put.apply(this, args), t = this.transaction;
          r.addEventListener('success', () => t.abort());
          return r;
        };
        try { await RTGToestel.bewijs('mag-niet'); return false; } catch (_) { return true; }
        finally { IDBObjectStore.prototype.put = put; }
      });
      assert.equal(abort, true, 'geen handtekening voor een afgebroken opslagtransactie');
      const nieuw = await page.evaluate(() => RTGToestel.bewijs('opnieuw'));
      assert.notDeepEqual(nieuw.jwk, bewijzen[0].jwk);
      const wis = await page.evaluate(async () => {
        const del = IDBObjectStore.prototype.delete;
        IDBObjectStore.prototype.delete = function (...args) {
          const r = del.apply(this, args), t = this.transaction;
          r.addEventListener('success', () => t.abort());
          return r;
        };
        try { return await RTGToestel.vergeet(); }
        finally { IDBObjectStore.prototype.delete = del; }
      });
      assert.equal(wis, false, 'afgebroken verwijdering rapporteert geen succes');
      assert.deepEqual((await page.evaluate(() => RTGToestel.bewijs('behouden'))).jwk, nieuw.jwk);

      await ctx.close();
    } finally {
      if (browser) await browser.close();
      if (srv) await stop(srv);
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

test('toestelbewijs blijft op de eigen origin en veroorzaakt geen transportretry',
  { skip:geenBrowser(pw),timeout:60000 },async()=>{
    const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-bewijstransport-')); let srv,browser;
    try {
      srv=await startServer({ env:{ RTG_DATA_DIR:dir,SMTP_URL:'' } });
      browser=await pw.chromium.launch(browserOpties());
      const page=await browser.newPage(); await page.goto(srv.base+'/site/404.html');
      await page.evaluate(()=>{
        window.zendingen=[]; window.transportStuk=false;
        window.fetch=async(invoer,opties)=>{
          window.zendingen.push({ url:String(invoer),bewijs:new Headers(opties?.headers).get('RTG-Bezitsbewijs') });
          if(window.transportStuk) throw Error('synthetische transportfout');
          return new Response('{}');
        };
      });
      await page.addScriptTag({ url:'/shared/toestelsleutel.js' });
      const uit=await page.evaluate(async()=>{
        await fetch('https://ander.invalid/api/pay/stuur',{ method:'POST' });
        const buiten=zendingen.splice(0);
        transportStuk=true;
        try { await fetch('/api/pay/stuur',{ method:'POST' }); } catch(_) {}
        const netwerk=zendingen.splice(0);
        transportStuk=false;
        const sign=crypto.subtle.sign;
        crypto.subtle.sign=async()=>{ throw Error('synthetische tekenfout'); };
        try { await fetch('/api/pay/stuur',{ method:'POST' }); } finally { crypto.subtle.sign=sign; }
        return { buiten,netwerk,tekenen:zendingen.splice(0) };
      });
      assert.equal(uit.buiten.length,1);
      assert.equal(uit.buiten[0].bewijs,null,'geen toestelbewijs naar een andere origin');
      assert.equal(uit.netwerk.length,1,'transportfalen mag geen tweede verzending veroorzaken');
      assert.ok(uit.netwerk[0].bewijs);
      assert.deepEqual(uit.tekenen,[{ url:'/api/pay/stuur',bewijs:null }]);
    } finally {
      if(browser) await browser.close(); if(srv) await stop(srv);
      fs.rmSync(dir,{ recursive:true,force:true });
    }
  });
