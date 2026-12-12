'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { startServer, stop, laadPlaywright, startBrowser, geenBrowser, letOpFouten } = require('./helper');
const pw = laadPlaywright();
const worlds = ['travel', 'living', 'work', 'foundation'].map(name => ({
  route: '/site/werelden/' + name + 'os.html', world: name, proof: true,
  volume: name === 'travel' || name === 'living'
}));
const passes = ['community', 'rtg-pass', 'business-lite', 'business-pass', 'lifestyle-pass'].map(name => ({
  route: '/site/passen/' + name + '.html', world: 'living', pass: true
}));
const pages = [...worlds, ...passes, { route: '/site/techniek/techniek.html', world: 'living', proof: true }];

async function contextFor(browser, width, javaScriptEnabled = true) {
  const context = await browser.newContext({ viewport: { width, height: 950 },
    javaScriptEnabled, reducedMotion: 'reduce', serviceWorkers: 'block' });
  if (javaScriptEnabled) {
    await context.addInitScript(() => localStorage.setItem('rtg_lang', 'nl'));
    await context.route('**/api/vertaal/ui', route => route.fulfill({ status: 503, body: 'Deliberate translation outage' }));
  }
  return context;
}

async function pageShape(page) {
  assert.equal(await page.locator('h1:visible').count(), 1, 'precies één zichtbare paginakop');
  const widths = await page.evaluate(() => ({ viewport: innerWidth,
    document: document.documentElement.scrollWidth, body: document.body.scrollWidth }));
  assert.ok(Math.max(widths.document, widths.body) <= widths.viewport + 1,
    'geen horizontale overloop: ' + JSON.stringify(widths));
}

