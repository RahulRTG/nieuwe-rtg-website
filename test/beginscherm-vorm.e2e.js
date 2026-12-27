/* De vorm van het beginscherm in de leden-app (WERELD.md,
   public/ds/componenten/begin.css), op telefoon, tablet en desktop.

   Wat deze toets eist:
   1. zonder open blad staat er geen lege rij bladen, en met een blad wel;
   2. de bovenbalk bedekt geen tekst en de grond loopt door tot onder de Edge;
   3. er is geen zijwaartse scroll, en de laatste wereld komt vrij van de Edge;
   4. kiest iemand in de Edge een weergave, dan kleurt het beginscherm mee. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const h = require('./helper');
const pw = h.laadPlaywright();
const BALK = '.ds-edge--gast .ds-edge__balk';

test('het beginscherm: geen lege rij, niets achter de bovenbalk, en de weergave volgt de Edge',
  { skip: h.geenBrowser(pw), timeout: 240000 }, async () => {
    const srv = await h.startServer({ env: { SMTP_URL: '', RTG_EXTERNE_AI_UIT: '1' } });
    let browser;
    try {
      const post = async (route, body, token) => {
        const r = await fetch(srv.base + route, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body) });
        assert.equal(r.status, 200, route); return r.json();
      };
      const lid = await post('/api/auth/register', { name: 'Begin Proef', email: 'begin-' + Date.now() + '@voorbeeld.test', password: 'geheim12345', geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' });
      const onb = await post('/api/onboarding/status', {}, lid.token);
      await post('/api/onboarding/teken', { naam: 'Begin Proef', akkoord: true, contractVersion: onb.contract.versie }, lid.token);
      browser = await pw.chromium.launch(h.browserOpties(pw));
      for (const [breed, hoog] of [[320, 640], [390, 844], [820, 1100], [1440, 900]]) {
        const ctx = await browser.newContext({ viewport: { width: breed, height: hoog }, serviceWorkers: 'block', reducedMotion: 'reduce' });
        await ctx.addInitScript(t => { localStorage.setItem('rtg_member_token', t); localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, lid.token);
        const page = await ctx.newPage(), fouten = h.letOpFouten(page, []);
        await page.goto(srv.base + '/apps/app.html?pas=rtg', { waitUntil: 'domcontentloaded' });
        await page.locator(BALK).waitFor({ timeout: 30000 });
        await page.waitForSelector('.ds-begin .ds-begin__wereld');
        await h.wachtTot(page, () => document.querySelector('.rtg-v4-header')?.getBoundingClientRect().height > 40, null, { wat: 'de bovenbalk' });
        const m = await page.evaluate(balk => {
          const b = document.querySelector('.ds-begin'), v = q => document.querySelector(q).getBoundingClientRect();
          const boven = { rij: getComputedStyle(document.querySelector('.ds-command-tabs')).display, kop: v('.rtg-v4-header').bottom, merk: v('.ds-begin__merk').top,
            vlak: v('.ds-begin').top, onder: v('.ds-begin').bottom, dwars: b.scrollWidth - b.clientWidth, veld: v('.ds-begin__rahul').height };
          b.scrollTop = b.scrollHeight;
          const w = [...document.querySelectorAll('.ds-begin__wereld')];
          return { ...boven, aantal: w.length, laatste: w.at(-1).getBoundingClientRect().bottom, edge: v(balk).top };
        }, BALK);
        const uit = breed + ' px: ' + JSON.stringify(m);
        assert.equal(m.rij, 'none', 'een lege rij bladen neemt ruimte in, ' + uit);
        assert.ok(m.vlak <= m.kop && m.merk >= m.kop + 16, 'de bovenbalk sluit niet aan of bedekt de eerste regel, ' + uit);
        assert.ok(m.onder >= hoog, 'de grond stopt boven de onderrand, ' + uit);
        assert.equal(m.dwars, 0, 'zijwaartse scroll, ' + uit);
        assert.ok(m.veld >= 44, 'het Rahul-veld is te laag, ' + uit);
        assert.equal(m.aantal, 4); assert.ok(m.laatste <= m.edge, 'de Edge bedekt de laatste wereld, ' + uit);

        if (breed === 390) {
          const grond = () => page.evaluate(() => getComputedStyle(document.querySelector('.ds-begin')).backgroundColor);
          const licht = await grond();
          await page.click(BALK + ' [data-ds-edge="rahul"]');
          await page.click('.ds-edge--gast [data-ds-weergave-kies="rtg"]');
          assert.equal(await page.getAttribute('.ds-begin', 'data-ds-weergave'), 'rtg');
          assert.notEqual(await grond(), licht, 'het beginscherm kleurt niet mee');
          await page.reload({ waitUntil: 'domcontentloaded' });
          await page.waitForSelector('.ds-begin[data-ds-weergave="rtg"]');
          await page.locator(BALK).waitFor({ timeout: 30000 });
          await page.locator('.ds-begin__wereld[data-world="travel"]').click();
          await page.waitForSelector('.ds-command-tab');
          assert.equal(await page.locator('.ds-command-tabs').isVisible(), true, 'met een open blad staat de rij er wel');
          assert.equal(await page.locator('.ds-begin').count(), 0);
        }
        assert.deepEqual(fouten, [], breed + ' px');
        await ctx.close();
      }
    } finally { if (browser) await browser.close(); await h.stop(srv); }
  });
