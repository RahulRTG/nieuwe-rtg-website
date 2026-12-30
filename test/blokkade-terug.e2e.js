/* BLOKKEREN IS TERUG TE DRAAIEN, in de ledenapp en bij RTG Vrienden.

   De routes (/api/member/unblock, /api/rtf/social/unblock) bestonden, maar geen
   scherm noemde ze: wie zich vergiste, was iemand kwijt. En een blokkade hoort
   stil te zijn, dus de ander ziet haar nergens.

   Draai los: node --test test/blokkade-terug.e2e.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer, stop, letOpFouten, laadPlaywright, browserOpties, geenBrowser } = require('./helper');

const pw = laadPlaywright();

test('wie je blokkeerde staat in beeld en gaat er met een klik af; de ander merkt er niets van',
  { skip: geenBrowser(pw) }, async () => {
  const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-blokkade-'));
  const { child, base } = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP } });
  const post = async (pad, body, token) => {
    const r = await fetch(base + pad, { method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
      body: JSON.stringify(body || {}) });
    return r.json().catch(() => ({}));
  };
  const lid = async (n) => {
    const r = await post('/api/auth/register', { name: 'Lid ' + n, email: 'blok' + n + '@voorbeeld.nl', phone: '061234560' + n,
      password: 'geheim12345', geboortedatum: '1990-03-03', tier: 'rtg', pasApp: 'rtg' });
    assert.ok(r.token, JSON.stringify(r).slice(0, 160));
    return { token: r.token, ...(await post('/api/member/connections', {}, r.token)) };
  };
  const gezin = async (naam) => {
    const g = await post('/api/foundation/gezin/maak', { gezinsnaam: naam, naam: 'Ouder', pin: '1234', bevoegdGezin: true, privacyAkkoord: true });
    return { ...g, ...(await post('/api/rtf/social/connections', { code: g.code, token: g.token })) };
  };
  let browser;
  try {
    browser = await pw.chromium.launch(browserOpties(pw));
    const fouten = [];
    const open = async (pad, opslag) => {
      const ctx = await browser.newContext({ viewport: { width: 420, height: 900 } });
      await ctx.addInitScript((o) => { for (const [k, v] of Object.entries(o)) localStorage.setItem(k, v); },
        { rtg_cookieinfo_v1: '1', rtg_lang: 'nl', ...opslag });
      const page = await ctx.newPage();
      letOpFouten(page, fouten);
      await page.goto(base + pad, { waitUntil: 'domcontentloaded' });
      return page;
    };

    const a = await lid(1), b = await lid(2), c = await lid(3);
    /* een geraden handle blokkeren geeft de naam niet prijs; ook niet door hem
       eerst een verzoek te sturen, want kennen vraagt twee kanten */
    await post('/api/member/block', { key: c.me }, a.token);
    const vreemd = await post('/api/member/connections', {}, a.token);
    assert.equal(vreemd.blokkades[0].codename, null);
    assert.ok(!JSON.stringify(vreemd).includes(c.codename), 'de codenaam van een vreemde lekt nergens');
    await post('/api/member/unblock', { key: c.me }, a.token);
    await post('/api/member/connect', { key: c.me }, a.token);
    await post('/api/member/block', { key: c.me }, a.token);
    assert.equal((await post('/api/member/connections', {}, a.token)).blokkades[0].codename, null);
    await post('/api/member/unblock', { key: c.me }, a.token);

    await post('/api/member/connect', { key: b.me }, a.token);
    await post('/api/member/connect/respond', { key: a.me, action: 'accept' }, b.token);
    await post('/api/member/block', { key: b.me }, a.token);
    const voor = await post('/api/member/connections', {}, a.token);
    assert.deepEqual(voor.blokkades.map((x) => [x.key, x.codename]), [[b.me, b.codename]]);
    assert.deepEqual((await post('/api/member/connections', {}, b.token)).blokkades, [], 'de geblokkeerde ziet het niet');
    const app = await open('/apps/app.html', { rtg_member_token: a.token });
    await app.waitForSelector('#homeContacts [data-deblok]', { state: 'attached', timeout: 20000 });
    /* via de knop zelf, met het uitklapblok open; de Home-indeling is niet wat
       deze toets meet */
    await app.evaluate(() => { const k = document.querySelector('[data-deblok]'); k.closest('details').open = true; k.click(); });
    await app.waitForFunction(() => !document.querySelector('[data-deblok]'), null, { timeout: 15000 });
    assert.deepEqual((await post('/api/member/connections', {}, a.token)).blokkades, []);

    const g = await gezin('Fam Een'), h = await gezin('Fam Twee');
    await post('/api/rtf/social/block', { code: g.code, token: g.token, key: h.me });
    const vr = await open('/apps/foundation/vrienden.html',
      { rtf_sessie: JSON.stringify({ code: g.code, token: g.token, profiel: { naam: 'Ouder', beheerder: true } }) });
    /* op de telefoon verhuist de tabbalk na het laden naar Acties in de onderbalk;
       wie op de tab zelf klikt, wint of verliest het van die verhuizing */
    await require('./helper').edgeActies(vr);
    await vr.locator('.rtg-adaptive-controls [data-rtg-adaptive-source="deel-mijn-vrienden"]').click({ timeout: 20000 });
    await vr.waitForSelector('#blokkades button', { timeout: 20000 });
    assert.match(await vr.textContent('#blokkades'), /Onbekend contact/, 'deze gezinnen waren niet verbonden');
    assert.ok(!(await vr.textContent('body')).includes(h.codename));
    await vr.click('#blokkades button');
    await vr.waitForFunction(() => document.querySelector('#blokkadeBlok').hidden, null, { timeout: 15000 });
    assert.deepEqual((await post('/api/rtf/social/connections', { code: g.code, token: g.token })).blokkades, []);
    assert.deepEqual(fouten, [], fouten.join(' | '));
  } finally {
    if (browser) await browser.close();
    await stop(child);
    fs.rmSync(TMP, { recursive: true, force: true });
  }
});
