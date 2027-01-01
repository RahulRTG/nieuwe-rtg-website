'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { startServer, stop, laadPlaywright, browserOpties, geenBrowser } = require('./helper');
const { gezinAanAccount } = require('./gezinaccount');
const pw = laadPlaywright(), skip = geenBrowser(pw);
let srv, browser;
test.before(async () => {
  if (skip) return;
  srv = await startServer({ env: { SMTP_URL: '', RTG_AI_UIT: '1', RTG_DEMO: '0' } });
  browser = await pw.chromium.launch(browserOpties(pw));
});
test.after(async () => { if (browser) await browser.close(); if (srv) await stop(srv.child); });
async function open(route, width = 390) {
  const ctx = await browser.newContext({ viewport: { width, height: 844 }, serviceWorkers: 'block', reducedMotion: 'reduce', hasTouch: true });
  await ctx.addInitScript(() => { localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); });
  const page = await ctx.newPage();
  await page.goto(srv.base + route, { waitUntil: 'domcontentloaded' });
  /* Een wereld op het RTG Design System (TravelOS) draagt de oude
     desktopschil niet; hij is gereed als zijn ene ds-Edge staat. */
  await page.waitForSelector('body[data-rtg-desktop-state="ready"][data-rtg-adaptive-ready="true"], html[data-ds] .ds-edge__balk', { state: 'attached' });
  return { page, ctx };
}
/* Hetzelfde bewijs voor een ds-wereld: de Cover is de ene kop (de scene), er
   staat geen tweede hero onder, de eigen inhoud is zichtbaar, en die inhoud
   blijft hetzelfde knooppunt na een wissel naar bureau en terug, met één Edge
   en zonder overloop. */
