/* De negen schermen worden op hun eigen containerbreedte gemeten. Deze
   proef bewijst de reviewinteractie en geometrie, niet productiedata of
   volledige platformmigratie. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { startServer, stop, laadPlaywright, browserOpties, geenBrowser, letOpFouten } = require('./helper');
const pw = laadPlaywright(), skip = geenBrowser(pw);
let srv, browser;
test.before(async () => {
  if (skip) return;
  srv = await startServer({ env: { SMTP_URL: '', RTG_AI_UIT: '1' } });
  browser = await pw.chromium.launch(browserOpties(pw));
});
test.after(async () => { if (browser) await browser.close(); if (srv) await stop(srv.child); });

test('negen schermen, drie weergaven en drie containerbreedtes zonder overloop', { skip }, async () => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
  const errors = letOpFouten(page, [], { eigenZeef: true });
  await page.goto(srv.base + '/ds/atelier.html');
  await page.evaluate(() => document.fonts.ready);
  const audit = require('../scripts/lib/desktop-ds'), row = { route:'/ds/atelier.html', http:200 };
  await audit(page,row,[]); assert.deepEqual(row.failures,[]);
  const notice = await page.locator('#atelierStatus').textContent();
  await page.locator('#atelierStatus').evaluate(e=>e.textContent='');
  await audit(page,row,[]); assert.ok(row.failures.includes('invalid-local-design-review'));
  await page.locator('#atelierStatus').evaluate((e,text)=>e.textContent=text,notice);
  const namen = await page.locator('[data-paneel]').evaluateAll(xs => xs.map(x => x.dataset.paneel));
  assert.equal(namen.length, 9);
  for (const thema of ['licht', 'donker', 'bordeaux']) {
    await page.selectOption('#weergave', thema);
    for (const formaat of ['desktop', 'tablet', 'mobiel']) {
      await page.selectOption('#formaat', formaat);
      for (const naam of namen) {
        await page.locator(`.ds-atelier__nav a[href="#${naam}"]`).click();
        const maat = await page.locator('#voorbeeld').evaluate(el => ({ breedte: el.clientWidth, inhoud: el.scrollWidth }));
        assert.ok(maat.inhoud <= maat.breedte + 1, `${thema}/${formaat}/${naam}: ${JSON.stringify(maat)}`);
        assert.equal(await page.locator('[data-paneel]:not([hidden])').count(), 1);
        assert.equal(await page.locator('.ds-atelier__nav [aria-current="page"]').count(), 1);
      }
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('html').evaluate(el => el.dir = 'rtl');
  for (const naam of namen) {
    await page.locator(`.ds-atelier__nav a[href="#${naam}"]`).click();
    const over = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
    assert.equal(over, false, `smal RTL: ${naam}`);
  }
  assert.deepEqual(errors, []);
  await page.close();
});

test('filter, reiswensen, datumcontrole, agenda en bericht blijven lokale voorbeelden', { skip }, async () => {
  const page = await browser.newPage({ serviceWorkers: 'block' });
  const writes = [];
  const taalOpvragen = [];
  page.on('request', r => {
    if (new URL(r.url()).pathname === '/api/talen' && r.method() === 'POST' && r.postData() === '{}') taalOpvragen.push(r.url());
    else if (!['GET', 'HEAD'].includes(r.method())) writes.push(r.url());
  });
  await page.goto(srv.base + '/ds/atelier.html#selectie');
  await page.locator('[data-filter="Verblijf"]').click();
  assert.equal(await page.locator('[data-categorie]:not([hidden])').count(), 2);
  await page.locator('.ds-atelier__nav a[href="#verblijf"]').click();
  await page.fill('#kamerwens', 'Rustige kamer aan de tuin');
  await page.click('#meenemen');
  assert.match(await page.locator('[name="wensen"]').inputValue(), /Rustige kamer aan de tuin/);
  await page.fill('[name="vertrek"]', '2027-04-16');
  await page.locator('#reisformulier button[type="submit"]').click();
  assert.match(await page.locator('#formulierMelding').textContent(), /na uw aankomstdatum/);
  await page.fill('[name="vertrek"]', '2027-04-20');
  await page.locator('#reisformulier button').click();
  assert.match(await page.locator('#formulierMelding').textContent(), /niets is verstuurd/);
  await page.click('#sluitDialoog');
  await page.locator('.ds-atelier__nav a[href="#agenda"]').click();
  await page.locator('[data-groep="agenda"][data-dag="18"]').click();
  assert.equal(await page.locator('#dagleeg').isVisible(), true);
  assert.equal(await page.locator('#dagtijdlijn').isVisible(), false);
  await page.locator('.ds-atelier__nav a[href="#gesprek"]').click();
  await page.fill('#bericht', '<img src=x onerror=alert(1)>');
  await page.locator('#berichtformulier button').click();
  assert.equal(await page.locator('#gespreksstroom img').count(), 0);
  assert.match(await page.locator('#gespreksstroom').textContent(), /Lokaal voorbeeld · Niet verstuurd/);
  await page.waitForFunction(()=>window.RTGi18n && window.RTGAutoVertaling);
  assert.equal(taalOpvragen.length, 1, 'alleen de bestaande taalconfiguratie is opgevraagd');
  assert.deepEqual(writes, []);
  const teksten=[];
  await page.route('**/api/vertaal/ui',async route=>{
    const body=route.request().postDataJSON();teksten.push(...body.teksten);
    await route.fulfill({json:{naar:body.naar,teksten:body.teksten,voltooid:body.teksten.map(()=>false),volledig:false}});
  });
  const vertaling=page.waitForResponse(r=>r.url().endsWith('/api/vertaal/ui'));
  await page.evaluate(()=>RTGAutoVertaling.apply('yi'));await vertaling;
  assert.ok(teksten.length>0, 'de bestaande laag leest werkelijk interface');
  for(const eigen of ['Rustige kamer aan de tuin','<img src=x onerror=alert(1)>'])
    assert.ok(!teksten.some(t=>t.includes(eigen)), 'lokale inhoud ging naar UI-vertaling: '+eigen);
  await page.close();
});

