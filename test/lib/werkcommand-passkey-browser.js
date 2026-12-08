'use strict';
const assert = require('node:assert/strict');

// Alleen de eerste registratie gebruikt het accounttoken uit de API-intake.
// Daarna opent de normale app-ingang een nieuwe sessie via echte WebAuthn-
// registratie en authenticatie in Chromium, met een virtueel toestel.
module.exports = async function werkcommandPasskey({ context, page, origin, token }) {
  const cdp = await context.newCDPSession(page);
  await cdp.send('WebAuthn.enable');
  const { authenticatorId } = await cdp.send('WebAuthn.addVirtualAuthenticator', { options: {
    protocol: 'ctap2', transport: 'internal', hasResidentKey: true,
    hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true
  } });
  await page.goto(origin + '/apps/passkeys.html', { waitUntil: 'domcontentloaded' });
  await page.evaluate(t => localStorage.setItem('rtg_member_token', t), token);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('#bNaam').fill('WorkOS proefapparaat');
  const registratie = page.waitForResponse(r => new URL(r.url()).pathname === '/api/webauthn/registreer');
  await page.locator('#bMaak').click();
  await page.locator('#rtgHbWw').fill('Geheim123!');
  await page.locator('dialog[open] button[type=submit]').click();
  const geregistreerd = await registratie;
  assert.equal(geregistreerd.status(), 200, await geregistreerd.text());
  assert.equal((await cdp.send('WebAuthn.getCredentials', { authenticatorId })).credentials.length, 1);

  await page.evaluate(() => {
    localStorage.removeItem('rtg_member_token');
    localStorage.removeItem('rtg_werk_sessie');
  });
  await page.goto(origin + '/apps/app.html', { waitUntil: 'domcontentloaded' });
  await page.locator('#agPasskey').waitFor({ state: 'visible' });
  assert.equal(await page.evaluate(() => localStorage.getItem('rtg_member_token')), null,
    'geen geïnjecteerd token bij de inlog');
  const login = page.waitForResponse(r => new URL(r.url()).pathname === '/api/webauthn/login');
  await page.locator('#agPasskey').click();
  const ingelogd = await login;
  assert.equal(ingelogd.status(), 200, await ingelogd.text());
  await page.waitForSelector('#gate', { state: 'hidden' });
  const nieuw = await page.evaluate(() => localStorage.getItem('rtg_member_token'));
  assert.ok(nieuw, 'de app bewaart de ondertekend verkregen sessie');
  assert.notEqual(nieuw, token, 'de werkflow gebruikt een nieuwe passkeysessie');
  return nieuw;
};
