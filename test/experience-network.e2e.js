'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const h = require('./helper'), pw = h.laadPlaywright();
test('netwerkplan op mobiel en desktop: zoeken, kiezen, bevestigen, bewaren en herstel zonder AI',
  { skip: h.geenBrowser(pw), timeout: 180000 }, async t => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-network-browser-'));
    const srv = await h.startServer({ env: { SMTP_URL: '', RTG_AI_UIT: '1', RTG_DATA_DIR: tmp } }); let browser;
    try {
      const response = await fetch(srv.base + '/api/auth/register', { method: 'POST',
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Netwerkbrowser',
          email: 'network-browser@rtg.test', phone: '0612345678', password: 'geheim123', geboortedatum: '1990-01-01', tier: 'rtg' }) });
      const { token } = await response.json(); assert.ok(token);
      h.maakBetaaldRtgTestaccount(tmp, 'network-browser@rtg.test');
      browser = await pw.chromium.launch(h.browserOpties(pw));
      for (const width of [390, 1440]) await t.test('breedte ' + width, async () => {
        const context = await browser.newContext({ viewport: { width, height: 900 }, serviceWorkers: 'block' });
        await context.addInitScript(tok => { localStorage.setItem('rtg_member_token', tok);
          localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, token);
        const page = await context.newPage(), errors = []; page.setDefaultTimeout(12000); h.letOpFouten(page, errors);
        await page.goto(srv.base + '/apps/rtg.html', { waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() => window.RTGExperience && window.RTGExperience.bootstrap());
        await h.wachtOpSchil(page);
        await page.getByRole('button', { name: 'Open Edge', exact: true }).click();
        await require('./edge-weergave-helper').openSysteemMenu(page);
        await page.getByRole('button', { name: 'Context en aandacht', exact: true }).click();
        const dialoog = page.getByRole('dialog', { name: 'Context en aandacht', exact: true });
        for (const thema of ['licht', 'donker', 'bordeaux']) {
          await page.evaluate(t => { document.documentElement.dataset.dsWeergave = t; document.body.dataset.dsWeergave = t; }, thema);
          const beeld = await dialoog.evaluate(el => {
            const s = getComputedStyle(el), r = el.getBoundingClientRect();
            const lum = rgb => rgb.match(/[\d.]+/g).slice(0,3).map(Number).map(v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }).reduce((n,v,i) => n + v * [.2126,.7152,.0722][i], 0);
            const a = lum(s.color), b = lum(s.backgroundColor);
            return { contrast: (Math.max(a,b)+.05)/(Math.min(a,b)+.05), x: r.x, right: r.right,
              bottom: r.bottom, top: r.top, radius: parseFloat(s.borderRadius),
              controls: [...el.querySelectorAll('button,select')].filter(n => n.getClientRects().length).map(n => n.getBoundingClientRect().height) };
          });
          assert.ok(beeld.contrast >= 4.5 && beeld.radius > 0, thema + ': ' + JSON.stringify(beeld));
          assert.ok(beeld.x >= 0 && beeld.right <= width && beeld.top >= 0 && beeld.bottom <= 900, JSON.stringify(beeld));
          assert.ok(beeld.controls.every(h => h >= 44), 'aanraakdoelen: ' + JSON.stringify(beeld));
          const map = path.join(__dirname, '../artifacts/experience'); fs.mkdirSync(map, {recursive: true});
          await page.screenshot({path: path.join(map, 'context-' + thema + '-' + width + '.png')});
        }
        await page.getByRole('button', { name: 'Stel samen', exact: true }).click();
        const form = page.locator('form').filter({ has: page.locator('[name="network-title"]') });
        await form.locator('[name="network-title"]').fill('Plan ' + width);
        await form.locator('[name="network-needs"][value="product"]').check();
        await form.getByRole('button', { name: 'Zoek mogelijkheden' }).click();
        await form.locator('[name="network-choice-product"]').first().check();
        await form.getByRole('button', { name: 'Controleer en bewaar' }).click();
        await form.getByRole('button', { name: 'Bevestig en bewaar' }).click();
        await form.getByRole('link', { name: 'Open Mijn lijsten' }).waitFor();
        assert.match(await form.innerText(), /is bewaard/);
        assert.equal(await page.locator('.xp-dialog').evaluate(n => n.scrollWidth <= n.clientWidth + 1), true);
        const out = path.join(__dirname, '../artifacts/experience'); fs.mkdirSync(out, { recursive: true });
        await page.screenshot({ path: path.join(out, 'network-' + width + '.png') });
        // Offline zoeken behoudt invoer en kan na herstel opnieuw worden gedaan.
        await form.locator('[name="network-city"]').fill('Onbekende plaats');
        await context.setOffline(true); await form.getByRole('button', { name: 'Zoek mogelijkheden' }).click();
        await page.waitForFunction(() => !document.querySelector('[name="network-title"]').closest('form').querySelector('[type="submit"]').disabled);
        assert.equal(await form.locator('[name="network-title"]').inputValue(), 'Plan ' + width);
        await context.setOffline(false); await form.getByRole('button', { name: 'Zoek mogelijkheden' }).click();
        await form.getByText('Nog geen passend aanbod op deze plaats.').waitFor();
        // Dezelfde open dialoog mag na uitloggen geen vorige context behouden.
        await page.evaluate(() => { localStorage.removeItem('rtg_member_token'); window.dispatchEvent(new Event('focus')); });
        assert.equal(await page.locator('.xp-dialog').isVisible(), false);
        assert.equal(await page.evaluate(() => window.RTGExperience.bootstrap()), null);
        assert.equal(await page.evaluate(() => window.RTGExperience.menuActie()), null);
        assert.deepEqual(errors, []); await context.close();
      });
    } finally { if (browser) await browser.close(); await h.stopHard(srv.child); fs.rmSync(tmp, { recursive: true, force: true }); }
  });
