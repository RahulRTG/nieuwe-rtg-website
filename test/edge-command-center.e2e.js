'use strict';
/* De Edge van de leden-app: dezelfde Design System-Edge als op elk ander
   scherm, als gast (EDGE.md par. 15.2). Bewijst met een echt lid dat hij
   uitklapt naar de accountgebonden gids, een functie bedient terwijl het grote
   scherm blijft staan, het open blad volgt en het tweede vlak bedient. */
const { edgeUit } = require('./lib/edge-uit');
const test = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helper');
const pw = h.laadPlaywright();
const BALK = '.ds-edge--gast .ds-edge__balk';
const hoofd = '.ds-command-main-selected iframe';

test('de leden-app draagt de ene Edge: gids, kader, blad volgen, tweede vlak en uitloggen',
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
      const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', reducedMotion: 'reduce' });
      await context.addInitScript(token => {
        if (sessionStorage.getItem('proef')) return;
        sessionStorage.setItem('proef', '1');
        localStorage.setItem('rtg_member_token', token); localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1');
      }, member.token);
      const page = await context.newPage(), errors = []; h.letOpFouten(page, errors);
      await page.goto(srv.base + '/apps/app.html?pas=rtg', { waitUntil: 'domcontentloaded' });
      await page.locator(BALK).waitFor({ state: 'attached', timeout: 30000 });
      assert.deepEqual(await page.locator(BALK + ' .ds-edge__knop').evaluateAll(k => k.map(b => b.getAttribute('aria-label') || b.textContent.trim())),
        ['Home', 'Werelden', 'Persoonlijk commandocentrum', 'Acties', 'Menu'], 'dezelfde vaste knoppen als op elk DS-scherm');
      assert.equal(await page.locator('.rtg-adaptive-bar:visible, .ds-edge:visible').count(), 1, 'er is precies een balk');

      /* De afscherming: de oude, ongelaagde bladen van dit document raken de Edge niet. */
      assert.deepEqual(await page.evaluate(() => {
        const b = getComputedStyle(document.querySelector('.ds-edge--gast .ds-edge__balk')), k = getComputedStyle(document.querySelector('.ds-edge--gast .ds-edge__knop'));
        return { ruimte: b.paddingInlineStart, schaduw: k.boxShadow, rand: k.borderTopWidth };
      }), { ruimte: '8px', schaduw: 'none', rand: '0px' });

      /* Uitklappen: Hele app is de gids van dit account, met de vier werelden. */
      const edge = await h.edgeZoek(page, '');
      await page.waitForFunction(() => document.querySelectorAll('#dsEdgePaginaapp [data-ds-functie]').length > 30);
      assert.equal(await edge.locator('.ds-edge__werelden button').count(), 4);
      await edge.locator('[data-ds-functie="world:travelos"]').click();
      await page.frameLocator(hoofd).locator('.ds-cover__wereld').waitFor({ timeout: 30000 });
      assert.equal(await edge.isVisible(), false, 'een wereld opent op het grote scherm');

      /* Een functie bedienen in de Edge; het grote scherm blijft hetzelfde document. */
      await page.evaluate(() => { document.querySelector('.ds-command-main-selected iframe').contentWindow.__blijf = 1; });
      await page.keyboard.press('Control+k');
      await edge.getByRole('searchbox', { name: 'Zoek een functie' }).fill('agenda');
      await page.keyboard.press('Enter');
      await edge.locator('iframe').waitFor();
      assert.match(await edge.locator('iframe').getAttribute('src'), /^\/apps\/[\w-]+\.html\?(?:.*&)?embed=1/);
      assert.equal(await page.evaluate(() => document.querySelector('.ds-command-main-selected iframe').contentWindow.__blijf), 1, 'het grote scherm bleef staan');

      /* Dit scherm volgt het blad op het grote scherm, met zijn eigen hoofdactie. */
      await edge.getByRole('tab', { name: 'Dit scherm' }).click();
      await edge.getByRole('button', { name: 'Betreed TravelOS', exact: true }).waitFor();
      await edge.getByRole('tab', { name: 'Hele app' }).click();
      await edge.getByRole('link', { name: 'Op het grote scherm', exact: true }).click();
      await page.waitForFunction(() => document.querySelectorAll('.ds-command-pane').length === 2);

      /* Bezig is het blad dat nog open staat: hetzelfde document, dus met invoer. */
      await edgeUit(page); await page.locator(BALK + ' [data-ds-edge="rahul"]').click();
      await edge.getByRole('tab', { name: 'Bezig' }).click();
      await edge.locator('#dsEdgePaginabezig').getByRole('button', { name: /TravelOS|Reizen/ }).click();
      assert.equal(await page.evaluate(() => document.querySelector('.ds-command-main-selected iframe').contentWindow.__blijf), 1, 'Bezig laadt niets opnieuw');

      /* Het blad loopt door tot de onderrand en begint onder de kop: geen losse
         strook erachter, ook niet waar het vak eromheen ruimte vrijhoudt. */
      await edge.press('Escape'); await page.locator('#dsEdgeBlad').waitFor({ state: 'hidden' });
      for (const width of [390, 660, 834, 1440]) {
        await page.setViewportSize({ width, height: 1000 });
        await page.waitForFunction(() => {
          const v = document.querySelector('.ds-command-main').getBoundingClientRect(), k = document.querySelector('.rtg-v4-header').getBoundingClientRect();
          return Math.abs(v.bottom - innerHeight) <= 1 && Math.abs(v.top - k.bottom) <= 1;
        }, null, { timeout: 5000 });
      }

      /* Het tweede vlak: vastzetten, wisselen, en pas na een tweede tik sluiten. */
      await edgeUit(page); await page.locator(BALK + ' [data-ds-edge="menu"]').click();
      await page.locator('#dsEdgeBlad').getByRole('button', { name: 'Zet dit blad in het tweede vlak', exact: true }).click();
      await page.locator('.ds-command-edge-pane').waitFor();
      for (const width of [1440, 834, 390]) {
        await page.setViewportSize({ width, height: 1000 });
        const g = await page.evaluate(() => {
          const vak = s => document.querySelector(s).getBoundingClientRect();
          const rij = vak('.ds-edge-command__toolbar'), balk = vak('.ds-edge--gast .ds-edge__mond'), vlak = vak('.ds-command-edge-pane'), main = vak('.ds-command-main-selected iframe');
          return { rijBoven: rij.top, rijOnder: rij.bottom, balkBoven: balk.top, vlakOnder: vlak.bottom, vlakBoven: vlak.top, mainOnder: main.bottom, mainHoog: main.height,
            over: document.documentElement.scrollWidth > innerWidth };
        });
        assert.equal(g.over, false, JSON.stringify(g));
        assert.ok(g.rijOnder <= g.balkBoven + 1, 'de rij van het tweede vlak staat boven de balk: ' + JSON.stringify(g));
        assert.ok(g.vlakOnder <= g.rijBoven + 4, JSON.stringify(g));
        assert.ok(g.mainOnder <= g.vlakBoven + 4 && g.mainHoog >= 120, JSON.stringify(g));
      }
      await page.getByRole('button', { name: 'Wisselen', exact: true }).click();
      assert.equal(await page.evaluate(() => document.querySelector('.ds-command-main-selected iframe').contentWindow.__blijf), 1, 'wisselen verplaatst geen document');
      await page.getByRole('button', { name: 'Sluiten', exact: true }).click();
      assert.equal(await page.locator('.ds-command-edge-pane').count(), 1, 'de eerste tik sluit nog niets');
      await page.getByRole('button', { name: 'Echt sluiten?', exact: true }).click();
      await page.locator('.ds-command-edge-pane').waitFor({ state: 'detached' });

      /* Uitloggen haalt de Edge met zijn inhoud weg en geeft de poort zijn balk terug. */
      await edgeUit(page); await page.locator(BALK + ' [data-ds-edge="rahul"]').click();
      await page.evaluate(() => document.getElementById('app').classList.remove('active'));
      await page.locator('.ds-edge--gast').waitFor({ state: 'detached' });
      assert.deepEqual(errors, []);
      await context.close();
    } finally { if (browser) await browser.close(); await h.stop(srv); }
  });
