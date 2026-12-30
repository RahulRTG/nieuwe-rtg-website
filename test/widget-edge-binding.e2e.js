/* Real Edge register, Blikveld, runtime and Rahul projection; probe module. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const path = require('node:path'), h = require('./helper'), pw = h.laadPlaywright();
const menscontext = require('../server/kern/stuur/menscontext');
test('Edge en Rahul volgen één native werkstuk, ook bij late bevestiging en verbergen',
  { skip: h.geenBrowser(pw) }, async () => {
    const browser = await h.startBrowser(pw);
    try {
      const page = await browser.newPage(), errors = h.letOpFouten(page, []);
      await page.route('https://widget.test/**', route => route.fulfill({ contentType: 'text/html', body:
        '<!doctype html><html lang="nl"><head><title>Werkstukproef</title></head><body><main id="rtgCommand"></main></body></html>' }));
      await page.goto('https://widget.test/');
      await page.evaluate(() => localStorage.setItem('rtg_member_token', 'probe-owner'));
      for (const file of ['adaptief', 'objectverwijzing', 'adaptief/grammatica', 'adaptief/vorm', 'adaptief/register',
        'edge/actiestaat', 'edge/blikveld-hoofdactie', 'edge/blikveld', 'edge/rahulzicht',
        ...['module-sdk', 'workspace-registries', 'workspace-session', 'workspace-intents', 'workspace-context',
          'workspace-navigation', 'workspace-state', 'workspace-policy', 'workspace-orchestrator', 'workspace-broker',
          'workspace-module-host', 'workspace-blueprints', 'workspace-assistant-manifest', 'workspace-runtime',
          'modules/travel-edge'].map(x => 'interface/' + x)])
        await page.addScriptTag({ path: path.join(__dirname, '../public/shared', file + '.js') });
      await page.evaluate(() => {
        window.adapters = {}; window.values = {}; window.phases = {}; window.sent = []; window.confirmations = [];
        window.runtime = RTGWorkspaceRuntime({ permission: () => true, audit() {}, confirm: () => new Promise(resolve => confirmations.push(resolve)) });
        const def = RTGModuleSDK.define({ id: 'travel', name: 'Travel proef', multipleInstances: true,
          permissions: ['travel.read'], actions: ['travel.open', 'travel.request.review', 'travel.request.submit'],
          assistant: { actions: [{ id: 'travel.open', kind: 'open' }, { id: 'travel.request.review', kind: 'propose' }] } }, ctx => {
          const iid = ctx.instanceId; values[iid] = { participants: 2, note: 'Privé ' + iid };
          const edge = RTGTravelEdge({ instanceId: iid, run: ctx.actions.runBound,
            actionPayload: () => values[iid], flowPayload: () => ({}),
            state: () => ({ trip: { id: 'offer-' + iid, titel: 'Reis' }, phase: phases[iid] || 'editing' }) });
          adapters[iid] = edge;
          return { render: (s, m) => edge.sync(m.active, s), onDeactivate: edge.clear, destroy: edge.destroy,
            actions: { 'travel.open': { run: () => iid }, 'travel.request.review': { run: () => iid },
              'travel.request.submit': { confirm: 'Versturen?', run: payload => { sent.push({ iid, payload }); return iid; } } } };
        });
        runtime.register(def, { instanceId: 'widget-a' }); runtime.register(def, { instanceId: 'widget-b' });
        const root = document.getElementById('rtgCommand'); root.__rtgSecondScreen = { runtime };
        runtime.mount(root); runtime.setState('workspace', 'widget-a');
      });
      const first = await page.evaluate(() => RTGEdgeRahulzicht.lees(window).context);
      assert.equal(first.werkruimte.module, 'travel'); assert.equal(first.werkruimte.instanceId, 'widget-a');
      assert.equal(first.assistent.instanceId, 'widget-a');
      assert.doesNotMatch(JSON.stringify(first), /Privé|participants|note/);
      assert.equal(menscontext.saneer(first).context.presentatie.werkruimte.instanceId, 'widget-a');
      const bound = await page.evaluate(async () => {
        const stale = RTGAdaptief.capability('travel.request.review').doe;
        // Invoke the domain callback: Edge's heavy-action layer is separately tested.
        phases['widget-a'] = 'review'; adapters['widget-a'].sync(true, 'workspace');
        window.pending = RTGAdaptief.capability('travel.request.submit').doe();
        const binding = RTGAdaptief.binding('travel.request.review');
        runtime.setActive('widget-b'); adapters['widget-a'].clear();
        const context = RTGAdaptief.context(); const staleResult = await stale();
        confirmations.shift()(true); const result = await pending;
        return { context, staleResult, result, binding: binding.geldig(), sent,
          current: await RTGAdaptief.capability('travel.request.review').doe(), rahul: RTGEdgeRahulzicht.lees(window).context };
      });
      assert.equal(bound.context.instanceId, 'widget-b'); assert.equal(bound.staleResult, false);
      assert.equal(bound.result, false); assert.equal(bound.binding, false); assert.deepEqual(bound.sent, []);
      assert.equal(bound.current, 'widget-b'); assert.equal(bound.rahul.assistent.instanceId, 'widget-b');
      const edited = await page.evaluate(async () => {
        phases['widget-b'] = 'review'; adapters['widget-b'].sync(true, 'workspace');
        const p = RTGAdaptief.capability('travel.request.submit').doe();
        values['widget-b'].participants = 7; confirmations.shift()(true);
        return { result: await p, sent };
      });
      assert.equal(edited.result, false); assert.deepEqual(edited.sent, []);
      const lifecycle = await page.evaluate(async () => {
        runtime.removeInstance('widget-a'); const kept = RTGAdaptief.context().instanceId;
        runtime.setHidden('widget-b', true);
        const hidden = RTGAdaptief.context(), rahulHidden = RTGEdgeRahulzicht.lees(window).context;
        runtime.setHidden('widget-b', false); runtime.setActive('widget-b');
        const p = RTGAdaptief.capability('travel.request.submit').doe(); confirmations.shift()(true);
        const submitted = await p;
        runtime.removeInstance('widget-b'); adapters['widget-b'].sync(true, 'workspace');
        return { kept, hidden, rahulHidden, submitted, sent, closed: RTGAdaptief.context() };
      });
      assert.equal(lifecycle.kept, 'widget-b'); assert.equal(lifecycle.hidden.bron, '');
      assert.equal(lifecycle.rahulHidden.assistent, undefined); assert.equal(lifecycle.submitted, 'widget-b');
      assert.equal(lifecycle.sent.length, 1); assert.equal(lifecycle.sent[0].iid, 'widget-b');
      assert.equal(lifecycle.closed.bron, '');
      const changed = await page.evaluate(() => {
        RTGAdaptief.declareer({ id: 'probe.read', naam: 'Lees', telefoon: ['balk'], tablet: ['balk'], bureau: ['werkbalk'], doe: () => true });
        RTGAdaptief.context({ bron: 'workspace.probe', titel: 'Zelfde object', instanceId: 'widget-a', acties: ['probe.read'] });
        const binding = RTGAdaptief.binding('probe.read');
        RTGAdaptief.context({ bron: 'workspace.probe', titel: 'Zelfde object', instanceId: 'widget-b', acties: ['probe.read'] });
        return binding.geldig();
      });
      assert.equal(changed, false, 'alleen exemplaarwissel moet de oude Edge-binding ongeldig maken');
      await page.evaluate(() => runtime.destroy()); assert.deepEqual(errors, []);
    } finally { await browser.close(); }
  });
