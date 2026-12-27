/* De vorm van het beginscherm in de leden-app (WERELD.md,
   public/ds/componenten/begin.css), op telefoon, tablet en desktop.

   Wat deze toets eist:
   1. zonder open blad staat er geen lege rij bladen, en met een blad wel;
   2. de bovenbalk bedekt geen tekst en de grond loopt door tot onder de Edge;
   3. er is geen zijwaartse scroll, en de laatste wereld komt vrij van de Edge;
   4. kiest iemand in de Edge een weergave, dan kleuren het beginscherm, de
      bovenbalk en Uw ruimte mee, en blijft elke tekst daarin leesbaar;
   5. de Edge staat onderaan, ook als de app traag bouwt. */
'use strict';
const { edgeUit } = require('./lib/edge-uit');
const test = require('node:test'), assert = require('node:assert/strict');
const h = require('./helper');
const pw = h.laadPlaywright();
const BALK = '.ds-edge--gast .ds-edge__balk', LIPPEN = '.ds-edge--gast .ds-edge__mond';

/* Contrast van zichtbare tekst en iconen op de grond van hun eigen vlak. */
function leesbaar() {
  const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const rgb = k => { c.clearRect(0, 0, 1, 1); c.fillStyle = k; c.fillRect(0, 0, 1, 1); return [...c.getImageData(0, 0, 1, 1).data]; };
  const licht = k => { const [r, g, b] = k.slice(0, 3).map(x => { x /= 255; return x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
  const uit = [];
  for (const [vlak, delen, eis] of [['.ds-appkop', '.rtg-v4-brand,.rtg-v4-icon', 4.5],
    ['.ds-ruimte', '.cmd-nav button,.cmd-bankvoet button,h2,h3,.rtg-ss-open-rahul,.rtg-ss-personalize,.rtg-ss-quick-door,.rtg-module-primary,.rtg-ss-profile-edit', 4.5]]) {
    for (const n of document.querySelector(vlak).querySelectorAll(delen)) {
      if (!n.getClientRects().length) continue;
      let g = n; while (g && rgb(getComputedStyle(g).backgroundColor)[3] < 255) g = g.parentElement;
      const [a, b] = [licht(rgb(getComputedStyle(n).color)), licht(rgb(getComputedStyle(g).backgroundColor))].sort((x, y) => y - x);
      const maat = (a + .05) / (b + .05);
      if (maat < eis) uit.push(n.className + ' ' + n.textContent.trim().slice(0, 20) + ' ' + maat.toFixed(2));
    }
  }
  return uit;
}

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
        await page.locator(LIPPEN).waitFor({ timeout: 30000 });
        await page.waitForSelector('.ds-begin .ds-begin__wereld');
        await h.wachtTot(page, () => document.querySelector('.rtg-v4-header')?.getBoundingClientRect().height > 40, null, { wat: 'de bovenbalk' });
        const m = await page.evaluate(balk => {
          const b = document.querySelector('.ds-begin'), v = q => document.querySelector(q).getBoundingClientRect();
          const boven = { rij: getComputedStyle(document.querySelector('.ds-command-tabs')).display, kop: v('.rtg-v4-header').bottom, merk: v('.ds-begin__merk').top,
            vlak: v('.ds-begin').top, onder: v('.ds-begin').bottom, dwars: b.scrollWidth - b.clientWidth, veld: v('.ds-begin__rahul').height };
          b.scrollTop = b.scrollHeight;
          const w = [...document.querySelectorAll('.ds-begin__wereld')];
          return { ...boven, aantal: w.length, laatste: w.at(-1).getBoundingClientRect().bottom, edge: v(balk).top };
        }, LIPPEN);
        const uit = breed + ' px: ' + JSON.stringify(m);
        assert.equal(m.rij, 'none', 'een lege rij bladen neemt ruimte in, ' + uit);
        assert.ok(m.vlak <= m.kop && m.merk >= m.kop + 16, 'de bovenbalk sluit niet aan of bedekt de eerste regel, ' + uit);
        assert.ok(m.onder >= hoog, 'de grond stopt boven de onderrand, ' + uit);
        assert.equal(m.dwars, 0, 'zijwaartse scroll, ' + uit);
        assert.ok(m.veld >= 44, 'het Rahul-veld is te laag, ' + uit);
        const lip = await page.evaluate(q => { const k = document.querySelector(q), r = k.getBoundingClientRect(), i = k.firstElementChild.getBoundingClientRect(); return { midden: i.x + i.width / 2, breed: i.width, raak: Math.min(r.width, r.height) }; }, LIPPEN);
        assert.ok(Math.abs(lip.midden - breed / 2) <= 1 && lip.breed <= 40 && lip.raak >= 44, 'de lippen staan scheef, zijn te groot of te klein om te raken, ' + breed + ' px: ' + JSON.stringify(lip));
        assert.equal(m.aantal, 4); assert.ok(m.laatste <= m.edge, 'de Edge bedekt de laatste wereld, ' + uit);

        if (breed === 390) {
          const grond = () => page.evaluate(() => getComputedStyle(document.querySelector('.ds-begin')).backgroundColor);
          const licht = await grond();
          await edgeUit(page); await page.click(BALK + ' [data-ds-edge="rahul"]');
          await page.click('.ds-edge--gast [data-ds-weergave-kies="rtg"]');
          assert.equal(await page.getAttribute('.ds-begin', 'data-ds-weergave'), 'rtg');
          assert.notEqual(await grond(), licht, 'het beginscherm kleurt niet mee');
          await page.evaluate(() => { window.RTGDs.edgeScherm.sluit(); document.getElementById('rtgCommand').__rtgSecondScreen.setState('panel'); });
          await page.locator('.ds-ruimte .rtg-ss-personal-intro h2').waitFor();
          for (const w of ['licht', 'donker', 'rtg']) {
            await page.evaluate(x => window.RTGDs.weergave(x), w);
            const slecht = await page.evaluate(leesbaar);
            assert.deepEqual(slecht, [], w + ': te weinig contrast in de bovenbalk of Uw ruimte');
          }
          assert.equal(await page.locator('.ds-ruimte .cmd-bankvoet [data-deur="rahul"]').isVisible(), false, 'Rahul staat twee keer in Uw ruimte');
          await page.reload({ waitUntil: 'domcontentloaded' });
          await page.waitForSelector('.ds-begin[data-ds-weergave="rtg"]');
          await page.locator(LIPPEN).waitFor({ timeout: 30000 });
          await page.locator('.ds-begin__wereld[data-world="travel"]').click();
          await page.waitForSelector('.ds-command-tab');
          assert.equal(await page.locator('.ds-command-tabs').isVisible(), true, 'met een open blad staat de rij er wel');
          assert.equal(await page.locator('.ds-begin').count(), 0);
        }
        assert.deepEqual(fouten, [], breed + ' px');
        await ctx.close();
      }
      /* Een trage start: de Edge is er eerder dan het binnenvlak dat de rest
         van het document opneemt. Hij mag daar niet in verhuizen, want dan
         meet hij zijn onderrand aan dat vlak en zweeft hij boven de rand. */
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
      const page = await ctx.newPage();
      await page.setContent('<body><section class="ds-edge-command"></section><main>inhoud</main></body>');
      await page.addScriptTag({ path: require('node:path').join(__dirname, '../public/shared/interface/world-desktop-surface.js') });
      const plek = await page.evaluate(() => { window.RTGDesktopSurface.prepare(); return [document.querySelector('.ds-edge-command').parentNode.tagName, document.querySelector('main').parentNode.className]; });
      assert.deepEqual(plek, ['BODY', 'wd-page'], 'de Edge verhuist mee in het binnenvlak');
      await ctx.close();
    } finally { if (browser) await browser.close(); await h.stop(srv); }
  });
