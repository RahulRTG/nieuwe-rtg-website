/* Real synthetic REQUEST/answer flow through shipped pages, HTTP and SQLite.
   This is desktop Chromium at mobile viewport, not installed-device evidence. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { startServer, stopNet, browserOpties, letOpFouten, laadPlaywright, geenBrowser } = require('./helper');
const { FIXTURE } = require('../server/kern/bestanden-drop-contract');
const pw = laadPlaywright();
test('REQUEST UI separates asking, acknowledging and a doubly confirmed COPY answer', { skip: geenBrowser(pw), timeout: 120000 }, async t => {
  const srv = await startServer({ env: { RTG_STORE: 'sqlite', RTG_DROP_PILOT: '1',
    RTG_DROP_COPY_PILOT: '1', RTG_DROP_REQUEST_PILOT: '1', SMTP_URL: '' } });
  t.after(() => stopNet(srv.child, 10000));
  if (process.env.RTG_DROP_REQUIRE_BUILT === '1') {
    for (const name of ['drop.js', 'drop-bevestiging.js', 'drop-voorbereiding.js']) {
      const expected = require('node:fs').readFileSync(require('node:path').join(__dirname, '../public/dist/min/apps/bestanden', name), 'utf8');
      const response = await fetch(srv.base + '/apps/bestanden/' + name);
      assert.equal(response.status, 200); assert.equal(await response.text(), expected, name + ' must be the actual built asset');
    }
    t.diagnostic('Verified all three served Drop controllers against the built minified bytes.');
  }
  const browser = await pw.chromium.launch(browserOpties(pw)); t.after(() => browser.close());
  const api = async (path, body, token) => {
    const r = await fetch(srv.base + path, { method: 'POST', headers: {
      'Content-Type': 'application/json', Authorization: 'Bearer ' + (token || '') }, body: JSON.stringify(body || {}) });
    const data = await r.json(); assert.equal(r.status, 200, JSON.stringify(data)); return data;
  };
  const tokens = [];
  for (const n of [1, 2]) tokens.push((await api('/api/auth/register', { name: 'Request UI ' + n,
    email: 'requestui' + n + '@example.test', phone: '061246600' + n, password: 'drop-request-ui-123',
    geboortedatum: '1990-01-01', tier: 'rtg' })).token);
  const [requester, responder] = tokens;
  await require('./lib/drop-connected-members')(srv.base, requester, responder);
  const codename = (await api('/api/state', {}, responder)).state.user.codename;
  const upload = await api('/api/bestanden/upload', { naam: 'synthetic.txt',
    dataUrl: 'data:text/plain;base64,' + Buffer.from(FIXTURE).toString('base64') }, responder);
  async function surface(token) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'nl-NL' });
    await context.addInitScript(token => localStorage.setItem('rtg_member_token', token), token);
    const page = await context.newPage(), errors = letOpFouten(page, []);
    await page.goto(srv.base + '/apps/bestanden.html');
    await page.locator('#dropRequestPrepare').waitFor({ state: 'visible' }); return { page, errors };
  }
  /* Het scherm haalt na elke handeling de stand opnieuw op en neemt zolang geen klik aan
     (aria-busy, 'Bezig...'). Een klik die daar precies in viel, deed soms niets. */
  const vrij = page => page.locator('#dropPilot:not([aria-busy])').waitFor();
  const a = await surface(requester), b = await surface(responder);
  await a.page.locator('#dropRequestRecipient').fill(codename);
  await a.page.locator('#dropRequestKind').selectOption('COPY');
  await vrij(a.page);
  await a.page.locator('#dropRequestPrepare').click();
  const dialog = a.page.getByRole('dialog', { name: 'Bevestigen' }); await dialog.waitFor();
  assert.match(await dialog.innerText(), /Aanleververzoek/);
  assert.match(await dialog.innerText(), /Geen bestand of leesrecht/);
  assert.match(await dialog.innerText(), /Zelfstandige kopie/);
  assert.equal(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1), true);
  if (process.env.RTG_DROP_SCREEN_DIR) {
    require('node:fs').mkdirSync(process.env.RTG_DROP_SCREEN_DIR, { recursive: true });
    await a.page.screenshot({ path: require('node:path').join(process.env.RTG_DROP_SCREEN_DIR, 'request-confirmation.png') });
  }
  await dialog.getByRole('button', { name: 'Annuleren', exact: true }).click();
  assert.equal((await api('/api/bestanden/drop/list', {}, responder)).items.length, 0);
  await vrij(a.page);
  await a.page.getByRole('button', { name: 'Bekijken en bevestigen', exact: true }).click();
  await a.page.getByRole('button', { name: 'Verzoek aanbieden', exact: true }).click();
  await a.page.locator('#dropRows').getByText(/OFFERED/).waitFor();
  await vrij(b.page);
  /* Een knop die er staat, moet ook werken. Verversen haalde de lijst twee keer op en negeerde
     tussen die twee in elke klik zonder iets te zeggen. Een tweede ophaling blijft hier hangen
     tot de bevestiging er staat; komt hij er toch, dan wordt de klik hieronder ingeslikt. */
  let lijsten = 0, laatDoor;
  const tweede = new Promise(klaar => { laatDoor = klaar; });
  await b.page.route('**/api/bestanden/drop/list', async route => {
    if (++lijsten > 1) await tweede; await route.continue(); });
  await b.page.locator('#dropRefresh').click();
  await b.page.getByRole('button', { name: 'Bekijken en bevestigen', exact: true }).click();
  await b.page.getByRole('button', { name: 'Verzoek aannemen zonder gegevensverstrekking', exact: true }).waitFor();
  assert.equal(lijsten, 1, 'een keer verversen haalt de lijst een keer op');
  laatDoor();
  await b.page.getByRole('button', { name: 'Verzoek aannemen zonder gegevensverstrekking', exact: true }).click();
  await b.page.locator('#dropRows').getByText(/COMPLETED/).waitFor();
  assert.equal(await b.page.getByRole('button', { name: 'Lezen', exact: true }).count(), 0);
  assert.equal((await api('/api/bestanden/mijn', {}, requester)).items.length, 0);
  await vrij(b.page);
  await b.page.locator('#dropRows').getByRole('button', { name: 'Afzonderlijk antwoord voorbereiden', exact: true }).click();
  await b.page.locator('#dropReplyFile').selectOption(upload.id);
  await vrij(b.page);
  await b.page.locator('#dropReplyPrepare').click();
  const responseDialog = b.page.getByRole('dialog', { name: 'Bevestigen' }); await responseDialog.waitFor();
  assert.match(await responseDialog.innerText(), /Antwoord op verzoek/);
  assert.match(await responseDialog.innerText(), /niet intrekken/);
  if (process.env.RTG_DROP_SCREEN_DIR) await b.page.screenshot({ path: require('node:path').join(process.env.RTG_DROP_SCREEN_DIR, 'request-response.png') });
  await responseDialog.getByRole('button', { name: 'Aanbieden', exact: true }).click();
  await b.page.locator('#dropRows').getByText(/OFFERED/).waitFor();
  assert.equal((await api('/api/bestanden/mijn', {}, requester)).items.length, 0);
  await vrij(a.page);
  await a.page.locator('#dropRefresh').click();
  await vrij(a.page);
  await a.page.getByRole('button', { name: 'Bekijken en bevestigen', exact: true }).click();
  await a.page.getByRole('button', { name: 'Accepteren', exact: true }).click();
  await a.page.getByRole('button', { name: 'Open ontvangen kopie', exact: true }).waitFor();
  await a.page.getByRole('button', { name: 'Verzoek sluiten', exact: true }).click();
  await a.page.locator('#dropRows').getByText(/REVOKED/).waitFor();
  await a.page.getByRole('button', { name: 'Open ontvangen kopie', exact: true }).click();
  await a.page.locator('#bkKijk pre').waitFor({ state: 'visible' });
  assert.equal(await a.page.locator('#bkKijk pre').textContent(), FIXTURE);
  assert.equal((await api('/api/bestanden/mijn', {}, requester)).items.length, 1);
  assert.deepEqual(a.errors.concat(b.errors), []);
});
