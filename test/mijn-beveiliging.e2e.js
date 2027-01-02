/* DE TWEEDE FACTOR EN DE HERSTELKANALEN IN EEN ECHTE BROWSER
   (/apps/mijn-sessies.html met /apps/mijn-beveiliging.js).

   De routes waren af en getoetst (test/tweefactor.test.js,
   test/mijnrtg-routes.test.js), en toch kon geen lid ze bereiken. Deze toets
   klikt daarom op het scherm en vraagt daarna de SERVER of het echt gebeurd is:
     1. aanzetten met een code die uit het geheim op het scherm is gerekend;
     2. inloggen vraagt daarna die tweede stap;
     3. een foute code laat hem aan staan, een herstelcode zet hem uit;
     4. de maillink bevestigt een nieuw adres ZONDER sessie, en pas na een klik.

   Draai los: node --test test/mijn-beveiliging.e2e.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer, stop, letOpFouten, laadPlaywright, browserOpties, geenBrowser } = require('./helper');

const pw = laadPlaywright();
const WW = 'geheim12345';

function totp(geheim) {
  const abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = '';
  for (const c of geheim) bits += abc.indexOf(c).toString(2).padStart(5, '0');
  const sleutel = Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2)));
  const teller = Buffer.alloc(8);
  teller.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const h = crypto.createHmac('sha1', sleutel).update(teller).digest();
  const o = h[h.length - 1] & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, '0');
}

test('tweede factor aan en uit, en een nieuw e-mailadres, helemaal via het scherm', { skip: geenBrowser(pw) }, async () => {
  const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-beveiliging-'));
  const { child, base } = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP, RTG_DEV_LINKS: '1' } });
  const post = async (pad, body, token) => {
    const r = await fetch(base + pad, { method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
      body: JSON.stringify(body || {}) });
    return { status: r.status, body: await r.json().catch(() => ({})) };
  };
  let browser;
  try {
    const reg = await post('/api/auth/register', { name: 'Grendel', email: 'grendel@voorbeeld.nl', phone: '0612345678',
      password: WW, geboortedatum: '1990-03-03', tier: 'rtg', pasApp: 'rtg' });
    assert.ok(reg.body.token, JSON.stringify(reg.body).slice(0, 160));
    browser = await pw.chromium.launch(browserOpties(pw));
    const ctx = await browser.newContext({ viewport: { width: 420, height: 900 } });
    await ctx.addInitScript((t) => {
      localStorage.setItem('rtg_member_token', t); localStorage.setItem('rtg_cookieinfo_v1', '1');
    }, reg.body.token);
    const page = await ctx.newPage();
    const fouten = [], buiten = [];
    letOpFouten(page, fouten);
    page.on('request', (r) => { if (!r.url().startsWith(base) && /^http/.test(r.url())) buiten.push(r.url()); });
    await page.goto(base + '/apps/mijn-sessies.html', { waitUntil: 'domcontentloaded' });

    /* ---- 1. aanzetten ---- */
    await page.click('#bvTweede button:has-text("Zet aan")');
    await page.fill('#bvTweede input[name=huidig]', 'verkeerd');
    await page.click('#bvTweede button[type=submit]');
    await page.waitForFunction(() => /wachtwoord klopt niet/i.test((document.querySelector('#bvTweede [role=alert]:not(.weg)') || {}).textContent || ''));
    await page.fill('#bvTweede input[name=huidig]', WW);
    await page.click('#bvTweede button[type=submit]');
    await page.waitForSelector('#bvGeheim');
    assert.equal(await page.locator('#bvTweede canvas[role=img]').count(), 1, 'de QR staat er, als beeld uit onze eigen codec');
    const geheim = (await page.textContent('#bvGeheim')).replace(/\s/g, '');
    assert.equal((await post('/api/mijn/tweefactor', {}, reg.body.token)).body.aan, false, 'nog niet aan zonder code');
    await page.fill('#bvTweede input[name=code]', totp(geheim));
    await page.click('#bvTweede button[type=submit]');
    await page.waitForSelector('#bvCodes li');
    const codes = await page.locator('#bvCodes li').allTextContents();
    assert.ok(codes.length >= 8, 'de herstelcodes staan er een keer');
    assert.equal((await post('/api/mijn/tweefactor', {}, reg.body.token)).body.aan, true);
    assert.deepEqual(buiten, [], 'het geheim ging nergens anders heen');

    /* ---- 2. inloggen vraagt de tweede stap ---- */
    const stap = await post('/api/auth/login', { email: 'grendel@voorbeeld.nl', password: WW, pasApp: 'rtg' });
    assert.equal(stap.body.tweedeFactorNodig, true);
    assert.equal(stap.body.token, undefined);

    /* ---- 3. uitzetten ---- */
    await page.click('#bvTweede button:has-text("Ik heb ze bewaard")');
    await page.waitForSelector('#bvTweede button:has-text("Zet uit")');
    assert.equal((await page.textContent('body')).includes(codes[0]), false, 'daarna staan de codes nergens meer');
    await page.click('#bvTweede button:has-text("Zet uit")');
    await page.fill('#bvTweede input[name=huidig]', WW);
    await page.fill('#bvTweede input[name=code]', 'AAAA-BBBB');
    await page.click('#bvTweede button[type=submit]');
    await page.waitForSelector('#bvTweede [role=alert]:not(.weg)');
    assert.equal((await post('/api/mijn/tweefactor', {}, reg.body.token)).body.aan, true, 'een foute code laat hem staan');
    await page.fill('#bvTweede input[name=code]', codes[0]);
    await page.click('#bvTweede button[type=submit]');
    await page.waitForSelector('#bvTweede button:has-text("Zet aan")');
    assert.equal((await post('/api/mijn/tweefactor', {}, reg.body.token)).body.aan, false);

    /* ---- 4. een nieuw e-mailadres ---- */
    await page.click('summary:has-text("E-mailadres wijzigen")');
    await page.fill('input[name=email]', 'nieuw@voorbeeld.nl');
    await page.fill('details[open] input[name=huidig]', WW);
    const antwoord = page.waitForResponse((r) => r.url().endsWith('/api/mijn/herstelkanaal/email'));
    await page.click('details[open] button[type=submit]');
    const link = (await (await antwoord).json()).devWisselUrl;
    assert.ok(link, 'de link komt in de toetsstand mee in het antwoord');
    const vreemd = await (await browser.newContext()).newPage();
    letOpFouten(vreemd, fouten);
    await vreemd.goto(base + new URL(link).pathname + new URL(link).search, { waitUntil: 'domcontentloaded' });
    await vreemd.waitForSelector('#bvMail button');
    assert.equal(vreemd.url().includes('mailwissel'), false, 'het bewijs staat niet meer in de adresbalk');
    const inlog = (email) => post('/api/auth/login', { email, password: WW, pasApp: 'rtg' });
    assert.equal((await inlog('nieuw@voorbeeld.nl')).status, 401, 'openen alleen verandert niets');
    const bevestiging = vreemd.waitForRequest(r => r.url().endsWith('/api/mijn/herstelkanaal/email/bevestig'));
    await vreemd.click('#bvMail button');
    const verzoek = await bevestiging;
    assert.equal(verzoek.headers().authorization, undefined, 'de mailtoken werkt zonder sessie');
    assert.deepEqual(Object.keys(verzoek.postDataJSON()), ['token']);
    assert.equal((await verzoek.response()).status(), 200);
    await vreemd.waitForFunction(() => /nu dit adres/.test(document.querySelector('#bvMail').textContent));
    assert.equal((await inlog('nieuw@voorbeeld.nl')).status, 200);
    assert.equal((await post('/api/mijn/herstelkanaal/email/bevestig', verzoek.postDataJSON())).status, 400,
      'dezelfde bevestigingslink werkt niet opnieuw');

    assert.deepEqual(fouten.filter((f) => !/40[13]/.test(f)), [], fouten.join(' | '));
  } finally {
    if (browser) await browser.close();
    await stop(child);
    fs.rmSync(TMP, { recursive: true, force: true });
  }
});