test('vergelijking, detailtabs en programmakeuze werken samen met het reisconcept', { skip }, async () => {
  const page = await browser.newPage({ serviceWorkers: 'block' });
  await page.goto(srv.base + '/ds/atelier.html#selectie');
  assert.equal(await page.locator('#vergelijk').isDisabled(), true);
  await page.check('[data-vergelijk="cala"]');
  await page.check('[data-vergelijk="patio"]');
  await page.click('#vergelijk');
  assert.equal(await page.locator('#detailDialoog').isVisible(), true);
  assert.match(await page.locator('#dialoogInhoud').textContent(), /Casa de la Cala/);
  assert.match(await page.locator('#dialoogInhoud').textContent(), /Maison Patio/);
  assert.match(await page.locator('#dialoogInhoud').textContent(), /Nog niet bevestigd/);
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#detailDialoog').isVisible(), false);
  await page.click('[data-open-verblijf="patio"]');
  assert.equal(await page.locator('[data-paneel="verblijf"] h1').textContent(), 'Maison Patio');
  await page.locator('[data-paneel="verblijf"] h1').waitFor({ state: 'visible' });
  await page.locator('[data-verblijf-tab="0"]').focus();
  await page.keyboard.press('ArrowRight');
  assert.equal(await page.locator('#verblijf-paneel-1').isVisible(), true);
  await page.click('#meenemen');
  assert.match(await page.locator('[data-paneel="aanvraag"] [data-summary="verblijf"]').first().textContent(), /Maison Patio/);
  await page.fill('[name="reizigers"]', '3');
  assert.match(await page.locator('[data-paneel="aanvraag"] [data-summary="reizigers"]').textContent(), /3 reizigers/);
  await page.locator('.ds-atelier__nav a[href="#werkruimte"]').click();
  await page.locator('[data-paneel="werkruimte"] [data-event="lunch"]').click();
  await page.locator('#dialoogInhoud button').click();
  assert.match(await page.locator('[name="wensen"]').inputValue(), /rustige lunch aan de kust/);
  await page.close();
});