async function dsWereld(page, route) {
  const hero = route.includes('reizen') ? '.ds-cover' : route.includes('kantoor') ? '.wh-work-hero' : route.includes('foundation') ? '.wh-foundation-public' : '.wh-living-hero';
  const content = route.includes('os-publiek') ? '#main' : '#inhoud';
  assert.equal(await page.locator(hero).isVisible(), true, route + ': de eigen wereldkop staat voorop');
  assert.equal(await page.locator('h1:visible').count(), 1, route + ': no second hero under the Cover');
  const original = await page.locator(content).evaluate(el => { window.__mobileOriginalNode = el; return el.getClientRects().length > 0; });
  assert.equal(original, true, route + ': actual home content is visible');
  await page.setViewportSize({ width: 1440, height: 1050 });
  assert.equal(await page.locator(content).isVisible(), true);
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(await page.evaluate(selector => document.querySelector(selector) === window.__mobileOriginalNode, content), true);
  assert.equal(await page.locator('.ds-edge:visible').count(), 1);
  assert.equal(await page.locator('.rtg-adaptive-bar').count(), 0, route + ': no second, legacy Edge');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, route);
}
test('mobile login has one content surface, without a second title, tabs or desktop widgets', { skip }, async () => {
  const { page, ctx } = await open('/apps/app.html');
  try {
    for (const selector of ['.wd-greeting', '.wp-tabs', '.wd-people', '.wd-favorites', '.wd-library', '.wp-atmosphere']) {
      assert.equal(await page.locator(selector).isVisible(), false, selector + ' must not surround the mobile login');
    }
    /* Sinds de www-stijl (#534, #549) staat de compacte Adaptive Edge voor taal en hulp
       ook op de toegang; de productnavigatie van de Edge begint pas daarna. */
    assert.ok(await page.locator('.rtg-adaptive-bar:visible').count() <= 1, 'hooguit de ene compacte Edge');
    assert.equal(await page.locator('.rtg-edge-chrome > :not(.rtg-adaptive-edge):visible').count(), 0,
      'de productnavigatie van de Edge begint pas na de beveiligde toegang');
    assert.equal(await page.locator('.wd-home').isVisible(), true);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);
    await page.evaluate(() => document.fonts.ready);
    const title = await page.locator('#gate .access-title').boundingBox();
    const brand = await page.locator('#gate .access-brand').boundingBox();
    assert.ok(title && brand && title.y >= brand.y + brand.height,
      'the login heading starts below the account gateway brand panel');
  } finally { await ctx.close(); }
});
test('the four mobile worlds expose their original content and keep it when changing viewport', { skip }, async () => {
  for (const route of ['/apps/rtg.html', '/apps/reizen.html', '/apps/kantoor.html', '/apps/foundation/os-publiek.html']) {
    const { page, ctx } = await open(route);
    try {
      if (await page.locator('html[data-ds]').count()) { await dsWereld(page, route); continue; }
      /* De gedeelde cinematic scene is de mobiele kop (#534, besluit van de eigenaar van
         11 oktober 2026); de eigen inhoud van de wereld staat eronder en blijft zichtbaar. */
      await page.locator('.wd-home>.wp-scene').waitFor({ state: 'visible', timeout: 20000 }).catch(() => {});
      assert.equal(await page.locator('.wd-home>.wp-scene').isVisible(), true, route + ': the shared scene leads on mobile');
      assert.equal(await page.locator('.wd-home .wh-photo:has(h1) :is(h1,img):visible').count(), 0, route + ': no second hero under the scene');
      assert.equal(await page.locator('.wp-domain').isVisible(), false, route + ': no collapsed original home');
      const original = await page.locator('.wd-home').evaluate(el => {
        const node = [...el.children].find(n => !n.matches('.wp-scene'));
        window.__mobileOriginalNode = node;
        return !!node && node.getClientRects().length > 0;
      });
      assert.equal(original, true, route + ': actual home content is visible');
      await page.setViewportSize({ width: 1440, height: 1050 });
      await page.waitForSelector('body[data-rtg-desktop]');
      await page.locator('.wd-people').waitFor({ state: 'visible' });
      assert.equal(await page.locator('.wd-people').isVisible(), true);
      await page.setViewportSize({ width: 390, height: 844 });
      await page.waitForSelector('body[data-rtg-shell="mobile"]');
      assert.equal(await page.evaluate(() => document.querySelector('.wd-home').contains(window.__mobileOriginalNode)), true);
      assert.equal(await page.locator('.rtg-adaptive-bar:visible').count(), 1);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, route);
    } finally { await ctx.close(); }
  }
});
test('one Edge responds to nested human scroll, keeps five reachable actions and respects focused input and open panels', { skip }, async () => {
  const { page, ctx } = await open('/apps/leverancier.html', 320);
  try {
    // An isolated scroll fixture exercises input routing, not a simulated
    // domain transaction. The real page, Edge and event handlers are used.
    await page.evaluate(() => {
      const scroller = document.createElement('section'); scroller.id = 'scroll-fixture';
      scroller.style.cssText = 'position:fixed;top:100px;left:16px;width:260px;height:400px;overflow:auto;z-index:2';
      const content = document.createElement('div'); content.style.height = '2400px';
      content.textContent = 'Scroll fixture'; scroller.appendChild(content); document.body.appendChild(scroller);
    });
    const host = page.locator('.rtg-adaptive-edge'), bar = page.locator('.rtg-adaptive-bar');
    assert.equal(await page.locator('link[href^="/ds/componenten/randen.css"]').count(), 1,
      'legacy gebruikt de ene centrale randencomponent en geen stijlinjectie');
    assert.equal(await page.locator('#rndCss').count(), 0);
    const normal = await bar.boundingBox();
    await page.locator('#scroll-fixture').click();
    assert.equal(await page.evaluate(()=>RTGEdge2.isBusy(document,false)), false, 'de leesproef begint buiten een invoerveld');
    await page.locator('#scroll-fixture').hover(); await page.mouse.wheel(0, 200);
    await page.waitForSelector('.rtg-adaptive-edge[data-rtg-adaptive-motion="reading"]');
    const small = await bar.boundingBox(); assert.ok(small.width < normal.width && small.height < normal.height);
    const actions = await bar.locator('button:visible').evaluateAll(nodes => nodes.map(n => ({ name:n.getAttribute('aria-label'), width:n.getBoundingClientRect().width, height:n.getBoundingClientRect().height })));
    assert.equal(actions.length, 5);
    for (const a of actions) { assert.ok(a.name); assert.ok(a.width >= 44 && a.height >= 44, JSON.stringify(a)); }
    await page.mouse.wheel(0, -100);
    await page.waitForSelector('.rtg-adaptive-edge[data-rtg-adaptive-state="dock"]');
    await bar.locator('[data-rtg-adaptive-action="context"]').click();
    assert.equal(await page.locator('.rtg-adaptive-sheet').isVisible(), true);
    /* Een open Edge-paneel is het actieve oppervlak en onderschept terecht de
       onderliggende pagina. Scroll daarom op het paneel zelf: het moet open
       blijven en mag de invoer niet doorgeven aan de pagina erachter. */
    await page.locator('.rtg-adaptive-sheet').hover(); await page.mouse.wheel(0, 180);
    assert.equal(await host.getAttribute('data-rtg-adaptive-state'), 'expanded');
    await page.keyboard.press('Escape');
    await page.evaluate(() => {
      const input = document.createElement('input'); input.id = 'input-fixture'; input.setAttribute('aria-label','Unsaved fixture');
      document.querySelector('#scroll-fixture').prepend(input); input.focus();
    });
    await page.locator('#input-fixture').fill('Deze invoer blijft staan');
    await page.locator('#scroll-fixture').hover(); await page.mouse.wheel(0, 150);
    assert.equal(await host.getAttribute('data-rtg-adaptive-state'), 'dock');
    await page.setViewportSize({width:1440,height:1000}); await page.setViewportSize({width:320,height:844});
    assert.equal(await page.locator('#input-fixture').inputValue(), 'Deze invoer blijft staan');
    await page.evaluate(() => { document.documentElement.dir = 'rtl'; document.activeElement.blur(); });
    await bar.locator('[data-rtg-adaptive-action="menu"]').click();
    assert.equal(await bar.locator('[data-rtg-adaptive-action="menu"]').getAttribute('aria-expanded'), 'true');
    const rect = await page.locator('.rtg-adaptive-sheet').boundingBox(); assert.ok(rect.x >= 0 && rect.x + rect.width <= 320);
    assert.equal(await bar.isVisible(), true, 'the menu grows from the bar without creating another shell');
    assert.equal(await bar.evaluate(el => getComputedStyle(el).transitionDuration), '0s');
  } finally { await ctx.close(); }
});


