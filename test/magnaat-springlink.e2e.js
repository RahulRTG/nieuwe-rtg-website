'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const h = require('./helper'), pw = h.laadPlaywright();
test('Magnaat houdt Naar de inhoud als eerste tabstop, ook zonder geladen desktoplaag',
  {skip:h.geenBrowser(pw)}, async () => {
    const srv = await h.startServer({env:{SMTP_URL:'',RTG_AI_UIT:'1'}});
    let browser;
    try {
      const r = await fetch(srv.base+'/api/auth/register',{method:'POST',headers:{'content-type':'application/json'},
        body:JSON.stringify({name:'Toetsenbord',email:'springlink@example.test',password:'geheim12345',geboortedatum:'1980-01-01'})});
      assert.equal(r.status,200); const {token} = await r.json();
      browser = await pw.chromium.launch(h.browserOpties(pw));
      for (const [width,desktop] of [[390,true],[1440,true],[1440,false]]) {
        const ctx = await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'});
        await ctx.addInitScript(t => {
          localStorage.setItem('rtg_member_token',t); localStorage.setItem('rtg_cookieinfo_v1','1');
        },token);
        const page = await ctx.newPage();
        if (!desktop) await page.route('**/shared/interface/world-desktop-surface.js*', r => r.abort());
        await page.goto(srv.base+'/apps/magnaat.html');
        await page.waitForSelector('.rtg-v4-header');
        await page.addStyleTag({url:srv.base+'/shared/rtg-magnaat-2026.css'});
        await page.evaluate(() => { if (document.activeElement instanceof HTMLElement) document.activeElement.blur(); });
        await page.keyboard.press('Tab');
        assert.equal(await page.evaluate(() => document.activeElement.matches('a.rtg-spring,a.wd-skip,a.skip')),true,
          width+': de springlink is de eerste bedienbare knop');
        await page.keyboard.press('Enter');
        assert.equal(await page.evaluate(() => {
          const target = document.activeElement;
          return target.matches('main,[role="main"],.wd-page') && target.getClientRects().length > 0;
        }),true,width+': activeren brengt de focus naar de echte inhoud');
        await ctx.close();
      }
    } finally { if(browser) await browser.close(); await h.stop(srv.child); }
  });
