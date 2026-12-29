'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), crypto = require('node:crypto');
const h = require('./helper');
const pw = h.laadPlaywright(), skip = h.geenBrowser(pw);

test('Rahul-concept bewaren, heropenen, twee eigen werkstukken en actuele toegang', { skip, timeout: 180000 }, async () => {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-widget-reis-http-'));
  let srv, browser;
  try {
    srv = await h.startServer({ env: { RTG_DATA_DIR: map, RTG_STORE: 'sqlite', SMTP_URL: '', RTG_EXTERNE_AI_UIT: '1', OFFICE_CODE: 'REISPROEF' } });
    async function api(pad, body, token) {
      const r = await fetch(srv.base + pad, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body || {}) });
      return { status: r.status, body: await r.json() };
    }
    async function lid() {
      const r = await api('/api/auth/register', { name: 'Reisproef', email: 'widget-' + crypto.randomUUID() + '@voorbeeld.test',
        phone: '06' + crypto.randomInt(10000000, 99999999), password: 'Reisproef123!', geboortedatum: '1980-01-01', pasApp: 'rtg' });
      assert.equal(r.status, 200); return r.body.token;
    }
    const token = await lid(), ander = await lid();
    const office = (await api('/api/office/login', { code: 'REISPROEF' })).body.token;
    await h.elevateTier(srv.base, token, 'lifestyle', office);
    browser = await pw.chromium.launch(h.browserOpties(pw));
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, serviceWorkers: 'block' });
    await ctx.addInitScript(t => { if(!localStorage.getItem('rtg_member_token'))localStorage.setItem('rtg_member_token', t); localStorage.setItem('rtg_cookieinfo_v1', '1'); localStorage.setItem('rtg_lang', 'nl'); }, token);
    const page = await ctx.newPage(), fouten = h.letOpFouten(page, []);
    await page.goto(srv.base + '/apps/reisboek.html');
    await page.locator('.ds-edge__balk [data-ds-edge="rahul"]').click();
    await page.getByText('Vraag Rahul', { exact: true }).click();
    await page.getByRole('textbox', { name: 'Vraag Rahul', exact: true }).fill('Ik wil met zes vrienden vier dagen naar Rome, maximaal €800 per persoon.');
    await page.getByRole('textbox', { name: 'Vraag Rahul', exact: true }).press('Enter');
    await page.locator('[data-reisconcept-bewaren]').waitFor();
    await page.locator('.rtg-conceptwerk input[name="reizigers"]').fill('8');
    await page.locator('.rtg-conceptwerk input[name="reizigers"]').press('Tab');
    await page.locator('.rtg-conceptwerk[data-versie="2"]').waitFor();
    await page.locator('[data-reisconcept-bewaren]').click();
    const link = page.getByRole('link', { name: 'Open mijn reisvoorbereiding' });
    await link.waitFor();
    const href = await link.getAttribute('href');
    const reizen = (await api('/api/member/rechterhand/reisboek', {}, token)).body.reizen;
    assert.equal(reizen.length, 1);
    const reis = reizen[0], ref = { id: reis.voorbereiding.bron.id, versie: reis.voorbereiding.bron.versie };
    assert.equal(reis.voorbereiding.waarden.reizigers, 8);
    assert.equal((await api('/api/member/rechterhand/reis/zet', { concept: ref }, ander)).status, 403);
    await h.elevateTier(srv.base, ander, 'lifestyle', office);
    assert.equal((await api('/api/member/rechterhand/reis/zet', { concept: ref }, ander)).status, 404);
    const dubbel = await Promise.all([1, 2].map(n => api('/api/member/rechterhand/reis/zet', { concept: ref, proef: n }, token)));
    dubbel.forEach(r => { assert.equal(r.status, 200); assert.equal(r.body.reis.id, reis.id); });
    await link.click();
    await page.locator('#rbBeheer[open]').waitFor();
    assert.match(await page.locator('#rbBeheerInhoud').innerText(), /8 reizigers.*4 dagen.*800/);
    await page.waitForFunction(id => window.RTGAdaptief?.context()?.object?.id === id, reis.id);
    const form = page.locator('form[data-lijst="programma"]');
    await form.locator('[name="tekst"]').fill('Eigen wandeling Rome');
    await form.getByRole('button', { name: '+ Toevoegen' }).click();
    await page.locator('#rbBeheerInhoud').getByText('Eigen wandeling Rome', { exact: true }).waitFor();
    // Een tweede bron, geen kopie van dezelfde voorbereiding.
    const tweedeConcept = (await api('/api/fluister', { q: 'Ik wil met twee personen drie dagen naar Milaan, maximaal €600 per persoon.', plafond: 'tonen' }, token)).body.taak.concept;
    const tweede = await api('/api/member/rechterhand/reis/zet', { concept: { id: tweedeConcept.id, versie: tweedeConcept.versie } }, token);
    assert.equal(tweede.status, 200, JSON.stringify(tweede.body));
    const tab2 = await ctx.newPage();
    await tab2.goto(srv.base + '/apps/reisboek.html?reis=' + tweede.body.reis.id);
    await tab2.locator('#rbBeheer[open]').waitFor();
    assert.match(await tab2.locator('#rbBeheerInhoud').innerText(), /Milaan/);
    assert.doesNotMatch(await tab2.locator('#rbBeheerInhoud').innerText(), /Eigen wandeling Rome/);
    await page.reload();
    await page.locator('#rbBeheerInhoud').getByText('Eigen wandeling Rome', { exact: true }).waitFor();
    assert.equal(new URL(page.url()).search, new URL(href, srv.base).search);
    assert.equal((await api('/api/reisbureau/mijn', {}, token)).body.aanvragen.length, 0, 'bewaren is geen aanvraag');
    // De compacte widget opent twee brongebonden werkstukken in dezelfde host.
    const host = await ctx.newPage();
    const hostFouten=[]; h.letOpFouten(host,hostFouten);
    await host.goto(srv.base + '/apps/reisboek.html');
    await host.waitForFunction(() => window.RTGDesktopHome?.current);
    await host.locator('.wd-app-controls > summary').click();
    await host.locator('#wdSearch').fill('reisboek');
    await host.locator('.wd-library [data-widget="reisboek"]').getByRole('button', {name:'Voeg toe aan uw widgets'}).click();
    await host.locator('.wd-favorites [data-resume-trip="' + reis.id + '"]').click();
    const eersteFrame = host.frameLocator('iframe[data-widget-instance="widget-1"]');
    await eersteFrame.locator('#rbBeheer[open]').waitFor();
    await eersteFrame.locator('form[data-lijst="programma"] [name="tekst"]').fill('Nog niet opgeslagen Rome');
    await host.locator('.wd-focus-head').getByRole('button', { name: 'Terug naar uw overzicht' }).click();
    await host.locator('.wd-favorites [data-resume-trip="' + tweede.body.reis.id + '"]').click();
    const tweedeFrame = host.frameLocator('iframe[data-widget-instance="widget-2"]');
    await tweedeFrame.locator('#rbBeheer[open]').waitFor();
    assert.equal(await tweedeFrame.locator('form[data-lijst="programma"] [name="tekst"]').inputValue(), '');
    assert.equal(await host.evaluate(()=>window.RTGEdgeRahulzicht.lees(window).context.verwijzingen[0].id),tweede.body.reis.id);
    await host.locator('[data-widget-instance="widget-1"]').first().click();
    assert.equal(await eersteFrame.locator('form[data-lijst="programma"] [name="tekst"]').inputValue(), 'Nog niet opgeslagen Rome');
    await host.waitForFunction(()=>window.RTGDesktopHome.current.frame.instances()[0].title.includes('Rome'));
    assert.equal(await host.evaluate(()=>window.RTGEdgeRahulzicht.lees(window).context.verwijzingen[0].id),reis.id);
    await host.evaluate(()=>window.RTGDesktopHome.current.frame.active().doc.querySelector('#rbBeheer').scrollTop=0);
    await require('./lib/ds-toets').beeld(host,'reiswerkstukken-desktop');
    await host.setViewportSize({width:390,height:844});
    assert.ok(await host.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    await require('./lib/ds-toets').beeld(host,'reiswerkstukken-mobiel');
    assert.deepEqual(hostFouten,[]);
    await host.close();
    // Een andere actor mag dezelfde bronverwijzing niet hervatten.
    await page.evaluate(t => localStorage.setItem('rtg_member_token', t), ander);
    await page.reload();
    await page.waitForFunction(() => document.getElementById('melding').textContent.includes('niet beschikbaar'));
    assert.equal(await page.locator('#rbBeheer[open]').count(), 0);
    assert.deepEqual(fouten, []);
    await ctx.close();
  } finally { if (browser) await browser.close(); if (srv) h.stop(srv); fs.rmSync(map, { recursive: true, force: true }); }
});
