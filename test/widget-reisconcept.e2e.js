'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), crypto = require('node:crypto');
const h = require('./helper');
const pw = h.laadPlaywright(), skip = h.geenBrowser(pw);

test('Rahul-concept bewaren, heropenen, twee eigen werkstukken en actuele toegang', { skip, timeout: 180000 }, async () => {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-widget-reis-http-'));
  let srv, browser, motor;
  try {
    motor = await require('./lib/echte-motor').startEchteMotor();
    srv = await h.startServer({ env: { RTG_DATA_DIR: map, RTG_STORE: 'sqlite', RTG_MOTOR_REKEN_URL: motor.url, RTG_EDGE_RUST: 'motor', SMTP_URL: '', RTG_EXTERNE_AI_UIT: '1', OFFICE_CODE: 'REISPROEF' } });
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
    await page.locator('.ds-edge__mond').click();
    await page.locator('.ds-edge__balk [data-ds-edge="rahul"]').click();
    await page.getByRole('textbox', { name: 'Vraag het Rahul', exact: true }).fill('Ik wil met zes vrienden vier dagen naar Rome, maximaal €800 per persoon.');
    await page.getByRole('textbox', { name: 'Vraag het Rahul', exact: true }).press('Enter');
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
    // Hetzelfde Rahul-werkstuk loopt door naar een echte EAP-aanvraag.
    const aanbod=(await api('/api/reisbureau',{},token)).body.reizen;
    assert.ok(aanbod.length>=2);
    await page.locator('[data-reis-aanvraag] a').click();
    await page.locator('#lijst [data-id="'+aanbod[0].id+'"]').click();
    assert.equal(await page.locator('#rAantal').textContent(),'8');
    let confirmations=0;
    await page.route('**/api/member/doe/eap/confirm',async route=>{
      confirmations++; const response=await route.fetch();assert.equal(response.status(),200);
      await route.abort('connectionreset'); // Alleen het antwoord gaat verloren.
    });
    // De broncontrole van eerdere uitvoeringen moet klaar zijn voordat de actie beschikbaar is.
    await page.waitForFunction(()=>!document.querySelector('#rReview').disabled);
    await require('./lib/edge-uit').edgeUit(page);
    await page.locator('.ds-edge__balk [data-ds-edge="acties"]').click();
    await page.locator('[data-ds-action-id="travel.edge.continue"]').click();
    await page.locator('#rBoek').waitFor({state:'visible'});
    assert.equal((await api('/api/reisbureau/mijn',{},token)).body.aanvragen.length,0);
    await page.locator('#rBoek').click();
    await page.waitForFunction(()=>/uitkomst is onbekend/i.test(document.querySelector('#rStatus').textContent));
    await page.locator('#rCheck').click();
    await page.waitForFunction(()=>/teruggevonden/.test(document.querySelector('#rStatus').textContent));
    const ontvangen=(await api('/api/reisbureau/mijn',{},token)).body.aanvragen;
    assert.equal(ontvangen.length,1);assert.equal(ontvangen[0].personen,8);
    assert.deepEqual(ontvangen[0].voorbereiding,{soort:'reisboek',id:reis.id});
    const uitvoeringen=(await api('/api/member/doe/eap/list',{protocol:1},token)).body.operation;
    const uitgevoerd=uitvoeringen.find(o=>o.input.reisboekId===reis.id);
    assert.equal(uitgevoerd.state,'succeeded');assert.equal(uitgevoerd.evidence.effects.dossier.verified,true);
    assert.equal(confirmations,1);await page.unroute('**/api/member/doe/eap/confirm');
    await page.goto(srv.base+'/apps/reisboek.html?reis='+reis.id);await page.reload();
    await page.locator('[data-reis-aanvraag]').filter({hasText:ontvangen[0].ref}).waitFor();
    await tab2.reload();await tab2.getByText('Geen gekoppelde aanvraag gevonden',{exact:false}).waitFor();
    // De tweede bron kan voorbereiden, maar intrekken verhindert elk effect.
    await tab2.locator('[data-reis-aanvraag] a').click();
    await tab2.locator('#lijst [data-id="'+aanbod[1].id+'"]').click();
    const prepared=tab2.waitForResponse(r=>r.url().endsWith('/api/member/doe/eap/prepare'));
    await tab2.locator('#rReview').click();const voorstel=(await (await prepared).json()).operation;
    assert.equal(voorstel.input.reisboekId,tweede.body.reis.id);
    assert.equal((await api('/api/member/doe/eap/revoke',{protocol:1,id:voorstel.id},token)).status,200);
    await tab2.locator('#rBoek').click();
    await tab2.waitForFunction(()=>/ingetrokken/.test(document.querySelector('#rStatus').textContent));
    assert.equal((await api('/api/reisbureau/mijn',{},token)).body.aanvragen.length,1);
    // Een andere actor mag dezelfde bronverwijzing niet hervatten.
    await page.evaluate(t => localStorage.setItem('rtg_member_token', t), ander);
    await page.reload();
    await page.waitForFunction(() => document.getElementById('melding').textContent.includes('niet beschikbaar'));
    assert.equal(await page.locator('#rbBeheer[open]').count(), 0);
    assert.deepEqual(fouten, []);
    await ctx.close();
  } finally { if (browser) await browser.close(); if (srv) await h.stop(srv.child); if (motor) motor.stop(); fs.rmSync(map, { recursive: true, force: true }); }
});
