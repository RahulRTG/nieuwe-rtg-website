/* Chromium-integratie van de echte runtime met een expliciet opt-in proefmodule.
   Dit kwalificeert de hostgrens, niet een domeinapp of leveranciersketen. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const h = require('./helper');
const pw = h.laadPlaywright();
test('twee native exemplaren hebben eigen DOM, invoer, acties, focus en intenties', { skip: h.geenBrowser(pw) }, async () => {
  const browser = await h.startBrowser(pw);
  try {
    const page = await browser.newPage(); const errors = []; h.letOpFouten(page, errors);
    // Een geïsoleerde origin maakt sessionStorage en IdentityRuntime werkelijk beschikbaar.
    await page.route('https://widget.test/**', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html><html lang="nl"><head><title>Widgetproef</title></head><body><main></main></body></html>' }));
    await page.goto('https://widget.test/');
    await page.evaluate(() => localStorage.setItem('rtg_member_token', 'isolated-test-member'));
    const files = ['../experience-intent', 'module-sdk', 'workspace-registries', 'workspace-session', 'workspace-intents',
      'workspace-context', 'workspace-navigation', 'workspace-state', 'workspace-policy', 'workspace-orchestrator',
      'workspace-broker', 'workspace-module-host', 'workspace-blueprints', 'workspace-assistant-manifest', 'workspace-runtime', 'workspace-continuity', 'workspace-recovery', 'workspace-composer'];
    for (const file of files) await page.addScriptTag({ path: path.join(__dirname, '../public/shared/interface', file + '.js') });
    await page.evaluate(() => {
      window.probes = {}; window.unmounted = [];
      window.runtime = RTGWorkspaceRuntime({ permission: () => true,
        deviceAllows: (surface, type) => type !== 'probe' || surface !== 'focus' });
      const def = RTGModuleSDK.define({ id: 'probe', name: 'Werkstuk', multipleInstances: true,
        actions: ['probe.open'], permissions: ['probe.read'], assistant: { actions: [{ id: 'probe.open', kind: 'open' }] }
      }, ctx => {
        probes[ctx.instanceId] = ctx;
        let input, output;
        return {
          mount(body) {
            input = document.createElement('input'); input.setAttribute('aria-label', 'Eigen invoer');
            const button = document.createElement('button'); button.textContent = 'Overnemen';
            output = document.createElement('output'); body.append(input, button, output);
          },
          actions: { 'probe.open': { permission: 'probe.read', run: () => { ctx.state.set({ text: input.value }); output.textContent = input.value; return input.value; } } },
          handle(target) { if (target.textContent !== 'Overnemen') return false; ctx.actions.run('probe.open', {}); return true; },
          onUnmount() { unmounted.push(ctx.instanceId); }
        };
      });
      runtime.register(def, { instanceId: 'widget-a' }); runtime.register(def, { instanceId: 'widget-b' });
      runtime.mount(document.querySelector('main')); runtime.setState('workspace', 'widget-a');
      document.querySelector('main').addEventListener('click', event => runtime.dispatch(event.target));
      const single = RTGModuleSDK.define({ id: 'single', name: 'Enkel' }, () => ({}));
      try { runtime.register(single, { instanceId: 'widget-unsafe' }); } catch (e) { window.rejected = e.message; }
    });
    const a = page.locator('[data-rtg-instance="widget-a"]'), b = page.locator('[data-rtg-instance="widget-b"]');
    await a.getByRole('textbox').fill('Amsterdam'); await b.getByRole('textbox').fill('Rotterdam');
    await b.getByRole('button', { name: 'Overnemen', exact: true }).click();
    await b.locator('output').filter({ hasText: 'Rotterdam' }).waitFor();
    assert.equal(await a.locator('output').textContent(), '');
    assert.equal(await a.getByRole('textbox').inputValue(), 'Amsterdam');
    assert.equal(await page.evaluate(() => runtime.active()), 'widget-b');
    await page.evaluate(() => {
      const editor = document.createElement('section'), rows = document.createElement('div');
      editor.id = 'editor'; editor.appendChild(rows); document.body.appendChild(editor);
      window.composer = RTGWorkspaceComposer({ runtime, root: document.body, bank: document.querySelector('main'),
        list: document.querySelector('main'), editor, editorList: rows, density: document.createElement('div') });
      editor.addEventListener('click', e => {
        const b = e.target.closest('[data-ss-module-id]');
        if (b) composer.hide(b.dataset.ssModuleId, b.dataset.ssAction === 'hide');
      });
      composer.draw('workspace', true);
    });
    const editor = page.locator('#editor');
    assert.equal(await a.isVisible(), true); assert.equal(await b.isVisible(), true);
    assert.equal(await a.getByRole('heading').textContent(), 'Werkstuk 1');
    assert.equal(await b.getByRole('heading').textContent(), 'Werkstuk 2');
    await editor.getByRole('button', { name: 'Werkstuk 2 verbergen', exact: true }).click();
    assert.equal(await a.isVisible(), true); assert.equal(await b.isVisible(), false);
    await editor.getByRole('button', { name: 'Werkstuk 2 toevoegen', exact: true }).click();
    await page.evaluate(() => composer.move('widget-b', -1));
    assert.deepEqual(await page.locator('main > [data-rtg-instance]').evaluateAll(xs => xs.map(x => x.dataset.rtgInstance)), ['widget-b', 'widget-a']);
    assert.equal(await b.getByRole('heading').textContent(), 'Werkstuk 2');
    assert.equal(await a.getByRole('textbox').inputValue(), 'Amsterdam');
    assert.equal(await b.getByRole('textbox').inputValue(), 'Rotterdam');
    await page.evaluate(() => { composer.destroy(); runtime.setActive('widget-b'); });
    const result = await page.evaluate(async () => {
      const ids = Array.from(document.querySelectorAll('[id]')).map(x => x.id);
      await probes['widget-a'].intents.remember('travel', { participants: 4 });
      await probes['widget-b'].intents.remember('travel', { participants: 2 });
      const before = await probes['widget-a'].intents.resume('travel');
      await probes['widget-b'].intents.forget('travel');
      const after = await probes['widget-a'].intents.resume('travel');
      let ambiguous; try { await runtime.execute('probe.open', {}); } catch (e) { ambiguous = e.message; }
      const targeted = await runtime.execute('probe.open', {}, 'widget-a');
      const denied = runtime.applyBlueprint({ workspace: 'Proef', layout: [{ module: 'widget-a', state: 'focus' }] });
      const layout = runtime.applyBlueprint({ workspace: 'Proef', layout: [{ module: 'widget-a', state: 'panel' }] });
      const isolatedLayout = runtime.orchestrator.layout();
      runtime.setHidden('widget-b', true);
      const blocked = runtime.assistantManifest().reason;
      const manifests = runtime.manifests().length;
      runtime.destroy();
      let lateState, lateRequest, lateIntent;
      try { probes['widget-a'].state.set({ text: 'te laat' }); } catch (e) { lateState = e.message; }
      try { await probes['widget-a'].request('/api/probe', {}); } catch (e) { lateRequest = e.message; }
      try { await probes['widget-a'].intents.remember('travel', { participants: 9 }); } catch (e) { lateIntent = e.message; }
      localStorage.removeItem('rtg_member_token');
      const guest = RTGWorkspaceRuntime({ permission: () => false });
      guest.register(RTGModuleSDK.define({ id: 'guest', name: 'Navigatie', actions: ['guest.open'] }, () => ({
        actions: { 'guest.open': { run: () => 'open' } }
      })));
      guest.mount(document.querySelector('main'));
      const guestAction = await guest.execute('guest.open', {});
      localStorage.setItem('rtg_member_token', 'other-test-member');
      let guestChanged; try { await guest.execute('guest.open', {}); } catch (e) { guestChanged = e.message; }
      guest.destroy();
      const remaining = document.querySelectorAll('[data-rtg-instance]').length;
      return { ids, before, after, ambiguous, targeted, blocked, rejected, manifests, unmounted, lateState, lateRequest, lateIntent, remaining, guestAction, guestChanged, denied, layout, isolatedLayout };
    });
    assert.equal(new Set(result.ids).size, result.ids.length, 'geen dubbele toegankelijkheidsids');
    assert.equal(result.before.fields.participants, 4); assert.equal(result.after.fields.participants, 4);
    assert.match(result.ambiguous, /Kies een widgetexemplaar/); assert.equal(result.targeted, 'Amsterdam');
    assert.equal(result.denied.ok, false); assert.equal(result.layout.ok, true);
    assert.equal(result.isolatedLayout['widget-a'].surface, 'panel');
    assert.equal(result.isolatedLayout['widget-b'].surface, 'inherit');
    assert.equal(result.blocked, 'inactive'); assert.match(result.rejected, /niet toe/);
    assert.equal(result.manifests, 1); assert.deepEqual(result.unmounted, ['widget-a', 'widget-b']);
    assert.match(result.lateState, /Onbekend module-statevak/); assert.match(result.lateRequest, /niet beschikbaar/);
    assert.match(result.lateIntent, /session-changed/);
    assert.equal(result.guestAction, 'open'); assert.match(result.guestChanged, /niet beschikbaar/);
    assert.equal(result.remaining, 0); assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});
