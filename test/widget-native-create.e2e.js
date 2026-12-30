/* Real runtime/composer and account HTTP storage; probe app, not full-app qualification. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const path = require('node:path');
const h = require('./helper'), pw = h.laadPlaywright();
test('native werkstukken aanmaken, begrenzen en herstellen via de bestaande accountindeling',
  { skip: h.geenBrowser(pw), timeout: 60000 }, async t => {
    const srv = await h.startServer({ env: { SMTP_URL: '', RTG_STORE: 'sqlite' } });
    t.after(() => h.stopNet(srv.child, 10000));
    const browser = await h.startBrowser(pw); t.after(() => browser.close());
    async function api(route, body, token) {
      const response = await fetch(srv.base + route, { method: 'POST', headers: {
        'Content-Type': 'application/json', Authorization: 'Bearer ' + (token || '')
      }, body: JSON.stringify(body || {}) });
      const data = await response.json(); assert.equal(response.status, 200, JSON.stringify(data)); return data;
    }
    const email = 'widget-create@example.test', password = 'widget-create-test-123';
    const token = (await api('/api/auth/register', { name: 'Widget proef', email, password,
      phone: '0612456789', geboortedatum: '1990-01-01', tier: 'rtg' })).token;
    const other = (await api('/api/auth/login', { email, password })).token;
    async function surface(auth, config = {}) {
      const context = await browser.newContext({ serviceWorkers: 'block' });
      await context.addInitScript(auth => localStorage.setItem('rtg_member_token', auth), auth);
      const page = await context.newPage(), errors = h.letOpFouten(page, []);
      await page.route('**/apps/widget-fixture.html', route => route.fulfill({ contentType: 'text/html', body:
        '<!doctype html><html lang="nl"><head><title>Werkstukken</title></head><body><main id="root"><section id="bank">' +
        '<div id="list"></div><section id="editor"><div id="editorList"></div></section><div id="density"></div></section></main></body></html>' }));
      async function mount() {
        for (const file of ['../experience-intent', 'module-sdk', 'workspace-registries', 'workspace-session', 'workspace-intents',
          'workspace-context', 'workspace-navigation', 'workspace-state', 'workspace-policy', 'workspace-orchestrator',
          'workspace-broker', 'workspace-module-host', 'workspace-blueprints', 'workspace-assistant-manifest', 'workspace-runtime',
          'workspace-continuity', 'workspace-recovery', 'workspace-composer'])
          await page.addScriptTag({ path: path.join(__dirname, '../public/shared/interface', file + '.js') });
        await page.evaluate(async config => {
          window.contexts = {}; window.allowed = config.allowed !== false;
          window.runtime = RTGWorkspaceRuntime({ permission: config.delayed ? undefined : () => allowed,
            request: () => new Promise(resolve => setTimeout(() => resolve({ bron: 'server', rechten: { 'probe.read': true } }), 200)), moduleAllowed: () => config.tenant !== false,
            deviceAllows: () => config.device !== false });
          runtime.register(RTGModuleSDK.define({ id: 'travel.probe', name: 'Reiswerkstuk', multipleInstances: config.multiple !== false,
            permissions: ['probe.read'] }, ctx => { contexts[ctx.instanceId] = ctx; return { mount(body) {
              const input = document.createElement('input'); input.setAttribute('aria-label', 'Eigen invoer'); body.appendChild(input);
            } }; }));
          const options = { runtime };
          for (const id of ['root', 'bank', 'list', 'editor', 'editorList', 'density']) options[id] = document.getElementById(id);
          window.composer = RTGWorkspaceComposer(options); await composer.sync(); composer.draw('workspace', true);
        }, config);
      }
      await page.goto(srv.base + '/apps/widget-fixture.html'); await mount();
      return { page, errors, reload: async () => { await page.reload(); await mount(); } };
    }
    const a = await surface(token);
    async function create(page) {
      const saved = page.waitForResponse(r => r.url().endsWith('/api/ik/workspace/zet'));
      await page.getByRole('button', { name: 'Reiswerkstuk nieuw werkstuk', exact: true }).click();
      assert.equal((await saved).status(), 200);
      return page.evaluate(() => runtime.active());
    }
    const first = await create(a.page), second = await create(a.page);
    assert.match(first, /^widget-travel\.probe-2-[a-f0-9]{32}$/);
    assert.notEqual(first, second);
    await a.page.locator('[data-rtg-instance="' + first + '"] input').fill('Amsterdam privé');
    await a.page.evaluate(async id => { await contexts[id].intents.remember('travel', { participants: 3 }); }, first);
    const third = await create(a.page);
    assert.equal(await a.page.getByRole('button', { name: 'Reiswerkstuk nieuw werkstuk', exact: true }).isDisabled(), true);
    assert.equal(await a.page.evaluate(() => runtime.createInstance('travel.probe').ok), false);
    assert.equal(await a.page.locator('[data-rtg-instance="' + first + '"] input').inputValue(), 'Amsterdam privé');
    const stored = (await api('/api/ik/workspace', {}, token)).workspace;
    assert.equal(stored.order.length, 4); assert.equal(JSON.stringify(stored).includes('Amsterdam'), false);
    await a.reload();
    assert.deepEqual(await a.page.evaluate(() => runtime.ids()), stored.order);
    assert.equal(await a.page.locator('[data-rtg-instance="' + first + '"] input').inputValue(), '');
    assert.equal(await a.page.locator('[data-rtg-instance="' + first + '"] h3').textContent(), 'Reiswerkstuk 2');
    assert.equal(await a.page.evaluate(async id => (await contexts[id].intents.resume('travel')).fields.participants, first), 3);
    const b = await surface(other, { delayed: true });
    assert.deepEqual(await b.page.evaluate(() => runtime.ids()), stored.order);
    assert.equal(await b.page.evaluate(async id => { const x = await contexts[id].intents.resume('travel'); return !!(x && x.fields && x.fields.participants); }, first), false);
    a.page.once('dialog', d => d.accept());
    const saved = a.page.waitForResponse(r => r.url().endsWith('/api/ik/workspace/zet'));
    await a.page.getByRole('button', { name: 'Reiswerkstuk 3 sluiten', exact: true }).click(); assert.equal((await saved).status(), 200);
    const replacement = await create(a.page); assert.notEqual(replacement, second);
    assert.match(replacement, /^widget-travel\.probe-5-/);
    await a.reload(); assert.equal(await a.page.locator('[data-rtg-instance="' + second + '"]').count(), 0);
    assert.equal(await a.page.locator('[data-rtg-instance="' + third + '"] h3').textContent(), 'Reiswerkstuk 4');
    for (const config of [{ allowed: false }, { multiple: false }, { tenant: false }, { device: false }]) {
      const denied = await surface(other, config);
      assert.equal(await denied.page.locator('[data-rtg-instance^="widget-"]').count(), 0);
      assert.equal(await denied.page.evaluate(() => runtime.createInstance('travel.probe').ok), false);
      assert.deepEqual(denied.errors, []);
    }
    // Remote conflict previews preserve live hosts and unsaved content until chosen.
    await b.page.locator('[data-rtg-instance="' + second + '"] input').fill('Bewaar mij');
    const conflict = b.page.waitForResponse(r => r.url().endsWith('/api/ik/workspace/zet'));
    await b.page.evaluate(() => composer.setDensity('compact')); assert.equal((await conflict).status(), 409);
    assert.equal(await b.page.locator('[data-rtg-instance="' + replacement + '"]').count(), 0);
    assert.match(await b.page.locator('#bank').innerText(), /Server:.*Reiswerkstuk 5/s);
    b.page.once('dialog', d => d.dismiss());
    await b.page.getByRole('button', { name: 'Serverindeling gebruiken', exact: true }).click();
    assert.equal(await b.page.locator('[data-rtg-instance="' + second + '"] input').inputValue(), 'Bewaar mij');
    b.page.once('dialog', d => d.accept());
    await b.page.getByRole('button', { name: 'Serverindeling gebruiken', exact: true }).click();
    assert.equal(await b.page.locator('[data-rtg-instance="' + second + '"]').count(), 0);
    assert.equal(await b.page.locator('[data-rtg-instance="' + replacement + '"]').count(), 1);
    const full = await a.page.evaluate(() => {
      const full = RTGWorkspaceRuntime({ permission: () => true });
      for (let i = 0; i < 40; i++) full.register(RTGModuleSDK.define({ id: 'app' + i, name: 'App', multipleInstances: true }, () => ({})));
      const result = full.createInstance('app0'); full.destroy(); return result;
    });
    assert.equal(full.ok, false); assert.match(full.reason, /veertig/);
    const guarded = await a.page.evaluate(id => {
      const before = runtime.ids(), crafted = 'widget-travel.probe-2-' + 'a'.repeat(32);
      const alias = id.replace('-2-', '-9-');
      const preview = runtime.available([id, alias, crafted, 'widget-missing-2-' + 'b'.repeat(32)]);
      const after = runtime.ids(); localStorage.removeItem('rtg_member_token');
      const guest = RTGWorkspaceRuntime({ permission: () => true });
      guest.register(RTGModuleSDK.define({ id: 'guest', name: 'Gast', multipleInstances: true }, () => ({})));
      const guestCreate = guest.createInstance('guest').ok; guest.destroy();
      localStorage.setItem('rtg_member_token', 'changed');
      return { before, after, preview, guestCreate, create: runtime.createInstance('travel.probe').ok, restore: runtime.available([id]) };
    }, first);
    assert.deepEqual(guarded.before, guarded.after, 'preview does not mutate live work');
    assert.deepEqual(guarded.preview, ['travel.probe', first]);
    assert.equal(guarded.guestCreate, false); assert.equal(guarded.create, false); assert.deepEqual(guarded.restore, []);
    assert.deepEqual(a.errors, []); assert.deepEqual(b.errors, []);
  });
