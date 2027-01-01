/* EEN RAHUL, OOK IN CAMERA, GEMEENTE, MALL, MUZIEK, OVERHEID EN UITGAAN (EDGE.md par. 16.5).
   Deze zes hadden een eigen vraagvak dat alleen tekst toonde: een voorstel dat op uw
   bevestiging wachtte, zag u daar niet. Hier staat vast dat de vraag bij de ene Rahul
   komt en het voorstel met zijn knop in beeld staat, zonder dat er iets is uitgevoerd. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), path = require('path');
const { startServer, stop, laadPlaywright, browserOpties, geenBrowser, letOpFouten } = require('./helper');
const pw = laadPlaywright(), skip = geenBrowser(pw), ZES = ['camera', 'gemeente', 'mall', 'muziek', 'overheid', 'uitgaan'];

test('geen van de zes heeft nog een eigen lijn naar Rahul', () => {
  for (const app of ZES) assert.doesNotMatch(fs.readFileSync(path.join(__dirname, '../public/apps', app + '.html'), 'utf8'), /\/api\/fluister|rahulsheet|rahulFab/, app);
});

test('een voorstel van Rahul is in alle zes te zien en te bevestigen', { skip }, async () => {
  const srv = await startServer({ env: { SMTP_URL: '', RTG_AI_UIT: '1' } });
  const browser = await pw.chromium.launch(browserOpties(pw));
  try {
    const { token } = await fetch(srv.base + '/api/auth/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Een Ingang', email: 'ei-' + Date.now() + '@voorbeeld.test', password: 'geheim12345', geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' }) }).then(r => r.json());
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', reducedMotion: 'reduce', locale: 'nl-NL' });
    await ctx.addInitScript(t => { localStorage.setItem('rtg_member_token', t); localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, token);
    /* De spraakherkenning zelf hoort bij shared/spraak.js; hier telt wat er daarna gebeurt. */
    await ctx.route('**/shared/spraak.js*', r => r.fulfill({ contentType: 'text/javascript', body: "window.Spraak={koppel:function(el,o){if(el)el.onclick=function(){o.opTekst('Regel dit alstublieft voor mij')}}}" }));
    /* Het antwoord komt hier altijd voor de late openingsactie (focusNaOpen, 120 ms): die mag het
       voorstel niet meer uit beeld schuiven. Op een trage machine valt die volgorde vanzelf zo. */
    await ctx.addInitScript(() => { const echt = window.setTimeout, wacht = [];
      window.setTimeout = function (fn, ms, ...rest) { if (ms !== 120) return echt.call(window, fn, ms, ...rest); wacht.push(fn); return 0; };
      window.lateOpening = () => { const n = wacht.length; wacht.splice(0).forEach(fn => fn()); return n; }; });
    for (const app of ZES) {
      const page = await ctx.newPage(), fouten = letOpFouten(page, []), vragen = [], bevestigd = []; page.setDefaultTimeout(15000);
      await page.route('**/api/fluister', r => { vragen.push(r.request().postDataJSON()); return r.fulfill({ json: { ok: true, antwoord: 'Ik heb het klaargezet.', goedkeuringen: [{ id: 'proef-1', pad: '/api/proef', samenvatting: 'Voorstel voor ' + app }] } }); });
      page.on('request', r => { if (/doe\/bevestig/.test(r.url())) bevestigd.push(r.url()); });
      await page.goto(srv.base + '/apps/' + app + '.html', { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => window.RTGMetgezel && window.RTGMetgezel.rahul && window.RTGRahulTabHelpers && window.RTGRahulSession && window.RTGRahulApproval && window.RTGLiveTwin);
      const rahul = page.locator('.rtg-rahul-page');
      if (app === 'camera' || app === 'muziek') await page.locator('#micKnop').evaluate(el => el.click());
      else if (app === 'mall') { await page.locator('.mall-edge__lips').evaluate(el => el.click()); await rahul.waitFor(); await rahul.locator('.rtg-command-suggest button').first().click(); }
      else { await page.evaluate(() => { window.RTGMetgezel.rahul(); }); await rahul.waitFor(); await rahul.locator('.rtg-command-suggest button').first().click(); }
      await rahul.getByText('Ik heb het klaargezet.').waitFor();
      const knop = rahul.getByRole('button', { name: 'Controleer en bevestig: Voorstel voor ' + app });
      await knop.waitFor(); assert.ok(await page.evaluate(() => window.lateOpening()) > 0, app + ': de late openingsactie is geweest'); await page.waitForFunction(() => { const r = document.querySelector('[data-voorstel]').getBoundingClientRect(); return r.top > 0 && r.bottom < innerHeight - 70; });
      /* De knop vraagt eerst nog om een ja bij de exacte actie; wie nee zegt, doet niets. */
      let vraag = ''; page.once('dialog', d => { vraag = d.message(); d.dismiss(); }); await knop.click();
      await page.waitForFunction(() => true); assert.match(vraag, new RegExp('Voorstel voor ' + app));
      assert.equal(await rahul.locator('[data-approve]').evaluate(el => el.hidden), false, app + ': de bevestigknop hoort er te zijn');
      assert.equal(vragen.length, 1, app + ': precies een vraag'); assert.ok(vragen[0].context, app + ': de vraag draagt de context van het scherm');
      if (app === 'gemeente') assert.match(vragen[0].q, /lantaarn/); if (app === 'overheid') assert.match(vragen[0].q, /berichten/);
      assert.deepEqual(bevestigd, [], app + ': niets gebeurt zonder uw akkoord'); assert.deepEqual(fouten, [], app);
      assert.equal(new URL(page.url()).pathname, '/apps/' + app + '.html'); await page.close();
    }
    /* Tikken in plaats van typen: elke aangeboden handeling komt ook aan, ook op een ander tabblad. */
    let gebracht = 0;
    for (const app of ['gemeente', 'overheid', 'muziek']) {
      const page = await ctx.newPage(); page.setDefaultTimeout(15000);
      await page.goto(srv.base + '/apps/' + app + '.html', { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => window.RTGRahulBrengen && window.RTGMetgezel && window.RTGMetgezel.rahul && window.RTGRahulTabHelpers && window.RTGRahulSession && window.RTGRahulApproval && (document.querySelector('#tabs .tab') || document.querySelector('#muziekKies')));
      const open = () => page.evaluate(() => { window.RTGMetgezel.rahul(); }), knop = page.locator('.rtg-rahul-hier');
      await open(); await knop.first().waitFor(); const namen = await knop.allTextContents(); assert.ok(namen.length <= 3);
      for (let i = 0; i < namen.length; i++) {
        if (i) { await open(); await knop.nth(i).waitFor(); } await knop.nth(i).click();
        await page.waitForFunction(n => { const e = document.activeElement; return e.classList.contains('ds-aangewezen') && 'Breng me naar ' + e.textContent.trim() === n; }, namen[i]); gebracht++;
      }
      await page.close();
    }
    assert.ok(gebracht >= 6, 'er is ook echt getikt: ' + gebracht);
  } finally { await browser.close(); stop(srv.child); }
});
