'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { startServer, stop, postJson, laadPlaywright, browserOpties, geduld, edgeBediening } = require('./helper');

test('Heritage context returns through real navigation without writes', async t => {
  const server = await startServer({env:{SMTP_URL:''}}), pw = laadPlaywright();
  let browser;
  try {
    const login = await postJson(server.base)('/api/auth/login', { login:'roellie.i@gmail.com', password:'Imran', pasApp:'business' });
    const folder = await postJson(server.base)('/api/bestanden/map', { naam:'Rapporten' }, login.token);
    assert.ok(!folder.error, 'the context test starts with a real folder');
    browser = await pw.chromium.launch(browserOpties(pw));
    const context = await browser.newContext({serviceWorkers:'block',viewport:{width:390,height:844}});
    await context.addInitScript(token => { localStorage.setItem('rtg_member_token',token);localStorage.setItem('rtg_cookieinfo_v1','1');localStorage.setItem('rtg_lang','nl'); },login.token);
    const page = await context.newPage();
    /* Een scherm op het RTG Design System (html[data-ds]) is gereed als de
       ds-Edge staat; de oude laadlaag en Edge 2 bestaan daar niet. */
    const gereed = () => window.RTGRouteMemory && (document.documentElement.hasAttribute('data-ds')
      ? !!document.querySelector('.ds-edge__balk')
      : document.body.getAttribute('data-rtg-world-start') !== 'loading' && document.body.getAttribute('data-rtg-edge-2-rendered') === 'true');
    async function visit(path) {
      await page.goto(server.base + path);
      await page.waitForFunction(gereed, null, {timeout:geduld(12000)});
    }
    async function returnTo(path) {
      await page.evaluate(() => window.RTGRouteMemory.save());
      await visit('/apps/bestanden.html');
      await page.goBack();
      await page.waitForFunction(gereed);
      assert.ok(page.url().includes(path));
    }
    await t.test('Agenda restores view and selected week', async () => {
      await visit('/apps/agenda.html');
      await page.keyboard.press('Escape');
      await edgeBediening(page, 'Week');
      await page.waitForFunction(() => document.querySelector('#wWeek').classList.contains('aan'));
      const previous = await page.textContent('#periode');
      await edgeBediening(page, 'Volgende');
      await page.waitForFunction(value => document.querySelector('#periode').textContent !== value, previous);
      const period = await page.textContent('#periode');
      await returnTo('/apps/agenda.html');
      await page.waitForFunction(value => document.querySelector('#periode').textContent === value,period);
      assert.equal(await page.$eval('#wWeek',el=>el.classList.contains('aan')),true);
    });
    await t.test('Files restore search, sorting and trash without mutations', async () => {
      await visit('/apps/bestanden.html');
      await page.fill('#zoek','rapport'); await page.selectOption('#sorteer','naam'); await edgeBediening(page, 'Prullenbak');
      await page.evaluate(() => RTGRouteMemory.save());
      await visit('/apps/agenda.html');
      const writes = [];
      /* mijn en drop/list lezen alleen (server/lib/idemsleutels-document.js: leest). */
      page.on('request',request=> { if (/\/api\/bestanden\/(?!(?:mijn|drop\/list)(?:\?|$))/.test(request.url())) writes.push(request.url()); });
      await page.goBack();
      await page.waitForFunction(() => document.querySelector('#zoek').value === 'rapport');
      assert.equal(await page.inputValue('#sorteer'),'naam');
      assert.match(await page.textContent('#toonBak'),/Terug/);
      assert.deepEqual(writes,[]);
    });
    await t.test('Living restores its selected tab', async () => {
      await visit('/apps/rtg.html'); await page.click('[data-paneel="mensen"]');
      await returnTo('/apps/rtg.html');
      await page.waitForFunction(() => document.querySelector('[data-paneel="mensen"]').classList.contains('actief'));
    });
    await t.test('Travel restores the selected view and respects a direct address', async () => {
      await visit('/apps/reizen.html');
      await page.evaluate(() => RTGReizen.wisselBlad('reizen',false));
      await returnTo('/apps/reizen.html');
      await page.waitForFunction(() => window.RTGReizen.staat.blad === 'reizen');
      await visit('/apps/reizen.html#taxi');
      await page.waitForFunction(() => RTGReizen.staat.blad === 'taxi');
    });
    await t.test('Work restores audience and respects a direct address', async () => {
      await visit('/apps/kantoor.html');
      await page.locator('#worldWorkDetails > summary').click();
      await page.click('[data-work-kies="ondernemers"]');
      await page.evaluate(() => history.replaceState(null,'',location.pathname));
      await returnTo('/apps/kantoor.html');
      await page.waitForFunction(() => document.body.dataset.workDoelgroep === 'ondernemers');
      await visit('/apps/kantoor.html?doelgroep=personeel');
      assert.equal(await page.getAttribute('body','data-work-doelgroep'),'personeel');
    });
    await t.test('Closed sheets do not block Auto, open sheets trap and return focus', async () => {
      await visit('/apps/agenda.html');
      await page.evaluate(() => document.activeElement.blur());
      await page.mouse.move(200,350);
      assert.equal(await page.evaluate(() => !!window.RTGEdge2), false, 'een DS-scherm bouwt geen tweede Edge-controller');
      await edgeBediening(page, 'Nieuwe afspraak');
      await page.waitForSelector('#afScrim.open');
      await page.keyboard.press('Escape');
      const returnKey = '.ds-edge__balk [data-ds-edge="acties"]';
      await page.waitForFunction(selector=>document.activeElement.matches(selector),returnKey);
      assert.equal(await page.locator(returnKey).isVisible(),true,'focus returns to the visible action entrance');
      assert.equal(await page.locator('#dsEdgeBlad').isVisible(),false,'the previous sheet stays closed');
      assert.equal(await page.getAttribute('#afScrim','aria-modal'),'false');
      /* Maand is op telefoon bewust verborgen; Week is de zichtbare route
         naar dezelfde dagsheet die deze toets nodig heeft. */
      await page.keyboard.press('Escape');
      await edgeBediening(page, 'Week');
      await page.locator('#kal [data-dag]').first().click();
      await page.waitForSelector('#afScrim.open');
      await page.keyboard.press('Escape');
      await page.waitForFunction(()=>!document.querySelector('#afScrim').classList.contains('open'));
      assert.equal(await page.getAttribute('.ds-edge__balk','data-ds-modus'),'navigatie','Escape closes only the app sheet and retains the DS Edge');
    });
    await t.test('Offline source status cannot retain a prior confirmation', async () => {
      await visit('/apps/agenda.html');
      await context.setOffline(true);
      await page.waitForFunction(() => navigator.onLine === false && [...document.querySelectorAll('.ds-melding')]
        .some(x => /geen internet|geen verbinding/i.test(x.textContent)));
      const offline = await page.locator('.ds-melding').filter({ hasText: /geen internet|geen verbinding/i }).last().textContent();
      assert.doesNotMatch(offline, /gereed|bewaard|bevestigd/i, 'offline status bevat geen oude succesbevestiging');
      await context.setOffline(false);
      await page.waitForFunction(() => navigator.onLine === true && [...document.querySelectorAll('.ds-melding')]
        .some(x => /verbinding is terug/i.test(x.textContent)));
    });
    await context.close();
  } finally { if (browser) await browser.close(); await stop(server.child); }
});
