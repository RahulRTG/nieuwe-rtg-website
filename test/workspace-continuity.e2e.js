/* Two independently authenticated browser contexts exercise the real composer,
   continuity controller and account HTTP owner. The module runtime/host is a
   small fixture; transfer actions use the mounted confirmation panel. This is not full-app or installed-PWA qualification. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const h = require('./helper'), pw = h.laadPlaywright();

test('werkruimteconflict en bevestigd checkpoint volgen de bestaande lokale eigenaar',
  { skip: h.geenBrowser(pw), timeout: 60000 }, async t => {
    const srv = await h.startServer({ env: { SMTP_URL: '', RTG_STORE: 'sqlite', RTG_DROP_CONTINUITY_PILOT: '1' } });
    t.after(() => h.stopNet(srv.child, 10000));
    const browser = await pw.chromium.launch(h.browserOpties(pw)); t.after(() => browser.close());
    async function api(route, body, token) {
      const r = await fetch(srv.base + route, { method: 'POST', headers: {
        'Content-Type': 'application/json', Authorization: 'Bearer ' + (token || '')
      }, body: JSON.stringify(body || {}) });
      const data = await r.json(); assert.equal(r.status, 200, JSON.stringify(data)); return data;
    }
    const email = 'continuity-browser@example.test', password = 'continuity-test-123';
    const aToken = (await api('/api/auth/register', { name: 'Continuity proef', email, password,
      phone: '0612456789', geboortedatum: '1990-01-01', tier: 'rtg' })).token;
    const bToken = (await api('/api/auth/login', { email, password })).token;
    assert.ok(aToken && bToken); assert.notEqual(aToken, bToken);
    await api('/api/ik/workspace/zet', { expectedRevision: 0,
      workspace: { order: ['work', 'travel'], active: 'work', density: 'comfortable' } }, aToken);
    async function surface(token, disabled = false) {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
      await ctx.addInitScript(token => localStorage.setItem('rtg_member_token', token), token);
      const page = await ctx.newPage(), errors = h.letOpFouten(page, []);
      await page.route('**/apps/continuity-fixture.html', route => route.fulfill({ contentType: 'text/html', body:
        '<!doctype html><html lang="nl"><head><meta name="viewport" content="width=device-width,initial-scale=1">' +
        '<link rel="stylesheet" href="/ds/rtg-ds.css"></head><body><main id="root"><section id="bank">' +
        '<div id="list"></div><section id="editor"><div id="editorList"></div></section><div id="density"></div>' +
        '</section><button id="travel">Reizen kiezen</button><button id="work">Werk kiezen</button></main></body></html>' }));
      if (disabled) await page.route('**/api/ik/workspace', async route => {
        const response = await route.fetch(), body = await response.json();
        body.continuity = { enabled: false }; await route.fulfill({ response, json: body });
      });
      await page.goto(srv.base + '/apps/continuity-fixture.html');
      async function mount() {
      for (const file of ['workspace-drop-schema.js', 'workspace-drop-flow.js', 'workspace-drop-receiver.js',
        'workspace-drop-view.js', 'workspace-drop-panel.js', 'workspace-continuity.js', 'workspace-recovery.js', 'workspace-composer.js']) {
        if (process.env.RTG_DROP_REQUIRE_BUILT === '1') {
          const url = srv.base + '/shared/interface/' + file, response = await fetch(url);
          assert.equal(response.status, 200);
          assert.equal(await response.text(), fs.readFileSync(path.join(__dirname,
            '../public/dist/min/shared/interface', file), 'utf8'), 'served bytes must match the build');
          await page.addScriptTag({ url });
        } else await page.addScriptTag({ content: fs.readFileSync(path.join(__dirname, '../public/shared/interface', file), 'utf8') });
      }
      await page.evaluate(async () => {
        let active = 'work';
        const ids = ['work', 'travel'], manifests = ids.map(id => ({ id, title: id === 'work' ? 'Werk' : 'Reizen' }));
        const runtime = { ids: () => ids, manifests: () => manifests, active: () => active,
          setActive: id => { active = id; }, setState: (state, id) => { active = id; },
          mount: (root, order) => order, setHidden() {} };
        const options = { runtime };
        for (const id of ['root', 'bank', 'list', 'editor', 'editorList', 'density']) options[id] = document.getElementById(id);
        window.composer = window.RTGWorkspaceComposer(options);
        window.dropFlow = window.RTGWorkspaceDropFlow(window.composer.drop);
        for (const id of ids) document.getElementById(id).onclick = () => window.composer.setActive(id, true);
        await window.composer.sync();
      });
      }
      await mount();
      return { page, errors, reload: async () => { await page.reload(); await mount(); } };
    }
    const a = await surface(aToken), b = await surface(bToken);
    async function choose(page, label) {
      const response = page.waitForResponse(r => r.url().endsWith('/api/ik/workspace/zet'));
      await page.getByRole('button', { name: label, exact: true }).click(); return response;
    }
    assert.equal((await choose(a.page, 'Reizen kiezen')).status(), 200);
    assert.equal((await choose(b.page, 'Werk kiezen')).status(), 409);
    const mine = b.page.getByRole('button', { name: 'Mijn indeling gebruiken', exact: true });
    await mine.waitFor();
    assert.match(await b.page.locator('#bank').innerText(), /Dit apparaat.*Actief: Werk.*Server.*Actief: Reizen/s);
    assert.equal((await api('/api/ik/workspace', {}, aToken)).workspace.active, 'travel');
    assert.equal(await b.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    if (process.env.RTG_DROP_SCREEN_DIR) {
      fs.mkdirSync(process.env.RTG_DROP_SCREEN_DIR, { recursive: true });
      await b.page.screenshot({ path: path.join(process.env.RTG_DROP_SCREEN_DIR, 'continuity-conflict.png') });
    }
    const saved = b.page.waitForResponse(r => r.url().endsWith('/api/ik/workspace/zet'));
    await mine.focus(); await b.page.keyboard.press('Enter');
    assert.equal((await saved).status(), 200);
    assert.equal(await b.page.evaluate(() => document.activeElement.id), 'list');
    assert.equal((await api('/api/ik/workspace', {}, aToken)).workspace.active, 'work');
    assert.equal((await choose(a.page, 'Reizen kiezen')).status(), 409);
    await a.page.getByRole('button', { name: 'Serverindeling gebruiken', exact: true }).click();
    assert.equal(await a.page.evaluate(() => window.composer.active()), 'work');
    assert.equal(await a.page.evaluate(() => document.activeElement.id), 'list');
    assert.equal((await api('/api/ik/workspace', {}, aToken)).workspace.revision, 3);

    // The target has its own older local composition. A confirmed checkpoint
    // updates that local owner, never the source account revision.
    assert.equal((await choose(b.page, 'Reizen kiezen')).status(), 200);
    const targetSession = (await api('/api/mijn/sessies', {}, aToken)).huidige;
    await b.page.getByRole('button', { name: 'Werkruimte overdragen', exact: true }).click();
    await b.page.getByLabel('Andere eigen inlog').selectOption(targetSession);
    async function action(page, label, route) {
      const response = page.waitForResponse(r => r.url().endsWith(route));
      await page.getByRole('button', { name: label, exact: true }).click();
      const r = await response, body = await r.json(); assert.equal(r.status(), 200, JSON.stringify(body));
      return body;
    }
    const draft = await action(b.page, 'Opgeslagen indeling voorbereiden', '/continuity/prepare');
    assert.equal(draft.checkpoint.composition.active, 'travel');
    assert.match(await b.page.locator('#bank').innerText(), /Aangeboden indeling:.*Actief: Reizen/s);
    await b.reload();
    await action(b.page, 'Bestaande overdrachten', '/continuity/list');
    const sourceRestore = b.page.waitForResponse(r => r.url().endsWith('/continuity/status'));
    await b.page.getByRole('button', { name: /^Open aanbod:/ }).click();
    assert.equal((await sourceRestore).status(), 200);
    assert.equal(await b.page.getByRole('button', { name: 'Dit aanbod bevestigen', exact: true }).isVisible(), false);
    await action(b.page, 'Aanbod opnieuw bekijken', '/continuity/review');
    const offered = await action(b.page, 'Dit aanbod bevestigen', '/continuity/offer');
    await action(b.page, 'Overdrachtscode tonen', '/api/link/cap/maak');
    const code = await b.page.getByLabel('Code voor de gekozen inlog').inputValue();
    assert.match(code, /^RTG1\./);
    await a.page.getByRole('button', { name: 'Werkruimte overdragen', exact: true }).click();
    await a.page.getByLabel('Ontvangen RTG-code').fill(code);
    await action(a.page, 'Code inspecteren', '/continuity/inspect');
    assert.equal(await a.page.getByRole('button', { name: 'Deze indeling hier gebruiken', exact: true }).isVisible(), false);
    await action(a.page, 'Ontvangst bevestigen', '/continuity/accept');
    assert.equal(await a.page.evaluate(() => window.composer.active()), 'work');
    await action(a.page, 'Indeling bekijken', '/continuity/read');
    assert.equal(await a.page.evaluate(() => window.composer.active()), 'work');
    assert.match(await a.page.locator('#bank').innerText(), /Aangeboden indeling:.*Actief: Reizen.*Huidige indeling hier:.*Actief: Werk/s);
    assert.equal(await a.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    if (process.env.RTG_DROP_SCREEN_DIR) await a.page.screenshot({ path: path.join(process.env.RTG_DROP_SCREEN_DIR, 'continuity-preview.png') });
    // A genuine reload loses the transient preview. Ordinary account sync still
    // owns the layout; restoring the transfer itself must not read or apply it.
    let transferReads = 0;
    a.page.on('request', r => { if (r.url().endsWith('/continuity/read')) transferReads += 1; });
    await a.reload();
    await action(a.page, 'Bestaande overdrachten', '/continuity/list');
    const targetRestore = a.page.waitForResponse(r => r.url().endsWith('/continuity/status'));
    await a.page.getByRole('button', { name: /^Open aanbod:/ }).click();
    assert.equal((await targetRestore).status(), 200);
    assert.equal(transferReads, 0);
    assert.equal(await a.page.getByRole('button', { name: 'Deze indeling hier gebruiken', exact: true }).isVisible(), false);
    await action(a.page, 'Indeling bekijken', '/continuity/read');
    await action(a.page, 'Deze indeling hier gebruiken', '/continuity/read');
    await a.page.getByText('De lokale indeling is gewijzigd, nog niet gesynchroniseerd of niet beschikbaar.', { exact: false }).waitFor();
    assert.equal(await a.page.evaluate(() => window.composer.active()), 'work', 'herstel overschrijft een onopgelost conflict niet');
    await a.page.getByRole('button', { name: 'Serverindeling gebruiken', exact: true }).click();
    await action(a.page, 'Indeling bekijken', '/continuity/read');
    await action(a.page, 'Deze indeling hier gebruiken', '/continuity/read');
    await a.page.getByText(/Indeling hier toegepast/).waitFor();
    assert.equal(await a.page.evaluate(() => window.composer.active()), 'travel');
    assert.equal((await api('/api/ik/workspace', {}, aToken)).workspace.revision, 4);
    const local = await a.page.evaluate(() => JSON.parse(localStorage.getItem('rtg.interface.workspace.v2')));
    assert.equal(local.workspace.revision, 4); assert.equal(local.workspace.active, 'travel');
    const status = await api('/api/ik/workspace/continuity/status', { intentId: offered.intentId }, aToken);
    assert.equal(status.receipt.appliedOnDevice, false);
    assert.equal(status.receipt.effect, 'CHECKPOINT_AVAILABLE');
    await action(a.page, 'Indeling bekijken', '/continuity/read');
    await action(b.page, 'Overdracht intrekken', '/continuity/revoke');
    const denied = a.page.waitForResponse(r => r.url().endsWith('/continuity/read'));
    await a.page.getByRole('button', { name: 'Deze indeling hier gebruiken', exact: true }).click();
    assert.equal((await denied).status(), 410);
    await a.page.getByText('De handeling is niet bevestigd.', { exact: false }).waitFor();
    assert.equal(await a.page.getByRole('button', { name: 'Deze indeling hier gebruiken', exact: true }).isVisible(), false);
    assert.equal(await a.page.getByText(/^Aangeboden indeling:/).count(), 0);
    assert.equal(await a.page.evaluate(() => window.composer.active()), 'travel', 'intrekking draait reeds toegepaste indeling niet terug');
    // A server-closed pilot never offers a transfer button, including on startup.
    const closed = await surface(aToken, true);
    assert.equal(await closed.page.getByRole('button', { name: 'Werkruimte overdragen', exact: true }).isVisible(), false);
    await action(closed.page, 'Bestaande overdrachten', '/continuity/list');
    const closedStatus = closed.page.waitForResponse(r => r.url().endsWith('/continuity/status'));
    await closed.page.getByRole('button', { name: /^Open aanbod:/ }).click();
    assert.equal((await closedStatus).status(), 200);
    assert.equal(await closed.page.getByRole('button', { name: 'Deze indeling hier gebruiken', exact: true }).isVisible(), false);
    // Existing mounted UI keeps authorized management accessible when execution closes.
    await a.page.route('**/api/ik/workspace', async route => {
      const response = await route.fetch(); const body = await response.json();
      body.continuity = { enabled: false }; await route.fulfill({ response, json: body });
    });
    await a.page.getByRole('button', { name: 'Werkruimte overdragen', exact: true }).click();
    await a.page.getByText('Deze pilot is niet beschikbaar.', { exact: false }).waitFor();
    await action(a.page, 'Status vernieuwen', '/continuity/status');
    assert.equal(await a.page.getByRole('button', { name: 'Indeling bekijken', exact: true }).isVisible(), false);
    await closed.page.context().close();
    // Switching the authenticated session removes the old panel and its transient data.
    await b.page.evaluate(() => { localStorage.removeItem('rtg_member_token'); window.dispatchEvent(new Event('storage')); });
    assert.equal(await b.page.getByRole('button', { name: 'Werkruimte overdragen', exact: true }).count(), 0);
    assert.deepEqual(a.errors.concat(b.errors), []);
  });
