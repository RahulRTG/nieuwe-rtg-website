/* EEN VINGER, VIER DEUREN. De vertaling tussen browser en server staat op een plek
   (shared/passkey.js). Deze toets maakt een passkey aan op Passkeys en gebruikt hem daarna
   bij elke deur die vroeger zijn eigen kopie had: Passkeys zelf, de app, de accountdeur van
   de Foundation en een gevoelige wijziging van de RTG PIN.
   Draai los: node --test test/passkeydeuren.e2e.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { startServer, stop, letOpFouten, laadPlaywright, browserOpties, geenBrowser } = require('./helper');
const pw = laadPlaywright();

test('dezelfde passkey opent Passkeys, de app, de accountdeur en de PIN-wijziging', { skip: geenBrowser(pw), timeout: 180000 }, async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-passkeydeuren-'));
  const srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: dataDir } });
  const base = srv.base.replace('127.0.0.1', 'localhost');
  const browser = await pw.chromium.launch(browserOpties(pw));
  const fouten = [];
  try {
    const r = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ login: 'roellie.i@gmail.com', password: 'Imran', pasApp: 'business' }) });
    const token = (await r.json()).token;
    const c = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });
    await c.addInitScript(() => { localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); });
    const p = await c.newPage();
    p.setDefaultTimeout(30000);
    p.on('dialog', d => d.accept());
    const cdp = await c.newCDPSession(p);
    await cdp.send('WebAuthn.enable');
    await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal',
      hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
    letOpFouten(p, fouten);
    const naar = pad => p.goto(base + pad, { waitUntil: 'domcontentloaded' });
    const antwoord = pad => p.waitForResponse(x => new URL(x.url()).pathname === pad);
    const uitgelogd = () => p.evaluate(() => { localStorage.removeItem('rtg_member_token'); });

    await naar('/apps/passkeys.html');
    await p.evaluate(t => localStorage.setItem('rtg_member_token', t), token);
    await p.reload({ waitUntil: 'domcontentloaded' });
    await p.locator('#bNaam').fill('Deursleutel');
    await p.locator('#bMaak').click();
    await p.locator('#rtgHbWw').fill('Imran');
    await p.getByRole('button', { name: 'Bevestig', exact: true }).click();
    await p.locator('#sleutels', { hasText: 'Deursleutel' }).waitFor();

    await uitgelogd();
    await naar('/apps/passkeys.html');
    let klaar = antwoord('/api/webauthn/login');
    await p.locator('#lKnop').click();
    assert.equal((await klaar).status(), 200, 'inloggen op Passkeys');

    await uitgelogd();
    await naar('/apps/foundation/partner.html');
    await p.fill('#code', 'RAAD-ABCDEF');
    await p.click('#open');
    await p.locator('.rtg-ad [data-ad=wissel]').click();
    klaar = antwoord('/api/webauthn/login');
    await p.locator('.rtg-ad [data-ad=passkey]').click();
    assert.equal((await klaar).status(), 200, 'inloggen via de accountdeur');
    await p.locator('.rtg-ad').waitFor({ state: 'detached' });

    await uitgelogd();
    await naar('/apps/app.html?pas=rtg');
    klaar = p.waitForRequest(x => /\/api\//.test(x.url()) && /"ceremonie"/.test(x.postData() || ''));
    const onboarding = antwoord('/api/onboarding/status');
    await p.locator('#agPasskey').click();
    assert.equal((await (await klaar).response()).status(), 200, 'inloggen in de app');
    await p.waitForFunction(() => !!localStorage.getItem('rtg_member_token'));
    await p.waitForSelector('#app.active', { state: 'attached' });
    // De echte onboarding eerst afronden; een verborgen laag wegklikken bewijst geen gebruikerspad.
    const status = await (await onboarding).json();
    const invoer = { geboortedatum: '1990-01-01', naam: 'Passkey Deurproef', email: 'deurproef@example.test' };
    for (const veld of status.velden.filter(v => !v.ingevuld)) {
      assert.ok(invoer[veld.id], 'Expliciete fixture vereist voor onboardingveld ' + veld.id);
      await p.getByRole('textbox', { name: veld.label, exact: true }).or(p.locator('#onbIn[type=date]')).fill(invoer[veld.id]);
      const opgeslagen = antwoord('/api/onboarding/opslaan');
      await p.locator('#onbGo').click();
      assert.equal((await opgeslagen).status(), 200);
    }
    await p.waitForSelector('#onbConsentLabel:not([hidden])');
    await p.locator('#onbActies button').click();
    await p.locator('#onbConsent').check();
    await p.locator('#onbGo').click();
    await p.waitForSelector('#onbGate', { state: 'hidden' });
    // De herkomstvraag is alleen aanwezig als de aanmeldbron kanalen aanbiedt.
    if (await p.locator('#kanaalVraag').count()) {
      await p.locator('#kanaalVraag [data-kanaal=""]').click();
      await p.waitForSelector('#kanaalVraag', { state: 'detached' });
    }


    await p.waitForSelector('.tabbar button[data-tab="salon"]', { state: 'attached' });
    await p.evaluate(() => document.querySelector('.tabbar button[data-tab="salon"]').click());
    await p.waitForSelector('#scAddBtn');
    await p.click('#scAddBtn');
    await p.waitForSelector('#scPin.open #scPinCode');
    const opties = antwoord('/api/member/pin/actie/opties');
    klaar = antwoord('/api/member/pin/nieuw');
    await p.evaluate(() => document.getElementById('scPinNieuw').click());
    assert.equal((await (await opties).json()).nodig, true, 'de server vraagt de passkey voor deze wijziging');
    assert.equal((await klaar).status(), 200, 'en neemt het getekende antwoord aan');
    assert.deepEqual(fouten, [], 'geen fouten in de console');
  } finally {
    await browser.close(); stop(srv.child);
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
