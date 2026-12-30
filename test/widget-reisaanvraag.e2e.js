'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), crypto = require('node:crypto');
const h = require('./helper'), pw = h.laadPlaywright();
test('voorbereiding vergelijken, expliciet aanvragen, verloren antwoord herstellen en bronstatus hervatten',
  { skip: h.geenBrowser(pw), timeout: 180000 }, async () => {
    const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-widget-aanvraag-http-'));
    let srv, browser, motor;
    try {
      motor = await require('./lib/echte-motor').startEchteMotor();
    srv = await h.startServer({ env: { RTG_DATA_DIR: map, RTG_STORE: 'sqlite', RTG_MOTOR_REKEN_URL: motor.url, RTG_EDGE_RUST: 'motor', SMTP_URL: '', RTG_EXTERNE_AI_UIT: '1', OFFICE_CODE: 'REISPROEF' } });
      async function api(route, body, token) {
        const r = await fetch(srv.base + route, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body || {}) });
        return { status: r.status, body: await r.json() };
      }
      async function lid() {
        const r = await api('/api/auth/register', { name: 'Voorbereiding', email: 'aanvraag-' + crypto.randomUUID() + '@voorbeeld.test',
          phone: '0612345678', password: 'Reisproef123!', geboortedatum: '1980-01-01', pasApp: 'rtg' });
        assert.equal(r.status, 200); return r.body.token;
      }
      const token = await lid(), ander = await lid();
      const office = (await api('/api/office/login', { code: 'REISPROEF' })).body.token;
      await h.elevateTier(srv.base, token, 'lifestyle', office);
      await h.elevateTier(srv.base, ander, 'lifestyle', office);
      const c = (await api('/api/fluister', { q: 'Ik wil met drie personen vier dagen naar Rome, maximaal €100 per persoon.', plafond: 'tonen' }, token)).body.taak.concept;
      const r = await api('/api/member/rechterhand/reis/zet', { concept: { id: c.id, versie: c.versie } }, token);
      assert.equal(r.status, 200); const reis = r.body.reis;
      const catalogus = (await api('/api/reisbureau', {}, token)).body.reizen;
      const aanbod = catalogus.find(r => r.bestemming !== 'Rome' && r.prijs > 100); assert.ok(aanbod);
      const tweede = (await api('/api/member/rechterhand/reis/zet', { naam: 'Andere voorbereiding', bestemming: 'Milaan' }, token)).body.reis;
      const body = { tripId: aanbod.id, reisboekId: reis.id, personen: 3 };
      assert.equal((await api('/api/reisbureau/boek', body, ander)).status, 404);
      browser = await pw.chromium.launch(h.browserOpties(pw));
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
      await ctx.addInitScript(t => { if (!localStorage.getItem('rtg_member_token')) localStorage.setItem('rtg_member_token', t); localStorage.setItem('rtg_cookieinfo_v1', '1'); localStorage.setItem('rtg_lang', 'nl'); }, token);
      const page = await ctx.newPage(), fouten = h.letOpFouten(page, []);
      let sends = 0;
      await page.route('**/api/member/doe/eap/confirm', async route => {
        sends++; const response = await route.fetch(); assert.equal(response.status(), 200);
        // De bron heeft ontvangen; alleen het antwoord aan dit scherm gaat verloren.
        await route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'Antwoord verloren in de proef' }) });
      });
      await page.goto(srv.base + '/apps/reisboek.html?reis=' + reis.id);
      await page.locator('#rbBeheer[open] [data-reis-aanvraag] a').click();
      await page.locator('#reisVoorbereiding h2').waitFor();
      assert.match(await page.locator('#reisVoorbereiding').innerText(), /3 reizigers/);
      await page.locator('#lijst [data-id="' + aanbod.id + '"]').click();
      assert.equal(await page.locator('#rAantal').textContent(), '3');
      assert.match(await page.locator('#rVoorbereiding').innerText(), /bestemming wijkt af/);
      assert.match(await page.locator('#rVoorbereiding').innerText(), /boven uw budget/);
      assert.equal((await api('/api/reisbureau/mijn', {}, token)).body.aanvragen.length, 0);
      await page.locator('#rPlus').click();
      const datumA = new Date(Date.now() + 40 * 86400000).toISOString().slice(0, 10);
      await page.locator('#rDatum').fill(datumA);
      await page.locator('#rNotitie').fill('Deze privénote mag niet worden bewaard');
      await page.locator('#travelRemember').check();
      assert.equal(new URL(page.url()).searchParams.get('reis'), aanbod.id);
      await page.reload(); await page.locator('#blad[open]').waitFor();
      assert.equal(await page.locator('#rAantal').textContent(), '4');
      const url = id => srv.base + '/apps/reisbureau.html?voorbereiding=' + id + '&reis=' + aanbod.id;
      await page.goto(url(tweede.id));
      await page.locator('#blad[open]').waitFor();
      assert.equal(await page.locator('#rAantal').textContent(), '2');
      await page.locator('#rPlus').click(); await page.locator('#travelRemember').check();
      await page.goto(url(reis.id));
      await page.locator('#blad[open]').waitFor();
      assert.equal(await page.title(), reis.naam + ' · Reisbureau');
      assert.equal(await page.locator('#rAantal').textContent(), '4');
      assert.equal(await page.locator('#rDatum').inputValue(), datumA);
      assert.equal(await page.locator('#rNotitie').inputValue(), '');
      assert.equal(await page.locator('#travelRemember').isChecked(), true);
      assert.doesNotMatch(await page.evaluate(() => sessionStorage.getItem('rtg.intent.v1')), /privénote/);
      await page.goto(url(tweede.id)); await page.locator('#blad[open]').waitFor();
      assert.equal(await page.locator('#rAantal').textContent(), '3');
      await page.locator('#travelForget').click();
      await page.goto(url(reis.id)); await page.locator('#blad[open]').waitFor();
      assert.equal(await page.locator('#rAantal').textContent(), '4');
      await page.locator('#rReview').click(); assert.equal(sends, 0);
      await page.locator('#rBoek').click();
      await page.waitForFunction(() => /uitkomst is onbekend/.test(document.querySelector('#rStatus').textContent));
      await page.locator('#bladTerug').click();
      await page.locator('#lijst [data-id="' + aanbod.id + '"]').click();
      assert.equal(await page.locator('#rAantal').textContent(), '4', 'onzekere ontvangst verandert de ingediende gegevens niet');
      await page.locator('#rCheck').click();
      await page.waitForFunction(() => /teruggevonden/.test(document.querySelector('#rStatus').textContent));
      assert.equal(sends, 1);
      const mijn = (await api('/api/reisbureau/mijn', {}, token)).body.aanvragen;
      assert.equal(mijn.length, 1); assert.equal(mijn[0].status, 'aangevraagd');
      assert.deepEqual(mijn[0].voorbereiding, { soort: 'reisboek', id: reis.id });
      assert.equal(mijn[0].personen, 4);
      assert.equal(await page.evaluate(() => RTGAdaptief.context().object.id), mijn[0].ref);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      if (process.env.RTG_DS_BEELDEN) { fs.mkdirSync(process.env.RTG_DS_BEELDEN, { recursive: true }); await page.screenshot({ path: path.join(process.env.RTG_DS_BEELDEN, 'reisaanvraag-herstel-mobiel.png') }); }
      await page.goto(srv.base + '/apps/reisboek.html?reis=' + reis.id);
      await page.waitForFunction(ref => document.querySelector('[data-reis-aanvraag]')?.textContent.includes(ref), mijn[0].ref);
      await page.reload();
      await page.waitForFunction(ref => document.querySelector('[data-reis-aanvraag]')?.textContent.includes(ref), mijn[0].ref);
      assert.match(await page.locator('[data-reis-aanvraag]').innerText(), /nog niet bevestigd/);
      assert.equal((await api('/api/reisbureau/boek', { ...body, reisboekId: tweede.id }, token)).status, 409);
      await page.goto(srv.base + '/apps/reisboek.html?reis=' + tweede.id);
      await page.getByText('Geen gekoppelde aanvraag gevonden', { exact: false }).waitFor();
      assert.doesNotMatch(await page.locator('[data-reis-aanvraag]').innerText(), new RegExp(mijn[0].ref));
      // Een lege catalogus behoudt de bron en biedt geen fictieve reis aan.
      await page.route('**/api/reisbureau', route => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ reizen: [] }) }));
      await page.goto(url(tweede.id));
      await page.locator('#reisVoorbereiding h2').waitFor();
      await page.getByText('De eerder gekozen reis staat niet meer', { exact: false }).waitFor();
      assert.equal(await page.locator('#lijst [data-id]').count(), 0);
      assert.equal(sends, 1);
      await page.unroute('**/api/reisbureau');
      // Verwijdering trekt de aanvraag niet in; de omgekeerde verwijzing blijft controleerbaar.
      assert.equal((await api('/api/member/rechterhand/reis/weg', { id: reis.id }, token)).status, 200);
      await page.goto(srv.base + '/apps/reisbureau.html?voorbereiding=' + reis.id);
      await page.getByText('Deze voorbereiding staat niet meer', { exact: false }).waitFor();
      assert.equal(await page.locator('#lijst [data-id]').count(), 0);
      assert.equal((await api('/api/reisbureau/mijn', {}, token)).body.aanvragen[0].ref, mijn[0].ref);
      assert.equal(sends, 1);
      assert.deepEqual(fouten, []);
      await ctx.close();
    } finally { if (browser) await browser.close(); if (srv) await h.stop(srv.child); if (motor) motor.stop(); fs.rmSync(map, { recursive: true, force: true }); }
  });
