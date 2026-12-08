'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helper');
const pw = h.laadPlaywright();

test('Edge command center: real member directory, independent Travel pane, keyboard and responsive layout',
  { skip: h.geenBrowser(pw), timeout: 240000 }, async () => {
    const srv = await h.startServer({ env: { SMTP_URL: '', RTG_EXTERNE_AI_UIT: '1' } });
    let browser;
    try {
      const post = async (route, body, token) => {
        const r = await fetch(srv.base + route, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body) });
        assert.equal(r.status, 200, route); return r.json();
      };
      const member = await post('/api/auth/register', { name: 'Edge Proef', email: 'edge-' + Date.now() + '@voorbeeld.test', password: 'geheim12345', geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' });
      const onboarding = await post('/api/onboarding/status', {}, member.token);
      await post('/api/onboarding/teken', { naam: 'Edge Proef', akkoord: true, contractVersion: onboarding.contract.versie }, member.token);
      browser = await pw.chromium.launch(h.browserOpties(pw));
      const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, serviceWorkers: 'block', reducedMotion: 'reduce' });
      await context.addInitScript(token => {
        localStorage.setItem('rtg_member_token', token); localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1');
      }, member.token);
      const page = await context.newPage(), errors = []; h.letOpFouten(page, errors);
      await page.goto(srv.base + '/apps/app.html?pas=rtg', { waitUntil: 'domcontentloaded' });
      await page.locator('.ds-edge-command__nav').waitFor({ timeout: 30000 });
      await page.waitForFunction(() => !!window.RTGEdgeDirectory);
      await page.waitForFunction(() => document.querySelectorAll('.ds-edge-command__dock svg').length === 4);
      assert.deepEqual(await page.locator('.ds-edge-command__dock [data-edge-icon]').evaluateAll(buttons =>
        buttons.map(button => ({ text: button.textContent.trim(), name: button.getAttribute('aria-label'), title: button.title }))),
      ['Home', 'Zoeken', 'Tweede scherm', 'Instellingen'].map(name => ({ text: '', name, title: name })));
      assert.ok(await page.evaluate(() => RTGEdgeDirectory.search('').length > 30));
      await page.getByRole('button', { name: 'Open persoonlijk commandocentrum', exact: true }).click();
      const dialog = page.locator('.ds-edge-command__dialog');
      await dialog.getByRole('searchbox').fill('world:travelos');
      assert.equal(await dialog.locator('[data-edge-result="world:travelos"]').count(), 1);
      await dialog.getByRole('searchbox').press('Enter');
      await page.screenshot({ path: '/tmp/rtg-edge-before-pin.png' });
      await page.frameLocator('.ds-command-main-selected iframe').locator('.ds-cover__wereld').waitFor({ timeout: 30000 });
      await page.keyboard.press('Control+k');
      await dialog.getByRole('button', { name: 'Deze taak in Edge', exact: true }).click();
      await page.locator('.ds-command-edge-pane').waitFor();
      await page.evaluate(() => { window.preservedEdgeFrame = document.querySelector('.ds-command-edge-pane iframe'); RTGCommand.open('/apps/ik.html', 'Mijn account'); });
      await page.frameLocator('.ds-command-main-selected iframe').locator('#instellingenZoek').waitFor({ state: 'visible', timeout: 30000 });
      for (const width of [1440, 834, 390]) {
        await page.setViewportSize({ width, height: 1000 });
        await page.screenshot({ path: '/tmp/rtg-edge-' + width + '.png' });
        await page.locator('.ds-edge-command').screenshot({ path: '/tmp/rtg-edge-balk-' + width + '.png' });
        const geometry = await page.evaluate(() => {
          const edge = document.querySelector('.ds-command-edge-pane').getBoundingClientRect();
          const bar = document.querySelector('.ds-edge-command').getBoundingClientRect();
          const main = document.querySelector('.ds-command-main-selected iframe').getBoundingClientRect();
          return { edge: { x: edge.x, y: edge.y, width: edge.width, bottom: edge.bottom }, bar: { x: bar.x, y: bar.y, width: bar.width, bottom: bar.bottom }, main: { width: main.width, height: main.height, bottom: main.bottom }, viewport: innerWidth,
            dockBackground: getComputedStyle(document.querySelector('.ds-edge-command__dock')).backgroundImage,
            iconOpacity: [...document.querySelectorAll('.ds-edge-command__dock [data-edge-icon] svg')].map(icon => getComputedStyle(icon).opacity),
            layout: ['.ds-command-main','.ds-command-surfaces','.ds-command-main-selected','.ds-command-frame'].map(s => { const n=document.querySelector(s),c=getComputedStyle(n); return {s,rect:n.getBoundingClientRect().toJSON(),padding:c.padding,box:c.boxSizing,height:c.height,display:c.display,grid:c.gridTemplateRows,variable:c.getPropertyValue('--ds-edge-screen-height')}; }),
            sameFrame: window.preservedEdgeFrame === document.querySelector('.ds-command-edge-pane iframe'), overflow: document.documentElement.scrollWidth > innerWidth };
        });
        assert.equal(geometry.sameFrame, true);
        assert.equal(geometry.overflow, false, JSON.stringify(geometry));
        assert.ok(geometry.bar.width >= width - 1 && geometry.bar.x === 0, JSON.stringify(geometry));
        assert.ok(geometry.main.width > 100 && geometry.main.height >= 120, JSON.stringify(geometry));
        assert.ok(geometry.main.bottom <= geometry.edge.y + 4, JSON.stringify(geometry));
        assert.ok(geometry.edge.bottom <= geometry.bar.y + 4, JSON.stringify(geometry));
        assert.match(geometry.dockBackground, /edge-painted-20261114\/texture\.jpg/, 'de geschilderde Edge-achtergrond blijft op ' + width + 'px aanwezig');
        assert.deepEqual(geometry.iconOpacity, ['1', '1', '1', '1'], 'de vier Edge-iconen blijven op ' + width + 'px volledig zichtbaar');
      }
      await page.getByRole('button', { name: 'Wisselen', exact: true }).click();
      assert.equal(await page.evaluate(() => window.preservedEdgeFrame === document.querySelector('.ds-command-main-selected iframe')), true);
      await page.getByRole('button', { name: 'Home', exact: true }).click();
      assert.equal(await page.locator('.ds-command-edge-pane').count(), 1, 'Home behoudt de onafhankelijke Edge-taak');
      assert.deepEqual(errors, []);
      await context.close();
    } finally { if (browser) await browser.close(); await h.stop(srv); }
  });
