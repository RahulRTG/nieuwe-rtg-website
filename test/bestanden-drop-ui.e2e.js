/* Real Chromium DOM with the shipped Drop markup/controllers and real HTTP API.
   Isolated surface fixture; not qualification of the whole installed PWA. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { startServer, stop, browserOpties, letOpFouten, laadPlaywright, geenBrowser } = require('./helper');
const pw = laadPlaywright();
const { FIXTURE } = require('../server/kern/bestanden-drop-contract');
test('sender and recipient operate the actual Drop controls; modal cancellation has no effect; Consent Center revocation clears displayed content', { skip: geenBrowser(pw) }, async t => {
  const srv = await startServer({ env: { RTG_STORE: 'sqlite', RTG_DROP_PILOT: '1', SMTP_URL: '' } });
  t.after(() => stop(srv.child));
  const browser = await pw.chromium.launch(browserOpties(pw)); t.after(() => browser.close());
  async function api(route, body, token) {
    const r = await fetch(srv.base + route, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: JSON.stringify(body || {}) });
    const data = await r.json(); assert.equal(r.status, 200, JSON.stringify(data)); return data;
  }
  const tokens = [];
  for (const n of [1, 2]) tokens.push((await api('/api/auth/register', { name: 'UI Pilot ' + n,
    email: 'dropui' + n + '@example.test', phone: '061246000' + n, password: 'drop-ui-123', geboortedatum: '1990-01-01', tier: 'rtg' })).token);
  const [owner, recipient] = tokens;
  await require('./lib/drop-connected-members')(srv.base, owner, recipient);
  const code = (await api('/api/state', {}, recipient)).state.user.codename;
  const upload = await api('/api/bestanden/upload', { naam: 'synthetic.txt', dataUrl: 'data:text/plain;base64,' + Buffer.from(FIXTURE).toString('base64') }, owner);
  const file = (await api('/api/bestanden/mijn', {}, owner)).items.find(x => x.id === upload.id);
  const html = fs.readFileSync(path.join(__dirname, '../public/apps/bestanden.html'), 'utf8');
  const section = html.match(/<section id="dropPilot"[\s\S]*?<\/section>/)[0];
  const panel = html.match(/<div id="dropPanel"[\s\S]*?(?=<div id="bkDeelWrap">)/)[0];
  async function surface(token) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, locale: 'nl-NL' });
    const errors = letOpFouten(page, []);
    await page.route('**/drop-ui-fixture', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html><html lang="nl"><head><link rel="stylesheet" href="/ds/rtg-ds.css"></head><body><main>' + section + '</main>' + panel + '</body></html>' }));
    await page.goto(srv.base + '/drop-ui-fixture');
    await page.evaluate(({ token, file }) => {
      localStorage.setItem('rtg_member_token', token);
      window.RTGBestandenPaneel = { huidig: () => file, sluit: () => document.querySelector('main').inert = false };
    }, { token, file });
    await page.addScriptTag({ url: srv.base + '/shared/linkkaart.js' });
    await page.addScriptTag({ url: srv.base + '/shared/qr.js' });
    await page.addScriptTag({ url: srv.base + '/shared/qrteken.js' });
    await page.addScriptTag({ url: srv.base + '/shared/rtg-daily-fields.js' });
    await page.addScriptTag({ url: srv.base + '/apps/bestanden/drop-bevestiging.js' });
    await page.addScriptTag({ url: srv.base + '/apps/bestanden/drop-voorbereiding.js' });
    await page.addScriptTag({ url: srv.base + '/apps/bestanden/drop.js' });
    await page.locator('#dropPilot').waitFor({ state: 'visible' });
    return { page, errors };
  }
  const sender = await surface(owner), receiver = await surface(recipient);
  assert.equal(await sender.page.locator('#dropPanelKind').isVisible(), false);
  assert.equal(await sender.page.locator('#dropPanelKind option[value="COPY"]').isDisabled(), true);
  await sender.page.locator('#dropPanelRecipient').fill(code);
  await sender.page.evaluate(() => document.querySelector('main').inert = true);
  await sender.page.locator('#dropPanelPrepare').click();
  await sender.page.getByRole('dialog', { name: 'Bevestigen' }).waitFor();
  assert.ok((await sender.page.getByRole('dialog').innerText()).includes(file.documentVersion));
  await sender.page.getByRole('button', { name: 'Annuleren', exact: true }).click();
  assert.equal((await api('/api/bestanden/drop/list', {}, recipient)).items.length, 0);
  await sender.page.getByRole('button', { name: 'Bekijken en bevestigen' }).click();
  await sender.page.getByRole('button', { name: 'Aanbieden', exact: true }).click();
  await sender.page.locator('#dropRows').getByText(/OFFERED/).waitFor();
  await sender.page.getByRole('button', { name: 'Toon RTG-code', exact: true }).click();
  await sender.page.getByRole('textbox', { name: 'RTG-code', exact: true }).waitFor();
  const linkCode = await sender.page.getByRole('textbox', { name: 'RTG-code', exact: true }).inputValue();
  assert.ok(linkCode.startsWith('RTG1.'));
  assert.equal(await sender.page.getByRole('img', { name: 'RTG Drop-code' }).count(), 1);
  const card = await api('/api/link/los', { tekst: linkCode }, recipient);
  assert.deepEqual(card.intenties.map(x => x.id), ['drop.inspectie']);
  assert.equal((await api('/api/bestanden/drop/inspect', { intentId: card.onderwerp.drop.intentId }, recipient)).intent.status, 'OFFERED');
  await sender.page.getByRole('button', { name: 'Sluit code', exact: true }).click();
  await sender.page.getByRole('textbox', { name: 'RTG-code', exact: true }).waitFor({ state: 'detached' });
  // Execute the shipped scanner handler, then enter the actual Bestanden page.
  await receiver.page.evaluate(token => {
    window.T = (_, fallback) => fallback;
    window.toast = message => { throw Error(message); };
    window.API = { call: async (route, body) => {
      const response = await fetch('/api' + route, { method: 'POST', headers: {
        'Content-Type': 'application/json', Authorization: 'Bearer ' + token
      }, body: JSON.stringify(body) });
      const data = await response.json(); if (!response.ok) throw Error(data.error); return data;
    } };
  }, recipient);
  await receiver.page.addScriptTag({ url: srv.base + '/apps/app-main/app-main-56b.js' });
  await receiver.page.evaluate(code => { window.scanPromise = scanRoute(code); }, linkCode);
  await receiver.page.getByRole('button', { name: 'Open in Bestanden', exact: true }).click();
  await receiver.page.waitForURL('**/apps/bestanden.html#dropPilot');
  await receiver.page.locator('#dropPilot').waitFor({ state: 'visible' });
  assert.equal((await api('/api/bestanden/drop/inspect', { intentId: card.onderwerp.drop.intentId }, recipient)).intent.status, 'OFFERED');
  await receiver.page.getByRole('button', { name: 'Bekijken en bevestigen' }).click();
  await receiver.page.getByRole('button', { name: 'Accepteren', exact: true }).click();
  await receiver.page.getByRole('button', { name: 'Lezen', exact: true }).click();
  await receiver.page.locator('#dropContent').waitFor({ state: 'visible' });
  assert.equal(await receiver.page.locator('#dropContent').textContent(), FIXTURE);
  const center = sender.page;
  center.on('dialog', dialog => dialog.accept());
  await center.goto(srv.base + '/apps/mijn-relaties.html#soort');
  const revoke = center.locator('[data-intrek^="rtg-drop|"]');
  await revoke.waitFor({ state: 'visible' });
  await revoke.click();
  await revoke.waitFor({ state: 'detached' });
  await receiver.page.locator('#dropRefresh').click();
  await receiver.page.locator('#dropContent').waitFor({ state: 'hidden' });
  assert.deepEqual(sender.errors.concat(receiver.errors), []);
});
