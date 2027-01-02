/* De geldcode op het scherm: het lid leest hem voor het wissen, "nee" laat alles staan, en met een
   nieuw account zet hij het geld op zijn saldo in RTG Pay (public/apps/pay.html). */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const h = require('./helper'), pw = h.laadPlaywright(), lusFixture = require('./lib/lus-fixture');
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

test('code lezen, wissen, en ophalen op een nieuw account', { skip: h.geenBrowser(pw) }, async () => {
  const f = await lusFixture('geldcode-e2e');
  let browser;
  try {
    const oud = await f.lid('Oud Account'), nieuw = await f.lid('Nieuw Account');
    for (const l of [oud, nieuw]) { h.maakBetaaldRtgTestaccount(f.map, l.email); await f.ok('/api/verify/upload', { image: PNG }, l.token); }
    await f.ok('/api/pay/oplaad', { centen: 2350, idem: 'op' }, oud.token);
    browser = await h.startBrowser(pw);
    const scherm = async (pad, token) => {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', reducedMotion: 'reduce' });
      await ctx.addInitScript(t => { localStorage.setItem('rtg_member_token', t); localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, token);
      const page = await ctx.newPage(), fouten = h.letOpFouten(page, []);
      await page.goto(f.base + pad, { waitUntil: 'domcontentloaded' });
      return { page, ctx, fouten };
    };
    const a = await scherm('/apps/app.html', oud.token), codes = []; let ja = false;
    a.page.on('dialog', d => {
      if (d.type() !== 'prompt') return d.accept();
      codes.push({ tekst: d.message(), code: d.defaultValue() });
      return ja ? d.accept(d.defaultValue()) : d.dismiss();
    });
    await h.wachtOpNetstilte(a.page); await a.page.waitForSelector('#privDelete', { state: 'attached' });
    const klik = () => a.page.evaluate(() => document.getElementById('privDelete').click());
    await klik(); await h.wachtOpWaarde(async () => codes.length === 1, { wat: 'de geldcode' });
    assert.match(codes[0].tekst, /23,50 op uw RTG-saldo/); assert.match(codes[0].code, /^RG-/); assert.match(codes[0].tekst, /geldig tot \d+-\d+-20\d\d\./);
    await f.ok('/api/state', {}, oud.token);
    ja = true; await klik();
    await h.wachtOpWaarde(async () => (await f.post('/api/state', {}, oud.token)).status === 401, { wat: 'het account is weg' });
    await a.ctx.close();

    const b = await scherm('/apps/pay.html', nieuw.token);
    await h.wachtOpNetstilte(b.page);
    await b.page.evaluate(c => { document.getElementById('gIn').value = c; }, codes[1].code);
    await b.page.evaluate(() => document.getElementById('gVerzilver').click());
    await b.page.getByText('23,50 eur staat op je saldo.').waitFor();
    assert.equal((await f.ok('/api/pay/overzicht', {}, nieuw.token)).saldo, 2350);
    assert.deepEqual(b.fouten, []);
  } finally { if (browser) await browser.close(); await f.klaar(); }
});