test('custom Edge menus replace screen controls without reserving an empty action strip', { skip }, async () => {
  const { page, ctx } = await open('/apps/leverancier.html');
  try {
    await page.locator('.rtg-adaptive-bar [data-rtg-adaptive-action="menu"]').click();
    await page.waitForSelector('.rtg-adaptive-sheet[data-rtg-custom-panel="true"]');
    assert.equal(await page.locator('.rtg-adaptive-sheet>.rtg-edge-action').isVisible(), false);
    const head = await page.locator('.rtg-adaptive-sheet-head').boundingBox();
    const tabs = await page.locator('.rtg-adaptive-sheet .rtg-edge-face-tabs').boundingBox();
    assert.ok(tabs.y - head.y - head.height <= 120, 'menu follows its title and the five Edge modes without a ghost toolbar');
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('.rtg-adaptive-bar').isVisible(), true);
  } finally { await ctx.close(); }
});

test('all registered apps remain reachable through one mobile Edge, including retry after catalog failure', { skip }, async () => {
  const { page, ctx } = await open('/apps/leverancier.html');
  try {
    const catalog = require('../public/shared/interface/world-widget-catalog.json');
    const pattern = '**/shared/interface/world-widget-catalog.json';
    await page.route(pattern, route => route.fulfill({status:503,contentType:'application/json',body:'{}'}));
    await page.locator('.rtg-adaptive-bar [data-rtg-adaptive-action="menu"]').click();
    await page.locator('button[data-edge-face="all"]').click();
    await page.locator('.rtg-edge-smart-doors a[href="/apps/app.html"]').click();
    await page.getByText('De applijst kon niet worden geladen.',{exact:false}).waitFor();
    assert.equal(await page.locator('[data-catalogus-ready="true"]').count(),0);
    await page.locator('[data-edge-smart-search]').click();
    await page.getByRole('button',{name:'Probeer opnieuw',exact:true}).waitFor();
    assert.equal(await page.locator('[data-edge-catalog-status]').count(),1,'herhaald zoeken laat maar één actuele foutmelding staan');
    await page.unroute(pattern);
    await page.getByRole('button',{name:'Probeer opnieuw',exact:true}).click();
    await page.locator('[data-catalogus-ready="true"]').waitFor();
    assert.equal(await page.locator('[data-edge-catalog-status]').count(),0,'succes verwijdert de oude laadfout');
    const hrefs = await page.locator('.rtg-edge-global-original .rtg-edge-group a').evaluateAll(links=>links.map(a=>a.getAttribute('href')));
    assert.equal(new Set(hrefs).size,hrefs.length,'geen dubbele appbestemmingen');
    for(const app of catalog.apps) assert.ok(hrefs.includes(app.url),app.name+' blijft bereikbaar');
    assert.equal(await page.locator('.rtg-adaptive-sheet:visible').count(),1);
    assert.equal(await page.locator('.rtg-adaptive-bar:visible').count(),1,'het menu groeit uit dezelfde bereikbare Edge-balk');
    await page.locator('.rtg-edge-find input').fill('Food Court');
    await page.locator('.rtg-edge-global-original a[href="/apps/foodcourt.html"]').click();
    await page.waitForURL('**/apps/foodcourt.html');
    /* Food Court staat op het Design System: precies één Edge, en dat is de ds-Edge. */
    await page.locator('html[data-ds] .ds-edge').waitFor();
    assert.equal(await page.locator('.ds-edge').count(),1);
    assert.equal(await page.locator('.rtg-adaptive-bar').count(),0,'geen tweede, oude Edge naast de ds-Edge');
  } finally { await ctx.close(); }
});


