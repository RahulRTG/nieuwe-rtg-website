'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { startServer, stopHard, laadPlaywright, browserOpties, letOpFouten } = require('./helper');
test('een laat Concern-antwoord vervangt nooit de inmiddels gekozen onderneming', { timeout: 60000 }, async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-concern-context-'));
  let srv, browser; const vrijgaven = [];
  async function begrens(p) {
    let timer;
    try { return await Promise.race([p, new Promise((resolve, reject) => {
      timer = setTimeout(() => reject(new Error('Verwacht serverantwoord niet binnen 15 seconden ontvangen')), 15000);
    })]); } finally { clearTimeout(timer); }
  }
  try {
    srv = await startServer({ env: { RTG_DATA_DIR: tmp, SMTP_URL: '' } });
    const api = async (pad, body, token) => {
      const r = await fetch(srv.base + pad, { method: 'POST', headers: { 'Content-Type': 'application/json',
        ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body) });
      assert.equal(r.status, 200); return r.json();
    };
    const token = (await api('/api/auth/register', { name: 'Contextbeheer', email: 'context@example.test',
      phone: '0612345678', password: 'geheim12345', geboortedatum: '1988-01-01', tier: 'rtg' })).token;
    assert.ok(token);
    const a = (await api('/api/concern/entiteit/nieuw', { naam: 'Onderneming Alfa', land: 'NL' }, token)).entiteit.id;
    const b = (await api('/api/concern/entiteit/nieuw', { naam: 'Onderneming Bravo', land: 'NL' }, token)).entiteit.id;
    const va = (await api('/api/concern/vestiging/nieuw', { entiteit: a, naam: 'Locatie Alfa' }, token)).vestiging.id;
    const vb = (await api('/api/concern/vestiging/nieuw', { entiteit: b, naam: 'Locatie Bravo' }, token)).vestiging.id;
    const pw = laadPlaywright(); assert.ok(pw);
    browser = await pw.chromium.launch(browserOpties(pw));
    // Zonder service worker: die neemt op een traag systeem halverwege de
    // verzoeken over, en dan ziet page.route het tegengehouden antwoord nooit.
    const context = await browser.newContext({ serviceWorkers: 'block', storageState: { cookies: [], origins: [{ origin: srv.base,
      localStorage: [{ name: 'rtg_member_token', value: token }, { name: 'rtg_cookieinfo_v1', value: '1' }] }] } });
    const page = await context.newPage(); const fouten = []; letOpFouten(page, fouten);
    let entiteitAanvragen = 0;
    page.on('request', r => { if(r.url().endsWith('/api/concern/entiteit')) ++entiteitAanvragen; });
    await page.goto(srv.base + '/apps/concern.html', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-vestiging-beheer]');
    await page.selectOption('#kiezer', b);
    await page.waitForSelector('[data-vestiging-beheer="' + vb + '"]');
    let vrijgeven, ontvangen;
    const wacht = new Promise(resolve => { vrijgeven = resolve; });
    vrijgaven.push(vrijgeven);
    const onderweg = new Promise(resolve => { ontvangen = resolve; });
    await page.route('**/api/concern/entiteit', async route => {
      if (route.request().postDataJSON().entiteit !== a) return route.continue();
      const response = await route.fetch(); ontvangen(); await wacht;
      await route.fulfill({ response });
    });
    await page.selectOption('#kiezer', a); await begrens(onderweg);
    await page.selectOption('#kiezer', b);
    await page.waitForSelector('[data-vestiging-beheer="' + vb + '"]');
    const laat = page.waitForResponse(r => r.url().endsWith('/api/concern/entiteit') && r.request().postDataJSON().entiteit === a);
    vrijgeven(); await (await laat).finished();
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    assert.equal(await page.inputValue('#kiezer'), b);
    assert.equal(await page.locator('#titel').textContent(), 'Onderneming Bravo');
    assert.equal(await page.locator('[data-vestiging-beheer="' + va + '"]').count(), 0);
    assert.equal(await page.locator('[data-vestiging-beheer="' + vb + '"]').count(), 1);
    assert.equal(entiteitAanvragen, 4, 'één leesronde per keuze, geen stapelende change-handlers');
    // Een echte tweede tab wijzigt hetzelfde accountopslagvak terwijl een
    // nieuw serverantwoord nog onderweg is. De gedeelde schil herlaadt dan
    // (world-desktop-frame.js, storage); de test mag daarbij niet zelf het
    // verwijderde token opnieuw injecteren.
    await page.unroute('**/api/concern/entiteit');
    let vrij2, ontvangen2, afgehandeld;
    const wacht2 = new Promise(resolve => { vrij2 = resolve; });
    vrijgaven.push(vrij2);
    const onderweg2 = new Promise(resolve => { ontvangen2 = resolve; });
    const klaar2 = new Promise(resolve => { afgehandeld = resolve; });
    await page.route('**/api/concern/entiteit', async route => {
      try {
        const response = await route.fetch(); ontvangen2(); await wacht2; await route.fulfill({ response });
      } finally { afgehandeld(); }
    }, { times: 1 });
    await page.selectOption('#kiezer', a); await begrens(onderweg2);
    const ander = await page.context().newPage();
    await ander.goto(srv.base + '/site/404.html', { waitUntil: 'domcontentloaded' });
    assert.equal(new URL(ander.url()).origin, new URL(page.url()).origin);
    // De melding staat EERST op de oude pagina en pas na het herladen op de nieuwe.
    // Wie op de tekst alleen wacht, meet op een traag systeem de oude pagina en
    // wordt door het herladen onderbroken. Het merk verdwijnt met die pagina.
    await page.evaluate(() => { window.__voorAccountwissel = true; });
    await ander.evaluate(() => localStorage.removeItem('rtg_member_token'));
    await page.waitForFunction(() => !window.__voorAccountwissel &&
      /Uw account is gewijzigd|Log eerst in/.test(document.querySelector('#hoofd')?.textContent || ''));
    assert.equal(await page.evaluate(() => localStorage.getItem('rtg_member_token')), null);
    vrij2(); await begrens(klaar2);
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    assert.equal(await page.locator('[data-vestiging-beheer]').count(), 0);
    assert.equal(await page.locator('#kiezer option').count(), 0);
    assert.match(await page.locator('#hoofd').textContent(), /Uw account is gewijzigd|Log eerst in/);
    assert.equal(await page.evaluate(() => localStorage.getItem('rtg_member_token')), null);
    assert.deepEqual(fouten, []);
  } finally {
    vrijgaven.forEach(fn => fn());
    if (browser) await browser.close();
    if (srv) await stopHard(srv.child);
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
