/* Op een telefoon van 390 breed: de melding "er is geantwoord" opent het gesprek, het
   lid schrijft terug, en ook na "opgelost" kan dat nog. Daarna een tabblad vanuit een
   melding, en hetzelfde op de werkplek van een zaak. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const h = require('./helper'), pw = h.laadPlaywright();

test('een tik op de melding opent het gesprek, en het lid antwoordt', { skip: h.geenBrowser(pw) }, async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-lushulp-e2e-'));
  let srv, browser;
  try {
    srv = await h.startServer({ env: { RTG_DATA_DIR: tmp, SMTP_URL: '', RTG_AI_UIT: '1', RTG_EXTERNE_AI_UIT: '1' } });
    const api = async (pad, body, token) => {
      const r = await fetch(srv.base + '/api/' + pad, { method: 'POST', headers: { 'Content-Type': 'application/json',
        Authorization: 'Bearer ' + (token || '') }, body: JSON.stringify(body || {}) });
      const d = await r.json(); assert.equal(r.status, 200, pad + ' ' + JSON.stringify(d).slice(0, 200)); return d;
    };
    const token = (await api('auth/register', { name: 'Lus Scherm', email: 'lusscherm@x.nl', phone: '0612345678',
      password: 'geheim123', geboortedatum: '1980-01-01', pasApp: 'rtg' })).token;
    const st = await api('onboarding/status', {}, token);
    await api('onboarding/teken', { naam: 'Lus Scherm', akkoord: true, contractVersion: st.contract.versie }, token);
    const balie = await h.kantoorAlsPersoon(srv.base);
    const zaak = (await api('service/open', { onderwerp: 'reis', titel: 'Transfer volgen' }, token)).zaak;
    await api('office/service/bericht', { id: zaak.id, tekst: 'De chauffeur komt om acht uur.' }, balie);

    browser = await h.startBrowser(pw);
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    await ctx.addInitScript(t => { localStorage.setItem('rtg_member_token', t); localStorage.setItem('rtg_lang', 'nl');
      localStorage.setItem('rtg_cookieinfo_v1', '1'); }, token);
    const page = await ctx.newPage(), fouten = h.letOpFouten(page, []);
    await page.goto(srv.base + '/apps/app.html?pas=rtg', { waitUntil: 'domcontentloaded' });
    const melding = page.locator('a.notif-item[href="/apps/app.html#hulp=' + zaak.id + '"]').first();
    const openMelding = async () => { await melding.waitFor({ state: 'attached' }); await page.evaluate(() => document.getElementById('bell').click()); await melding.click(); };
    await openMelding();
    const chat = page.locator('[data-service-gesprek]');
    await chat.getByText('De chauffeur komt om acht uur.', { exact: true }).waitFor();
    await chat.getByRole('textbox').fill('Dank, dan sta ik klaar.');
    await chat.getByRole('button', { name: 'Reactie versturen', exact: true }).click();
    await chat.getByText('Dank, dan sta ik klaar.', { exact: true }).waitFor();

    await api('office/service/stand', { id: zaak.id, naar: 'opgelost' }, balie);
    await page.goto(srv.base + '/apps/app.html?pas=rtg&v=2#hulp=' + zaak.id, { waitUntil: 'domcontentloaded' });
    await chat.getByText(/Deze zaak is afgerond\. Klopt dat niet/).waitFor();
    await chat.getByRole('textbox').fill('Hij kwam niet.');
    await chat.getByRole('button', { name: 'Reactie versturen', exact: true }).click();
    await chat.getByText('Hij kwam niet.', { exact: true }).waitFor();
    assert.ok((await api('office/service/wachtrij', {}, balie)).zaken.some(z => z.id === zaak.id && z.openReactie));

    // binnen de open app: een ander anker is een ander tabblad
    await page.evaluate(() => RTGRealtime.open('/apps/app.html#tab=betalen'));
    await page.locator('.view[data-view="betalen"].active').waitFor();
    assert.equal(await page.evaluate(() => RTGRealtime.open('https://kwaad.example/apps/app.html')), false);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= 391), true, 'niets steekt buiten beeld');
    assert.deepEqual(fouten, []);
  } finally {
    if (browser) await browser.close(); if (srv) await h.stop(srv.child);
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