test('a catalog response belongs to its exact menu host, including in-flight context changes', { skip }, async () => {
  /* Notities is inmiddels een data-ds-scherm met de compacte ds-Edge. Deze
     proef hoort bij het slimme Adaptive-Edge-menu en gebruikt daarom bewust
     de leverancierhost die dat menu nog bezit. */
  const { page, ctx } = await open('/apps/leverancier.html');
  const catalog = require('../public/shared/interface/world-widget-catalog.json');
  const pattern = '**/shared/interface/world-widget-catalog.json';
  const pending = [], requests = [];
  const invalid = ['javascript:alert(1)','https://example.test/apps/test.html','/apps/../test.html',['/apps/unsafe.html']].map((url,i)=>({id:'invalid-'+i,world:'living',name:'Invalid '+i,url}));
  try {
    /* Recente navigatie is sessie-invoer, geen vertrouwde configuratie. Een
       oude of gemanipuleerde waarde mag nooit als protocol- of traversal-link
       in de universele Edge terechtkomen. */
    await page.evaluate(() => sessionStorage.setItem('rtg.edge.recent.v1', '//example.test/overname'));
    await page.route(pattern, async route => {
      requests.push(route.request());
      await new Promise(resolve => pending.push(resolve));
      await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({apps:[...catalog.apps,...invalid,catalog.apps[0]]})});
    });
    await page.locator('.rtg-adaptive-bar [data-rtg-adaptive-action="menu"]').click();
    await page.locator('button[data-edge-face="here"]').click();
    const recentHref = await page.getByRole('link', {name:'Recent bezocht'}).getAttribute('href');
    assert.match(recentHref, /^\/apps\//, 'recente navigatie valt veilig terug op een interne app-route');
    assert.doesNotMatch(recentHref, /example\.test|\.\./, 'sessie-invoer wordt niet als navigatie gepubliceerd');
    const zoeken = async () => {
      await page.locator('button[data-edge-face="all"]').click();
      const begun = page.waitForRequest(pattern);
      await page.locator('[data-edge-smart-search]').click(); await begun;
    };
    await zoeken();
    await page.evaluate(() => { window.__oldCatalogPromise = RTGEdgeSmartMenu.start().catalogus.promise; });
    const oldHost = await page.locator('.rtg-edge-face-all').getAttribute('id');
    await page.evaluate(() => RTGEdge.setContext({title:'Nieuwe context'}));
    await page.locator('#'+oldHost).waitFor({state:'detached'});
    await zoeken();
    await page.evaluate(() => { window.__currentCatalogPromise = RTGEdgeSmartMenu.start().catalogus.promise; });
    pending.shift()(); await page.evaluate(() => window.__oldCatalogPromise);
    assert.equal(await page.locator('[data-catalogus-ready="true"]').count(),0,'een oude response mag de nieuwe host niet gereed verklaren');
    assert.equal(await page.locator('[data-catalog-app]').count(),0,'een oude response mag geen apps in de nieuwe host publiceren');
    pending.shift()(); await page.evaluate(() => window.__currentCatalogPromise);
    await page.locator('[data-catalogus-ready="true"]').waitFor();
    let hrefs = await page.locator('.rtg-edge-group a').evaluateAll(nodes => nodes.map(n=>n.getAttribute('href')));
    for (const app of catalog.apps) assert.ok(hrefs.includes(app.url),app.name);
    const readyHost = await page.locator('.rtg-edge-face-all').getAttribute('id');
    await page.evaluate(() => RTGEdge.setContext({title:'Nog een context'}));
    await page.locator('#'+readyHost).waitFor({state:'detached'});
    await zoeken();
    pending.shift()();
    await page.locator('[data-catalogus-ready="true"]').waitFor();
    hrefs = await page.locator('.rtg-edge-group a').evaluateAll(nodes => nodes.map(n=>n.getAttribute('href')));
    for (const app of catalog.apps) assert.ok(hrefs.includes(app.url),'ook na een opgeloste vorige aanvraag: '+app.name);
    assert.equal(await page.locator('[data-catalog-app^="invalid-"]').count(),0,'ongeldige URL-types en routes worden niet aangeboden');
    assert.equal(requests.length,3,'elke nieuwe host laadt zijn eigen catalogus');
    assert.equal(new Set(hrefs).size,hrefs.length,'de actuele host bevat geen duplicaten');
  } finally { pending.splice(0).forEach(resolve=>resolve()); await ctx.close(); }
});

