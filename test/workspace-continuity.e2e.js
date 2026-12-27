/* Two independently authenticated browser contexts exercise the real composer,
   continuity controller and account HTTP owner. The module runtime/host is a
   small fixture; the transfer controller is called directly, without its future
   confirmation panel. This is not full-app or installed-PWA qualification. */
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
    async function surface(token) {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
      await ctx.addInitScript(token => localStorage.setItem('rtg_member_token', token), token);
      const page = await ctx.newPage(), errors = h.letOpFouten(page, []);
      await page.route('**/apps/continuity-fixture.html', route => route.fulfill({ contentType: 'text/html', body:
        '<!doctype html><html lang="nl"><head><meta name="viewport" content="width=device-width,initial-scale=1">' +
        '<link rel="stylesheet" href="/ds/rtg-ds.css"></head><body><main id="root"><section id="bank">' +
        '<div id="list"></div><section id="editor"><div id="editorList"></div></section><div id="density"></div>' +
        '</section><button id="travel">Reizen kiezen</button><button id="work">Werk kiezen</button></main></body></html>' }));
      await page.goto(srv.base + '/apps/continuity-fixture.html');
      for (const file of ['workspace-drop-schema.js', 'workspace-drop-flow.js', 'workspace-drop-receiver.js',
        'workspace-continuity.js', 'workspace-composer.js']) {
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
      return { page, errors };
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
    const draft = await b.page.evaluate(sid => window.dropFlow.prepare(sid, 4), targetSession);
    assert.equal(draft.checkpoint.composition.active, 'travel');
    const offered = await b.page.evaluate(() => window.dropFlow.offer());
    const code = await b.page.evaluate(() => window.dropFlow.code());
    const scanned = await api('/api/link/los', { tekst: code.code }, aToken);
    await a.page.evaluate(ref => window.dropFlow.inspect(ref), scanned.onderwerp.continuity);
    await a.page.evaluate(() => window.dropFlow.accept());
    assert.equal(await a.page.evaluate(() => window.composer.active()), 'work');
    await a.page.evaluate(() => window.dropFlow.preview());
    assert.equal(await a.page.evaluate(() => window.composer.active()), 'work');
    assert.equal((await a.page.evaluate(() => window.dropFlow.apply())).stage, 'APPLIED_LOCALLY');
    assert.equal(await a.page.evaluate(() => window.composer.active()), 'travel');
    assert.equal((await api('/api/ik/workspace', {}, aToken)).workspace.revision, 4);
    const local = await a.page.evaluate(() => JSON.parse(localStorage.getItem('rtg.interface.workspace.v2')));
    assert.equal(local.workspace.revision, 4); assert.equal(local.workspace.active, 'travel');
    const status = await api('/api/ik/workspace/continuity/status', { intentId: offered.intent.intentId }, aToken);
    assert.equal(status.receipt.appliedOnDevice, false);
    assert.equal(status.receipt.effect, 'CHECKPOINT_AVAILABLE');
    await a.page.evaluate(() => window.dropFlow.preview());
    await b.page.evaluate(() => window.dropFlow.revoke());
    assert.equal(await a.page.evaluate(() => window.dropFlow.apply().then(() => null, e => e.message)), 'continuity_revoked');
    assert.equal(await a.page.evaluate(() => window.dropFlow.current().checkpoint), null);
    assert.deepEqual(a.errors.concat(b.errors), []);
  });