test('primaire links behouden tekstcontrast in alle drie de weergaven', { skip }, async () => {
  const page = await browser.newPage();
  await page.goto(srv.base + '/ds/atelier.html');
  for (const thema of ['licht', 'donker', 'bordeaux']) {
    await page.selectOption('#weergave', thema);
    const ratios = await page.locator('[data-paneel="werkruimte"] :is(a.ds-reisregie__button, .ds-reisregie__day b, .ds-reisregie__time)').evaluateAll(xs => {
      const luminance = rgb => rgb.match(/[\d.]+/g).slice(0,3).map(Number).map(x => rgb.startsWith('color(srgb') ? x : x / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((sum,v,i) => sum + v * [.2126,.7152,.0722][i], 0);
      return xs.map(el => { const s = getComputedStyle(el); let parent = el, bg = s.backgroundColor; while (bg === "rgba(0, 0, 0, 0)" && parent.parentElement) { parent = parent.parentElement; bg = getComputedStyle(parent).backgroundColor; } const a = luminance(s.color), b = luminance(bg); return (Math.max(a,b)+.05)/(Math.min(a,b)+.05); });
    });
    assert.ok(ratios.every(r => r >= 4.5), `${thema}: ${ratios.join(', ')}`);
  }
  await page.close();
});


test('merkdetails volgen hover, focus en aanraken en respecteren minder beweging', { skip }, async () => {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  await page.goto(srv.base + '/ds/atelier.html#werkruimte');
  assert.equal(await page.locator('[data-paneel] img[src*="/images/brand/"]').count(), 0);
  const link = page.locator('[data-paneel="werkruimte"] .ds-reisregie__button').first();
  const detail = () => link.evaluate(el => {
    const s = getComputedStyle(el, '::after');
    return { opacity: s.opacity, background: s.backgroundImage, transition: s.transitionDuration };
  });
  assert.equal((await detail()).opacity, '0');
  await link.hover();
  assert.equal((await detail()).opacity, '1');
  assert.match((await detail()).background, /linear-gradient/);
  assert.equal((await detail()).transition, '0s');
  await page.mouse.move(0, 0);
  await page.keyboard.press('Tab');
  await link.focus();
  assert.equal((await detail()).opacity, '1');
  assert.equal(await link.evaluate(el => getComputedStyle(el).outlineStyle), 'solid');
  await page.close();
  const touch = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
  await touch.goto(srv.base + '/ds/atelier.html#werkruimte');
  assert.equal(await touch.evaluate(() => matchMedia('(hover: none)').matches), true);
  const target = touch.locator('.ds-atelier__nav a[href="#werkruimte"]');
  const box = await target.boundingBox();
  await touch.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await touch.mouse.down();
  assert.equal(await target.evaluate(el => getComputedStyle(el, '::after').opacity), '1');
  assert.equal(await target.evaluate(el => getComputedStyle(el).transform), 'none');
  await touch.mouse.up();
  await touch.locator('.ds-atelier__nav a[href="#agenda"]').click();
  const heading = touch.locator('[data-paneel="agenda"] h1');
  await heading.waitFor({ state: 'visible' });
  await heading.focus();
  assert.equal(await heading.evaluate(el => getComputedStyle(el).outlineStyle), 'none');
  await touch.close();
});

test('Edge blijft bereikbaar en brengt context, navigatie en lokale wensen samen', { skip }, async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.goto(srv.base + '/ds/atelier.html#agenda');
  const dock = page.locator('.ds-reisregie__edge');
  assert.equal((await dock.locator('[data-edge-view="nav"]').innerText()).trim(), '');
  await page.click('[data-edge-mode="apps"]');
  await page.locator('[data-edge-view="apps"] a[href="#omgeving"]').click();
  await page.locator('[data-paneel="omgeving"] h1').waitFor({state:'visible'});
  await page.locator('.ds-atelier__nav a[href="#agenda"]').click();
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    const b = await dock.boundingBox();
    assert.ok(b.x >= 0 && b.x + b.width <= width + 1 && b.y + b.height <= 844 && b.y > 0);
    await page.click('[data-edge-open="acties"]');
    assert.equal(await page.locator('#edgePaneel').isVisible(), true);
    assert.match(await page.locator('#edgeContext').textContent(), /Uw agenda/);
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#edgePaneel').isVisible(), false);
    await page.waitForFunction(() => document.querySelector('[data-edge-open="acties"]').getAttribute('aria-expanded') === 'false');
  }
  await page.locator('[data-edge-view="nav"] [data-edge-mode="rahul"]').click();
  await page.fill('#edgeVraagTekst', 'Een rustige middag aan zee.');
  await page.locator('#edgeVraag button[type="submit"]').click();
  assert.match(await page.locator('[name="wensen"]').inputValue(), /Een rustige middag aan zee/);
  await page.keyboard.press('Escape');
  await page.click('[data-edge-open="menu"]');
  await page.locator('.ds-reisregie__edgemenu a[href="#omgeving"]').click();
  await page.locator('[data-paneel="omgeving"] h1').waitFor({ state: 'visible' });
  assert.equal(await page.locator('#edgePaneel').isVisible(), false);
  await page.close();
});