test('Sound keeps one real player with the single DS Edge', { skip }, async () => {
  const { page, ctx } = await open('/apps/muziek.html', 390);
  try {
    await page.locator('#heroSpeel').click();
    await page.waitForSelector('.speler[data-actief="true"]');
    assert.equal(await page.locator('.ds-edge').count(), 1);
    assert.equal(await page.locator('.rtg-adaptive-bar').count(), 0);
    assert.equal(await page.locator('.speler').count(), 1);
    await page.waitForFunction(() => window.RTGGeluid.stand().speelt === true);
    await page.locator('.speler #knopSpeel').click();
    assert.equal(await page.evaluate(() => window.RTGGeluid.stand().speelt), false);
    await page.setViewportSize({ width: 320, height: 844 });
    const rect = await page.locator('.speler').boundingBox();
    assert.ok(rect.x >= 0 && rect.x + rect.width <= 320);
    await page.locator('.speler #knopSpeel').click();
    await page.waitForFunction(() => window.RTGGeluid.stand().speelt === true);
  } finally { await ctx.close(); }
});

test('Foundation keeps its original view actions with one mobile DS Edge', { skip }, async () => {
  // een gezin hangt aan een gratis ouderaccount (test/gezinaccount.js); de beheerder vraagt geen keuring
  const gezin = await gezinAanAccount(srv.base, { gezinsnaam: 'Edge proef', naam: 'Beheerder' });
  assert.ok(gezin.token, 'a real isolated test family owns the session');
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', reducedMotion: 'reduce', hasTouch: true });
  try {
    await ctx.addInitScript(s => {
      localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1');
      localStorage.setItem('rtf_sessie', JSON.stringify(s));
    }, { code: gezin.code, token: gezin.token, gezin: gezin.gezin, profiel: gezin.profiel });
    const page = await ctx.newPage();
    await page.goto(srv.base + '/apps/foundation/meedoen-ontdekken.html', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.ds-edge__balk', {state:'attached'});
    for (const selector of ['.mo-nav','.mo-top']) {
      assert.equal(await page.locator(selector).isVisible(), true);
      assert.ok(!['fixed','sticky'].includes(await page.locator(selector).evaluate(el=>getComputedStyle(el).position)), 'geen tweede vaste balk');
    }
    assert.equal(await page.locator('.ds-edge').count(), 1);
    for (const [label, view] of [['Mijn buurt', 'buurt'], ['Iets maken', 'maken'], ['Kansen', 'kansen'], ['Vandaag', 'vandaag']]) {
      await page.locator('.mo-nav').getByRole('button', { name: label, exact: true }).click();
      await page.locator('[data-mo-view="' + view + '"]').waitFor({ state: 'visible' });
      assert.equal(await page.locator('.mo-nav [data-mo-tab="' + view + '"]').getAttribute('aria-current'), 'page');
      assert.equal(await page.locator('.ds-edge').count(), 1);
    }
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);
  } finally { await ctx.close(); }
});