async function coverWorks(page, descriptor) {
  const cover = page.locator('.world-hero .ds-public-cover').first();
  assert.equal(await cover.count(), 1, 'de pagina heeft één echte cover');
  const image = cover.locator('img');
  assert.equal(await image.count(), 1, 'het beeld wordt niet dubbel ingevoegd');
  await image.waitFor({ state: 'visible' });
  await page.waitForFunction(() => {
    const img = document.querySelector('.world-hero .ds-public-cover img');
    return img && img.complete && img.naturalWidth > 0;
  });
  if (!descriptor.pass && descriptor.route.includes('/werelden/')) {
    assert.equal(await page.locator('body').getAttribute('data-public-world'), descriptor.world);
  } else {
    assert.equal(await page.locator('body').getAttribute('data-public-world'), null,
      'pas- en techniekpagina’s erven LivingOS zonder expliciete wereldclaim');
  }
  const primary = page.locator('.world-hero .world-actions > a').first();
  assert.equal(await primary.isVisible(), true, 'de primaire actie is zichtbaar');
  assert.ok((await primary.innerText()).trim(), 'de actie heeft een naam');
  const href = await primary.getAttribute('href');
  assert.ok(href && href !== '#', 'geen lege of schijnactie');
  const target = new URL(href, page.url());
  assert.ok(['http:', 'https:'].includes(target.protocol), 'de actie is een gewone link');
  if (href.startsWith('#')) assert.equal(await page.locator(href).count(), 1, 'het hoofdstuk bestaat');
  else assert.match(target.pathname, /^\/apps\//, 'de hoofdingang verwijst naar een bestaande app-route');
  assert.equal(await page.locator('.ds-fotoactie .ds-fotoactie,.ds-fotoactie a,.ds-fotoactie button,.ds-fotoactie input,.ds-fotoactie select,.ds-fotoactie textarea,.ds-fotoactie summary').count(), 0,
    'fotoacties bevatten geen geneste bediening');
  if (descriptor.pass) {
    assert.equal(href, '#verhaal');
    assert.match(await page.locator('.world-hero').innerText(), /nog niet boekbaar/i);
    assert.equal(await page.locator('[data-policy-price]').count(), 1);
    assert.equal(await page.locator('#beschikbaarheid [data-policy-billing]').count(), 1);
    assert.equal(await page.locator('#beschikbaarheid [data-policy-billing]').isVisible(), true,
      'volledige prijsvoorwaarden zijn leesbaar zonder extra scriptactie');
    assert.equal(await page.locator('a[href*="checkout"],a[href*="buy.stripe.com"]').count(), 0);
  }
}

async function readableSections(page, descriptor) {
  const sizes = await page.locator('.ds-verhaal-tekst p,.story-intro-text p,.ds-volume-dossier-copy p').evaluateAll(nodes => nodes.map(node => ({
    size: parseFloat(getComputedStyle(node).fontSize), text: node.textContent.trim().slice(0, 60)
  })));
  assert.ok(sizes.length > 0, 'de controle raakt echte lopende artikeltekst');
  const minimum = descriptor.volume ? 14 : 16;
  assert.deepEqual(sizes.filter(item => item.size < minimum || !Number.isFinite(item.size)), [],
    'lopende artikeltekst is minstens ' + minimum + 'px');
}

async function indexWorks(page, descriptor) {
  if (descriptor.volume) {
    for (const id of ['werelddetails', 'colofon']) {
      const disclosure = page.locator('#' + id);
      assert.equal(await disclosure.count(), 1, id + ' is een native verdieping');
      assert.equal(await disclosure.evaluate(node => node.open), false);
      await disclosure.evaluate(node => { node.open = true; });
      assert.equal(await disclosure.evaluate(node => node.open), true);
      await disclosure.evaluate(node => { node.open = false; });
    }
    return;
  }
  const chapter = page.locator('nav.ds-public-chapters a').first();
  assert.equal(await chapter.count() > 0, true, 'de hoofdstuknavigatie bestaat');
  const href = await chapter.getAttribute('href');
  assert.ok(href && href.startsWith('#') && href.length > 1);
  assert.equal(await page.locator(href).count(), 1, 'indexlink verwijst naar een echte kop');
  await chapter.click();
  assert.equal(new URL(page.url()).hash, href);
}

async function proofWorks(page, descriptor) {
  const proof = page.locator((descriptor.volume ? '#werelddetails ' : '') + 'details.proof-detail').first();
  assert.equal(await proof.count(), 1, 'de pagina heeft controleerbare verdieping');
  assert.equal(await proof.evaluate(node => node.open), false);
  const summary = proof.locator('summary');
  await summary.focus();
  await summary.press('Enter');
  assert.equal(await proof.evaluate(node => node.open), true, 'verdieping opent ook met het toetsenbord');
  assert.equal(await proof.locator('p').first().isVisible(), true);
  assert.ok((await proof.locator('p').first().innerText()).trim().length > 30, 'verdieping bevat uitleg');
  assert.ok((await proof.locator('.proof-source').innerText()).trim().length > 0, 'de bron blijft vindbaar');
  await summary.press('Enter');
  assert.equal(await proof.evaluate(node => node.open), false);
}

test('Publieke detailpagina’s blijven leesbaar en bedienbaar op telefoon, tablet en desktop',
  { skip: geenBrowser(pw), timeout: 300000 }, async t => {
    const srv = await startServer({ env: { SMTP_URL: '', RTG_AI_UIT: '1' } });
    let browser;
    try {
      browser = await startBrowser(pw);
      for (const width of [390, 834, 1440]) {
        const context = await contextFor(browser, width);
        try {
          for (const descriptor of pages) await t.test(width + 'px ' + descriptor.route, async () => {
            const page = await context.newPage(), errors = [];
            letOpFouten(page, errors, { eigenZeef: true });
            page.setDefaultTimeout(15000);
            try {
              /* Deze detailpagina meet na load de gegenereerde inhoudsopgave en
                 cover; zonder die load-wacht is de index soms nog niet aanwezig. */
              const response = await page.goto(srv.base + descriptor.route, { waitUntil: 'load' });
              assert.equal(response.status(), 200);
              await page.evaluate(() => document.fonts.ready);
              await pageShape(page);
              await coverWorks(page, descriptor);
              await readableSections(page, descriptor);
              await indexWorks(page, descriptor);
              if (descriptor.proof && !descriptor.volume) await proofWorks(page, descriptor);
              await pageShape(page);
              assert.deepEqual(errors, [], 'geen JavaScript-paginafouten');
            } finally { await page.close(); }
          });
          await t.test(width + 'px foutpagina geeft bruikbare uitgangen', async () => {
            const page = await context.newPage(), errors = [];
            letOpFouten(page, errors, { eigenZeef: true });
            try {
              /* Deze foutpagina leest direct na navigatie image.complete en naturalWidth van
                 het fallbackbeeld; de load-wacht is daarom hier een gemeten uitzondering. */
              await page.goto(srv.base + '/site/404.html', { waitUntil: 'load' });
              await pageShape(page);
              const main = page.locator('main#inhoud');
              assert.equal(await main.count(), 1);
              assert.equal(await main.locator('h1').isVisible(), true);
              assert.equal(await page.locator('body').getAttribute('data-rtg-world'), 'living');
              assert.equal(await main.locator('.world-actions a').count(), 2);
              const targets = await main.locator('.world-actions a').evaluateAll(links => links.map(a => new URL(a.href).pathname));
              assert.deepEqual(targets, ['/', '/apps/app.html']);
              assert.equal(await main.locator('.ds-public-story-art img').evaluate(img => img.complete && img.naturalWidth > 0), true);
              assert.deepEqual(errors, []);
            } finally { await page.close(); }
          });
        } finally { await context.close(); }
      }
      await t.test('zonder JavaScript blijven wereldcovers, pasprijzen en fotolinks bruikbaar', async () => {
        const context = await contextFor(browser, 390, false), page = await context.newPage();
        try {
          for (const descriptor of [...worlds, ...passes]) {
            /* Ook zonder JavaScript meet deze publieke cover na load het echte
               document en beeld; de load-wacht blijft daarom een bewuste keuze. */
            await page.goto(srv.base + descriptor.route, { waitUntil: 'load' });
            await pageShape(page);
            await coverWorks(page, descriptor);
            await readableSections(page, descriptor);
            assert.equal(await page.locator('.ds-verhaal-index').count(), 0, 'de basis vraagt geen JS-inhoudsopgave');
            if (descriptor.pass) assert.match(await page.locator('#beschikbaarheid').innerText(), /Nog niet boekbaar\./);
          }
        } finally { await context.close(); }
      });
    } finally { if (browser) await browser.close(); await stop(srv); }
  });
