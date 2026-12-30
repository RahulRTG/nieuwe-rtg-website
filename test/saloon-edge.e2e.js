/* De goedgekeurde mobiele Saloon gebruikt één echte Edge, ook in de lezer.
   Publiceer bij de bron: geen onderschepte succesantwoorden of nepkaarten.
   De vertraagde lezing bewijst dat teruggaan een oud antwoord ongeldig maakt. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const pw = require('playwright');
const { edgeUit } = require('./lib/edge-uit');
const { startServer, stopHard, browserOpties, geenBrowser, letOpFouten, edgeActies } = require('./helper');

test('Saloon houdt Edge bereikbaar bij lezen, bewaren, teruggaan en bronuitval', { skip: geenBrowser(pw) }, async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-saloon-edge-'));
  let srv, browser;
  try {
    srv = await startServer({ env: { RTG_DATA_DIR: tmp, SMTP_URL: '' } });
    const api = async (pad, body, token) => {
      const r = await fetch(srv.base + pad, { method: 'POST', headers: { 'Content-Type': 'application/json',
        Authorization: 'Bearer ' + (token || '') }, body: JSON.stringify(body || {}) });
      assert.ok(r.ok, pad + ': ' + r.status); return r.json();
    };
    const lid = await api('/api/auth/register', { name: 'Saloon Lezer', email: 'edgelezer@example.test', phone: '0612345678',
      password: 'geheim123', geboortedatum: '1990-01-01', tier: 'rtg' });
    require('./helper').maakBetaaldRtgTestaccount(tmp, 'edgelezer@example.test');
    const rooster = await api('/api/supplier/roster', { code: 'BODE' });
    const zaak = await api('/api/supplier/login', { code: 'BODE', staffId: rooster.staff.find(x => x.role === 'manager').id, pin: '1234' });
    const nieuw = await api('/api/supplier/redactie/artikel/bewaar', { titel: 'Een nieuwe blik op de buurt',
      chapo: 'Een verhaal over de plekken die mensen samenbrengen.', rubriek: 'Stad',
      beeld: '/images/editorial/living-nearby.webp', inhoud: 'In deze proefpublicatie ontmoeten bewoners elkaar aan het water.\nDit is de volledige tekst uit de redactie.' }, zaak.token);
    await api('/api/supplier/redactie/artikel/publiceer', { id: nieuw.artikel.id }, zaak.token);
    await api('/api/wereld/modus', { modus: 'alles', saloon: { bronnen: ['nieuws'] } }, lid.token);
    browser = await pw.chromium.launch(browserOpties(pw, { headless: true }));
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    page.setDefaultTimeout(12000);
    const fouten = []; letOpFouten(page, fouten);
    await page.addInitScript(token => { localStorage.setItem('rtg_member_token', token); localStorage.setItem('rtg_lang', 'nl'); }, lid.token);
    await page.goto(srv.base + '/apps/wereld.html');
    await page.waitForSelector('.ds-edge__balk',{state:'attached'});
    if (await page.locator('#rtg-cookie button').isVisible()) await page.locator('#rtg-cookie button').click();
    const kaart = page.locator('[data-saloon-id="nieuws:BODE:' + nieuw.artikel.id + '"]');
    const lezer = page.locator('#saloonArtikel');
    await kaart.waitFor(); await page.evaluate(() => document.fonts.ready);
    const foto = async naam => {
      if (process.env.SALOON_DESIGN_OUTPUT) await page.screenshot({ path: path.join(process.env.SALOON_DESIGN_OUTPUT, naam + '.png'), fullPage: false });
    };
    async function meet() {
      await page.waitForSelector('.ds-edge__balk',{state:'attached'});
      await edgeUit(page);
      await page.waitForFunction(()=>{
        const r=document.querySelector('.ds-edge__balk').getBoundingClientRect();
        return r.left>=0 && r.right<=innerWidth+1 && r.bottom<=innerHeight+1 && r.width>0;
      });
      assert.equal(await page.locator('.ds-edge__balk').count(),1);
      const maat=await page.locator('.ds-edge__balk').evaluate(n=>[...n.querySelectorAll(':scope > button,:scope > a')].map(b=>({
        id:b.dataset.dsEdge || (b.getAttribute("href") === "/apps/wereld.html" ? "werelden" : null),w:b.getBoundingClientRect().width,h:b.getBoundingClientRect().height
      })));
      assert.deepEqual(maat.map(x=>x.id),['home','werelden','rahul','acties','menu']);
      assert.ok(maat.every(x=>x.w>=44 && x.h>=44));
      const overloop = await page.evaluate(() => ({ breedte: innerWidth, document: document.documentElement.scrollWidth,
        elementen: [...document.querySelectorAll('main *')].filter(n => n.getBoundingClientRect().right > innerWidth + 1).map(n => n.tagName + '.' + n.className) }));
      assert.ok(overloop.document <= overloop.breedte + 1, JSON.stringify(overloop));
      assert.equal(await page.locator('.social-nav').isVisible(), false);
    }
    for (const width of [320, 390, 834, 1440]) {
      await page.setViewportSize({ width, height: 900 }); await page.evaluate(() => scrollTo(0, 0));
      await foto('saloon-gebouwd-' + width); await meet();
      if (width === 390 || width === 1440) await foto('saloon-gebouwd-' + width);
      await kaart.getByRole('button', { name: 'Lees artikel' }).click();
      await lezer.getByText('Dit is de volledige tekst uit de redactie.', { exact: true }).waitFor();
      assert.equal(await page.locator('dialog[open]').count(), 0, 'de lezer sluit Edge niet op in een modal');
      await meet();
      assert.equal(await page.locator('.rtg-edge-top').isVisible(), false, 'de oude bovenrand blijft weg');
      assert.equal(await page.locator('.rtg-v4-header').isVisible(), false, 'de artikeltakenkop vervangt de globale kop tijdens lezen');
      assert.equal(await lezer.locator('img').getAttribute('src'), '/images/editorial/living-nearby.webp');
      if (width === 390) await foto('saloon-verhaal-gebouwd');
      await lezer.locator('[data-terug]').click(); await lezer.waitFor({ state: 'hidden' });
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await kaart.getByRole('button', { name: 'Lees artikel' }).click();
    await lezer.locator('h1').waitFor();
    await edgeActies(page);
    await page.locator('#dsEdgeBlad').getByRole('button',{name:'Artikel bewaren of verwijderen',exact:true}).click();
    await lezer.locator('[data-lezer-bewaar][aria-pressed="true"]').waitFor();
    assert.ok((await api('/api/wereld/state', {}, lid.token)).saloon.voorkeuren.bewaard.includes('nieuws:BODE:' + nieuw.artikel.id));
    await page.goBack(); await lezer.waitFor({ state: 'hidden' });
    await page.goForward(); await lezer.locator('h1').waitFor();
    // Vooruit haalt de editie weer op en houdt de actuele bewaarstand.
    assert.equal(await lezer.locator('[data-lezer-bewaar]').getAttribute('aria-pressed'), 'true');
    await page.reload(); await lezer.locator('h1').waitFor();
    assert.equal(await lezer.locator('[data-lezer-bewaar]').getAttribute('aria-pressed'), 'true');
    await lezer.locator('[data-terug]').click(); await lezer.waitFor({ state: 'hidden' });
    await page.evaluate(() => scrollTo(0, 0));
    await edgeUit(page);
    await page.locator('[data-ds-edge="menu"]').click();
    await page.locator('#dsEdgeBlad:not([hidden])').waitFor();
    assert.ok(await page.locator('#dsEdgeBlad a').count() >= 4);
    // Het gedeelde DS-menu gebruikt nu een dekkend vlak, geen transparante blurlaag.
    const vlak=await page.locator('#dsEdgeBlad').evaluate(n=>{const s=getComputedStyle(n);return {grond:s.backgroundColor,inkt:s.color,schaduw:s.boxShadow};});
    const {kleur,opGrond}=require('../scripts/a11ykeuring'),grond=kleur(vlak.grond),inkt=kleur(vlak.inkt);
    assert.ok(grond&&grond[3]===1&&inkt,'het menu heeft een meetbaar, dekkend contrastvlak');
    assert.ok(opGrond(inkt,[grond]).verhouding>=4.5,'menutekst blijft leesbaar');
    assert.notEqual(vlak.schaduw,'none','het menu behoudt zijn gedeelde systeemschaduw');
    await foto('saloon-menu-gebouwd'); await page.keyboard.press('Escape');
    await page.locator('[data-dichtbij]').click();
    assert.equal(await page.locator('#saloonKeuzes').getAttribute('open'), '');
    await page.locator('#saloonFilters [name="plaats"]').fill('PlaatsZonderPublicaties');
    await page.getByRole('button', { name: 'Keuzes toepassen' }).click();
    await page.waitForFunction(() => document.querySelector('#saloonStatus').textContent.startsWith('0 resultaten'));
    assert.equal(await page.locator('[data-saloon-id]').count(), 0);
    await page.reload();
    await page.locator('[data-dichtbij][aria-pressed="true"]').waitFor();
    await page.locator('[data-vorm="overzicht"]').click(); await kaart.waitFor();
    assert.equal((await api('/api/wereld/state', {}, lid.token)).saloon.voorkeuren.plaats, '');
    // Een fout bij de bron krijgt een herstelpad; er verschijnt geen oude tekst.
    await page.route('**/api/krant/artikel', route => route.fulfill({ status: 503, contentType: 'application/json', body: '{"error":"De krant is tijdelijk niet beschikbaar."}' }));
    await kaart.getByRole('button', { name: 'Lees artikel' }).click();
    await lezer.getByText('De krant is tijdelijk niet beschikbaar.', { exact: true }).waitFor();
    assert.equal(await lezer.locator('h1').count(), 0);
    await page.unroute('**/api/krant/artikel'); await lezer.getByRole('button', { name: 'Opnieuw proberen' }).click();
    await lezer.locator('h1').waitFor(); await lezer.locator('[data-terug]').click(); await lezer.waitFor({ state: 'hidden' });
    let vrij, begonnen;
    const gestart = new Promise(r => { begonnen = r; }), wachten = new Promise(r => { vrij = r; });
    await page.route('**/api/krant/artikel', async route => { begonnen(); await wachten; await route.continue(); });
    await kaart.getByRole('button', { name: 'Lees artikel' }).click(); await gestart;
    await lezer.locator('[data-terug]').click(); await lezer.waitFor({ state: 'hidden' });
    const antwoord = page.waitForResponse('**/api/krant/artikel'); vrij(); await antwoord;
    await page.waitForLoadState('networkidle');
    assert.equal(await lezer.isVisible(), false, 'een laat antwoord mag de gesloten lezer niet heropenen');
    assert.equal(await lezer.textContent(), '');
    assert.deepEqual(fouten.filter(x => !String(x).includes('503')), []);
  } finally { if (browser) await browser.close(); await stopHard(srv && srv.child); fs.rmSync(tmp, { recursive: true, force: true }); }
});