test('Edge krimpt bij scrollen tot lippen en opent zonder meteen Rahul te activeren', { skip }, async () => {
  for (const reducedMotion of ['reduce', 'no-preference']) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion });
    await page.goto(srv.base + '/ds/atelier.html#agenda');
    const dock = page.locator('.ds-reisregie__edge');
    await page.evaluate(() => window.scrollBy(0, 180));
    await page.waitForFunction(() => document.querySelector('.ds-reisregie__edge').getBoundingClientRect().width <= 77);
    const lips = page.getByRole('button', { name: 'Edge openen', exact: true });
    assert.equal(await lips.getAttribute('aria-expanded'), 'false');
    assert.equal(await page.getByRole('button', { name: 'Menu openen' }).count(), 0);
    const box = await lips.boundingBox();
    assert.ok(box.width >= 44 && box.height >= 44);
    assert.ok(Math.abs(box.x + box.width / 2 - 195) < 2, 'Lippen blijven gecentreerd');
    await page.waitForFunction(() => Number(getComputedStyle(document.querySelector('[data-edge-view="nav"]'), '::before').opacity) === 0);
    await lips.click();
    await page.waitForFunction(() => document.querySelector('.ds-reisregie__edge').getBoundingClientRect().width > 350);
    assert.equal(await page.locator('#edgeVraag').isVisible(), false);
    assert.equal(await page.getByRole('button', { name: 'Menu openen' }).isVisible(), true);
    await page.locator('[data-edge-view="nav"] [data-edge-mode="rahul"]').click();
    await page.fill('#edgeVraagTekst', 'Behoud mijn invoer tijdens scrollen');
    await page.evaluate(() => window.scrollBy(0, 100));
    assert.equal(await page.locator('#edgeVraagTekst').inputValue(), 'Behoud mijn invoer tijdens scrollen');
    assert.equal(await dock.evaluate(e => e.classList.contains('ds-reisregie__edge--compact')), false);
    await page.close();
  }
});

test('Edge-paneel houdt donkere aanraakstaten en subtiele toetsenbordfocus', { skip }, async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' });
  await page.goto(srv.base + '/ds/atelier.html#agenda');
  for (const theme of ['licht', 'donker', 'bordeaux']) {
    await page.selectOption('#weergave', theme);
    await page.locator('[data-edge-open="acties"]').tap();
    assert.equal(await page.locator('#edgeTitel').evaluate(e => e === document.activeElement), true);
    assert.equal(await page.locator('#edgeTitel').evaluate(e => getComputedStyle(e).outlineStyle), 'none');
    const panelBackground = await page.locator('#edgePaneel').evaluate(e => getComputedStyle(e).backgroundImage);
    assert.ok(!panelBackground.includes('rgba'), 'Paneel heeft een ondoorzichtige ondergrond');
    const link = page.locator('[data-edge-tab="acties"] a[href="#agenda"]');
    assert.equal(await link.evaluate(e => getComputedStyle(e).webkitTapHighlightColor), 'rgba(0, 0, 0, 0)');
    const b = await link.boundingBox();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await page.mouse.down();
    assert.equal(await link.evaluate(e => getComputedStyle(e).backgroundColor), 'rgba(255, 246, 229, 0.08)');
    await page.mouse.move(0, 0); await page.mouse.up();
    await page.locator('#edgeTitel').focus();
    await page.keyboard.press('Tab');
    assert.equal(await page.locator('#edgeSluiten').evaluate(e => getComputedStyle(e).outlineWidth), '1px');
    await page.keyboard.press('Escape');
  }
  await page.close();
});
