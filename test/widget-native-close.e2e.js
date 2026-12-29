/* Native lifecycleproef met de echte runtime; geen domeinappkwalificatie. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const h = require('./helper');
const pw = h.laadPlaywright();
test('afzonderlijk sluiten ruimt de host op en laat de andere invoer en acties leven', { skip: h.geenBrowser(pw) }, async () => {
  const browser = await h.startBrowser(pw);
  try {
    const page = await browser.newPage(), errors = []; h.letOpFouten(page, errors);
    await page.route('https://widget.test/**', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html><html lang="nl"><head><title>Sluiten</title></head><body><main></main></body></html>' }));
    await page.goto('https://widget.test/');
    await page.evaluate(() => localStorage.setItem('rtg_member_token', 'isolated-test-member'));
    for (const file of ['../experience-intent', 'module-sdk', 'workspace-registries', 'workspace-session', 'workspace-intents',
      'workspace-context', 'workspace-navigation', 'workspace-state', 'workspace-policy', 'workspace-orchestrator',
      'workspace-broker', 'workspace-module-host', 'workspace-blueprints', 'workspace-assistant-manifest', 'workspace-runtime', 'workspace-continuity', 'workspace-recovery', 'workspace-composer'])
      await page.addScriptTag({ path: path.join(__dirname, '../public/shared/interface', file + '.js') });
    await page.evaluate(() => {
      window.contexts = {}; window.unmounted = [];
      window.runtime = RTGWorkspaceRuntime({ permission: () => true });
      window.definition = RTGModuleSDK.define({ id: 'probe', name: 'Werkstuk', multipleInstances: true, actions: ['probe.open'] }, ctx => {
        contexts[ctx.instanceId] = ctx; let input;
        return { mount(body) { input = document.createElement('input'); input.setAttribute('aria-label', 'Eigen invoer'); body.appendChild(input); },
          actions: { 'probe.open': { run: () => input.value } }, onUnmount() { unmounted.push(ctx.instanceId); } };
      });
      runtime.register(definition, { instanceId: 'widget-a' }); runtime.register(definition, { instanceId: 'widget-b' });
      runtime.register(RTGModuleSDK.define({ id: 'fixed', name: 'Vast', multipleInstances: true, pinned: true }, () => ({})), { instanceId: 'widget-fixed' });
      runtime.register(RTGModuleSDK.define({ id: 'standard', name: 'Standaard' }, () => ({})));
      runtime.mount(document.querySelector('main')); runtime.setState('workspace', 'widget-a');
      const editor = document.createElement('section'), rows = document.createElement('div'); editor.appendChild(rows); document.body.appendChild(editor);
      window.composer = RTGWorkspaceComposer({ runtime, root: document.body, bank: document.querySelector('main'),
        list: document.querySelector('main'), editor, editorList: rows, density: document.createElement('div') });
      composer.setActive('widget-a'); composer.draw('workspace', true);
    });
    await page.locator('[data-rtg-instance="widget-a"] input').fill('Amsterdam');
    await page.locator('[data-rtg-instance="widget-b"] input').fill('Rotterdam');
    await page.evaluate(() => { contexts['widget-a'].state.set({ step: 4 }); contexts['widget-b'].state.set({ step: 2 }); });
    page.once('dialog', dialog => dialog.dismiss());
    await page.getByRole('button', { name: 'Werkstuk 1 sluiten', exact: true }).click();
    assert.equal(await page.locator('[data-rtg-instance="widget-a"] input').inputValue(), 'Amsterdam');
    page.once('dialog', dialog => dialog.accept());
    await page.getByRole('button', { name: 'Werkstuk 1 sluiten', exact: true }).click();
    const result = await page.evaluate(async () => {
      const closed = runtime.instance('widget-a') === null, again = runtime.removeInstance('widget-a');
      const failures = {};
      for (const [name, run] of Object.entries({
        state: () => contexts['widget-a'].state.set({ step: 9 }),
        request: () => contexts['widget-a'].request('/api/probe', {}),
        action: () => contexts['widget-a'].actions.run('probe.open', {}),
        intent: () => contexts['widget-a'].intents.remember('travel', { participants: 9 }),
        reuse: () => runtime.register(definition, { instanceId: 'widget-a' })
      })) { try { await run(); } catch (e) { failures[name] = e.message; } }
      const sandbox = document.createElement('div'); document.body.appendChild(sandbox);
      const other = RTGWorkspaceRuntime({ permission: () => true });
      for (const id of ['widget-x', 'widget-y']) other.register(definition, { instanceId: id });
      other.mount(sandbox);
      await contexts['widget-x'].intents.remember('travel', { participants: 4 });
      await contexts['widget-y'].intents.remember('travel', { participants: 2 });
      other.removeInstance('widget-x'); other.register(definition, { instanceId: 'widget-z' }); other.mount(sandbox);
      await contexts['widget-z'].intents.remember('travel', { participants: 6 });
      const retained = (await contexts['widget-y'].intents.resume('travel')).fields.participants;
      other.destroy(); sandbox.remove();
      return { retained, closed, again, failures, open: contexts['widget-a'].open('/apps/app.html', 'Test'),
        active: runtime.active(), state: runtime.stateEngine.get('workspace'), removed: runtime.stateEngine.get('module', 'widget-a'),
        sibling: contexts['widget-b'].state.get(), action: await runtime.execute('probe.open', {}, 'widget-b'),
        composition: composer.save(), fixed: runtime.removeInstance('widget-fixed'), standard: runtime.removeInstance('standard'), unmounted };
    });
    assert.equal(result.composition.order.includes('widget-a'), false);
    assert.equal(result.composition.active, 'widget-b');
    assert.equal(result.closed, true); assert.equal(result.again, false);
    assert.equal(result.fixed, false); assert.equal(result.standard, false);
    assert.deepEqual(Object.keys(result.failures).sort(), ['action', 'intent', 'request', 'reuse', 'state']);
    assert.equal(result.open, false); assert.equal(result.active, 'widget-b');
    assert.equal(result.state.active, 'widget-b'); assert.equal(result.state.layout['widget-a'], undefined);
    assert.deepEqual(result.removed, {}); assert.equal(result.sibling.step, 2);
    assert.equal(result.action, 'Rotterdam'); assert.deepEqual(result.unmounted, ['widget-a', 'widget-x', 'widget-y', 'widget-z']);
    assert.equal(result.retained, 2, 'een nieuw exemplaar mag de intentie van het resterende exemplaar niet overschrijven');
    assert.equal(await page.locator('[data-rtg-instance="widget-a"]').count(), 0);
    assert.equal(await page.locator('[data-rtg-instance="widget-b"] input').inputValue(), 'Rotterdam');
    assert.equal(await page.locator('[data-rtg-instance="widget-b"] h3').textContent(), 'Werkstuk 2');
    await page.evaluate(() => { composer.destroy(); runtime.destroy(); }); assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});
