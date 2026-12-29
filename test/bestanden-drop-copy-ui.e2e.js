/* Real shipped Bestanden pages on Chromium, real account/session/HTTP/SQLite.
   No physical-device, camera or installed-PWA qualification. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { startServer, stopNet, browserOpties, letOpFouten, laadPlaywright, geenBrowser } = require('./helper');
const pw = laadPlaywright();
const { FIXTURE } = require('../server/kern/bestanden-drop-contract');
test('COPY UI distinguishes an independent file, confirms both people and opens the received file through Bestanden', { skip: geenBrowser(pw), timeout: 120000 }, async t => {
  const srv = await startServer({ env: { RTG_STORE: 'sqlite', RTG_DROP_PILOT: '1', RTG_DROP_COPY_PILOT: '1', SMTP_URL: '' } });
  t.after(() => stopNet(srv.child, 10000));
  const browser = await pw.chromium.launch(browserOpties(pw)); t.after(() => browser.close());
  const api = async (route, body, token) => {
    const r = await fetch(srv.base + route, { method: 'POST', headers: {
      'Content-Type': 'application/json', Authorization: 'Bearer ' + (token || '')
    }, body: JSON.stringify(body || {}) });
    const data = await r.json(); assert.equal(r.status, 200, JSON.stringify(data)); return data;
  };
  const tokens = [];
  for (const n of [1, 2]) tokens.push((await api('/api/auth/register', { name: 'COPY UI ' + n,
    email: 'copyui' + n + '@example.test', phone: '061246900' + n, password: 'drop-copy-ui-123',
    geboortedatum: '1990-01-01', tier: 'rtg' })).token);
  const [owner, recipient] = tokens;
  await require('./lib/drop-connected-members')(srv.base, owner, recipient);
  const code = (await api('/api/state', {}, recipient)).state.user.codename;
  const upload = await api('/api/bestanden/upload', { naam: 'synthetic.txt', dataUrl: 'data:text/plain;base64,' + Buffer.from(FIXTURE).toString('base64') }, owner);
  async function surface(token) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'nl-NL' });
    await context.addInitScript(token => localStorage.setItem('rtg_member_token', token), token);
    const page = await context.newPage(), errors = letOpFouten(page, []);
    await page.goto(srv.base + '/apps/bestanden.html');
    await page.locator('#dropPilot').waitFor({ state: 'visible' });
    return { page, errors };
  }
  const sender = await surface(owner), receiver = await surface(recipient);
  await sender.page.locator('[data-open="' + upload.id + '"]').click();
  await sender.page.locator('#dropPanelRecipient').fill(code);
  await sender.page.locator('#dropPanelKind').selectOption('COPY');
  await sender.page.locator('#dropPanelPrepare').click();
  const senderDialog = sender.page.getByRole('dialog', { name: 'Bevestigen' });
  await senderDialog.waitFor();
  assert.equal(await senderDialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1), true, 'the full intent must fit without horizontal clipping');
  assert.equal(await senderDialog.evaluate(el => el.scrollTop), 0, 'start at who and what, not at the confirmation button');
  assert.equal(await sender.page.evaluate(() => document.activeElement.classList.contains('wat')), true);
  assert.match(await senderDialog.innerText(), /Zelfstandige kopie/);
  assert.match(await senderDialog.innerText(), /niet intrekken/);
  if (process.env.RTG_DROP_SCREEN_DIR) {
    require('node:fs').mkdirSync(process.env.RTG_DROP_SCREEN_DIR, { recursive: true });
    await sender.page.screenshot({ path: require('node:path').join(process.env.RTG_DROP_SCREEN_DIR, 'copy-confirmation.png'), fullPage: false });
  }
  assert.doesNotMatch(await senderDialog.innerText(), /Alleen leestoegang/);
  await senderDialog.getByRole('button', { name: 'Annuleren', exact: true }).click();
  assert.equal((await api('/api/bestanden/drop/list', {}, recipient)).items.length, 0);
  await sender.page.getByRole('button', { name: 'Bekijken en bevestigen' }).click();
  await sender.page.getByRole('button', { name: 'Aanbieden', exact: true }).click();
  await sender.page.locator('#dropRows').getByText(/OFFERED/).waitFor();
  await receiver.page.locator('#dropRefresh').click();
  await receiver.page.getByRole('button', { name: 'Bekijken en bevestigen' }).click();
  const receiverDialog = receiver.page.getByRole('dialog', { name: 'Bevestigen' });
  await receiverDialog.waitFor(); assert.match(await receiverDialog.innerText(), /niet intrekken/);
  await receiverDialog.getByRole('button', { name: 'Annuleren', exact: true }).click();
  assert.equal((await api('/api/bestanden/mijn', {}, recipient)).items.length, 0);
  await receiver.page.getByRole('button', { name: 'Bekijken en bevestigen' }).click();
  await receiver.page.getByRole('button', { name: 'Accepteren', exact: true }).click();
  await receiver.page.getByRole('button', { name: 'Open ontvangen kopie', exact: true }).waitFor();
  assert.equal(await receiver.page.getByRole('button', { name: 'Toegang stoppen', exact: true }).count(), 0);
  assert.equal(await receiver.page.getByRole('button', { name: 'Lezen', exact: true }).count(), 0);
  const items = (await api('/api/bestanden/mijn', {}, recipient)).items;
  assert.equal(items.length, 1); assert.notEqual(items[0].id, upload.id);
  const copyButton = receiver.page.getByRole('button', { name: 'Open ontvangen kopie', exact: true });
  // A failed owner refresh must never open the stale cached item.
  await receiver.page.route('**/api/bestanden/mijn', route => route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'Synthetische leesstoring' }) }));
  await copyButton.click();
  await receiver.page.locator('#dropStatus').getByText(/niet beschikbaar/).waitFor();
  assert.equal(await receiver.page.locator('#bkScrim').evaluate(el => el.classList.contains('open')), false);
  await receiver.page.unroute('**/api/bestanden/mijn');
  let release, entered;
  const gate = new Promise(resolve => { release = resolve; });
  const waiting = new Promise(resolve => { entered = resolve; });
  await receiver.page.route('**/api/bestanden/mijn', async route => {
    const response = await route.fetch(); entered(); await gate; await route.fulfill({ response });
  });
  await copyButton.click(); await waiting;
  await receiver.page.evaluate(token => localStorage.setItem('rtg_member_token', token), owner);
  release();
  await receiver.page.locator('#dropPilot').waitFor({ state: 'hidden' });
  assert.equal(await receiver.page.locator('#bkScrim').evaluate(el => el.classList.contains('open')), false);
  await receiver.page.unroute('**/api/bestanden/mijn');
  await receiver.page.reload(); // init script restores the recipient's own fresh page.
  await receiver.page.locator('#dropPilot').waitFor({ state: 'visible' });
  await copyButton.click();
  await receiver.page.locator('#bkKijk pre').waitFor({ state: 'visible' });
  assert.equal(await receiver.page.locator('#bkKijk pre').textContent(), FIXTURE);
  assert.equal(await receiver.page.locator('#bkNaam').inputValue(), 'RTG Drop-proefdocument.txt');
  if (process.env.RTG_DROP_SCREEN_DIR) await receiver.page.screenshot({ path: require('node:path').join(process.env.RTG_DROP_SCREEN_DIR, 'copy-received.png'), fullPage: false });
  await sender.page.locator('#dropRefresh').click();
  await sender.page.locator('#dropRows').getByText(/COMPLETED/).waitFor();
  assert.equal(await sender.page.getByRole('button', { name: 'Toegang stoppen', exact: true }).count(), 0);
  assert.deepEqual(sender.errors.concat(receiver.errors), []);
});
