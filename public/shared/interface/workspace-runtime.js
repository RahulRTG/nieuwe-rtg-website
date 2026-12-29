(function (w, d) {
  'use strict';
  var SDK = w.RTGModuleSDK, nummer = 0, rechtenGedeeld = null;
  if (!SDK || ['IdentityRuntime', 'SessionRuntime', 'WorkspaceRegistries', 'WorkspaceIntents', 'WorkspaceContext',
    'WorkspaceNavigation', 'WorkspaceState', 'WorkspacePolicy', 'WorkspaceOrchestrator', 'WorkspaceBroker',
    'WorkspaceModuleHost', 'WorkspaceBlueprints', 'WorkspaceAssistantManifest'].some(function (n) { return !w['RTG' + n]; })) return;
  w.RTGWorkspaceRuntime = function (opties) {
    var o = opties || {}, id = 'rtg-workspace-' + (++nummer), defs = Object.create(null), mounted = Object.create(null), retired = Object.create(null), ordinals = Object.create(null), counts = Object.create(null), sequence = 0;
    var surface = 'peek', actief = null, dood = false, registries = w.RTGWorkspaceRegistries();
    registries.registerWorldCatalog(w.RTGWorkspaceWorldCatalog || []);
    function fout(waar, error) { if (typeof o.error === 'function') o.error(waar, error); }
    var identity = w.RTGIdentityRuntime({ actor: o.actor }), session = w.RTGSessionRuntime({ identity: identity, deviceId: o.deviceId });
    var gestartIngelogd = identity.authenticated();
    var contextEngine = w.RTGWorkspaceContext();
    var navigation = w.RTGWorkspaceNavigation({ open: o.open });
    var rechten = null, serverRecht = function (p) { return !!rechten && rechten[p] === true; };
    var policy = w.RTGWorkspacePolicy({ actor: identity.actor(), permission: o.permission || serverRecht, tenantPolicy: o.tenantPolicy });
    if (!o.permission && identity.authenticated()) Promise.resolve().then(function () {
      var r = '/api/ik/workspace/rechten'; if (typeof o.request === 'function') return aanvraag(r, {});
      return rechtenGedeeld || (rechtenGedeeld = aanvraag(r, {}).catch(function (e) { rechtenGedeeld = null; throw e; }));
    }).then(function (j) { rechten = j && j.bron === 'server' && j.rechten ? j.rechten : {}; if (!dood && o.onRechten) o.onRechten(); })
      .catch(function (e) { rechten = {}; fout('rechten', e); });
    var state = w.RTGWorkspaceState({ workspaceId: o.workspaceId, global: o.globalState, user: o.userState,
      session: Object.assign(session.snapshot(), o.sessionState || {}), workspace: o.workspaceState,
      persist: o.persistModuleState, onChange: o.onStateChange });
    session.subscribe(function (s) { state.hostSet('session', s, 'connection-change'); });
    var orchestrator = w.RTGWorkspaceOrchestrator({ error: fout, apply: function (layout, changes, event) {
      toepassen(layout); state.hostSet('workspace', { layout: layout }, 'orchestration');
      if (typeof o.onOrchestrate === 'function') o.onOrchestrate(layout, changes, event);
    } });
    var broker = w.RTGWorkspaceBroker({ definition: function (mid) { return defs[mid]; }, registries: registries,
      policy: policy, unchanged: function () { return gestartIngelogd ? identity.sameSession() : !identity.authenticated(); }, workspaceId: o.workspaceId, confirm: o.confirm, audit: function (entry) {
        if (typeof o.audit === 'function') return o.audit(entry);
        aanvraag('/api/ik/workspace/audit/noteer', entry).catch(function () {});
      }, error: fout,
      observe: function (event) { orchestrator.handle(event); } });
    var assistant = w.RTGWorkspaceAssistantManifest({ registries: registries, identity: identity, policy: policy,
      active: function () { return mounted[actief] && !mounted[actief].root.hidden ? actief : null; }, module: function (iid) { return defs[iid] && defs[iid].manifest.id; }, surface: function () { return surface; }, edge: function () {
        var b = w.RTGEdgeBlikveld; return b && typeof b.lees === 'function' ? b.lees() : null;
      } });
    var blueprints = w.RTGWorkspaceBlueprints({ manifest: function (mid) { return defs[mid] && defs[mid].manifest; },
      permission: function (p, iid) { return policy.allowed(p, defs[iid].manifest.id); },
      moduleAllowed: function (iid) { return !o.moduleAllowed || o.moduleAllowed(defs[iid].manifest.id); },
      deviceAllows: function (surface, iid) { return !o.deviceAllows || o.deviceAllows(surface, defs[iid].manifest.id); },
      apply: function (plan, reason) { orchestrator.apply(plan, reason); } });
    function zichtbaar(def) { return def.manifest.permissions.every(function (p) { return policy.allowed(p, def.manifest.id); }); }
    function registreer(def, options) {
      if (dood || !def || !def.manifest) throw new TypeError('Ongeldige moduledefinitie.');
      var type = def.manifest.id, mid = options && options.instanceId || type;
      if (mid !== type && (!def.manifest.multipleInstances || !/^widget-[a-z0-9-]{1,64}$/.test(mid)))
        throw new Error('Module staat dit widgetexemplaar niet toe.');
      if (retired[mid]) throw new Error('Gesloten widgetidentiteit kan niet opnieuw worden gebruikt.');
      if (defs[mid]) throw new Error('Dubbele module in workspace: ' + mid);
      var known = registries.get('module', type);
      if (known && known !== def.manifest) throw new Error('Afwijkende definitie voor ' + type);
      if (!known) registries.registerManifest(def.manifest); defs[mid] = def;
      counts[type] = (counts[type] || 0) + 1; ordinals[mid] = { label: counts[type], scope: ++sequence }; orchestrator.register(def.manifest, mid);
      state.registerModule(def.manifest, def.validators && def.validators.state, def.manifest.state.persistence, mid);
      var install = def.lifecycle && def.lifecycle.onInstall;
      if (!known && typeof install === 'function') try { install({ manifest: def.manifest }); } catch (e) { fout('onInstall:' + mid, e); }
      return def;
    }
    function aanvraag(url, body, extra) {
      if (dood) return Promise.reject(new Error('Workspace niet beschikbaar.'));
      if (typeof o.request === 'function') return o.request(url, body, extra);
      if (!/^\/api\//.test(String(url || ''))) return Promise.reject(new Error('Een module mag alleen RTG-API-paden opvragen.'));
      if (!identity.authenticated()) return Promise.reject(new Error('signed-out'));
      return w.fetch(url, { method: 'POST', credentials: 'same-origin', signal: extra && extra.signal,
        headers: Object.assign({ 'Content-Type': 'application/json' }, identity.headers()), body: JSON.stringify(body || {}) }).then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (j) {
          if (!r.ok) { var error = new Error(j.error || 'request-failed'); error.status = r.status; throw error; } return j;
        });
      });
    }
    function contextVoor(mid, status) {
      function unchanged() { return !dood && !!defs[mid] && identity.sameSession(); }
      var type = defs[mid].manifest.id, vak = state.module(mid), ctx = { id: type, instanceId: mid, manifest: defs[mid].manifest, services: o.services || {},
        context: contextEngine.get, session: Object.freeze({ unchanged: unchanged }), intents: w.RTGWorkspaceIntents({ identity: { sameSession: unchanged, headers: identity.headers }, instanceId: defs[mid].manifest.multipleInstances ? id.replace('rtg-workspace', 'widget-native') + '-' + ordinals[mid].scope : undefined }),
        state: { get: vak.get, set: vak.set, snapshot: function () { return state.view(mid); } }, request: function (url, body, extra) { return !dood && defs[mid] ? aanvraag(url, body, extra) : Promise.reject(new Error('Workspace niet beschikbaar.')); },
        open: function (url, title) { if (dood || !defs[mid]) return false; return navigation.open(url, title, mid); },
        permission: function (p) { return policy.allowed(p, type); },
        setStatus: function (tekst, toon) { if (dood || !defs[mid]) return; status.textContent = String(tekst || ''); status.dataset.tone = toon || 'quiet'; },
        events: { publish: function (type, data) { return broker.publish(type, data, mid, false); },
          subscribe: function (type, fn) { return broker.subscribe(mid, type, fn, false); } },
        actions: { run: function (actionId, data, target) { return broker.run(mid, actionId, data, target); } } };
      return Object.freeze(ctx);
    }
    function frame(def, mid) {
      var item = w.RTGWorkspaceModuleHost({ runtimeId: id, definition: def, instanceId: mid, context: function (status) { return contextVoor(mid, status); },
        registerAction: broker.registerAction, subscribe: function (owner, type, fn) { return broker.subscribe(owner, type, fn, false); },
        error: fout });
      mounted[mid] = item; return item;
    }
    function vormVoor(m, gewenste) {
      if (m.states.indexOf(gewenste) >= 0 && m.surfaces[gewenste]) return gewenste;
      for (var i = SDK.states.indexOf(gewenste); i >= 0; i--) if (m.states.indexOf(SDK.states[i]) >= 0 && m.surfaces[SDK.states[i]]) return SDK.states[i];
      return m.states.filter(function (s) { return m.surfaces[s]; })[0];
    }
    function toepassen(layout) {
      Object.keys(mounted).forEach(function (mid) { var directive = layout[mid] || { surface: 'inherit' };
        var gewenst = SDK.states.indexOf(directive.surface) >= 0 ? directive.surface : surface;
        mounted[mid].render(vormVoor(defs[mid].manifest, gewenst), directive, mid === actief); });
    }
    function instance(mid) {
      var def = defs[mid]; if (!def) return null;
      var m = def.manifest;
      return { id: mid, moduleId: m.id, manifest: m,
        title: m.title + (counts[m.id] > 1 ? ' ' + ordinals[mid].label : '') };
    }
    function mount(container, order) {
      if (dood) return [];
      var ids = Array.isArray(order) ? order.slice() : [];
      Object.keys(defs).sort(function (a, b) { return defs[a].manifest.priority - defs[b].manifest.priority; }).forEach(function (mid) { if (ids.indexOf(mid) < 0) ids.push(mid); });
      ids.forEach(function (mid) { var def = defs[mid]; if (!def || !zichtbaar(def)) return; var item = mounted[mid] || frame(def, mid); item.setTitle(instance(mid).title); container.appendChild(item.root); });
      toepassen(orchestrator.layout()); return ids.filter(function (mid) { return mounted[mid]; });
    }
    function setState(next, activeId) {
      if (SDK.states.indexOf(next) < 0) return false; surface = next; if (activeId && mounted[activeId]) actief = activeId;
      state.hostSet('workspace', { surface: surface, active: actief }, 'surface-change'); toepassen(orchestrator.layout());
      broker.publish('workspace.state.changed', { state: surface, active: actief }, 'workspace', true); return true;
    }
    function dispatch(target) {
      var root = target && target.closest && target.closest('[data-rtg-module]'); if (!root) return false;
      var mid = root.dataset.rtgInstance || root.dataset.rtgModule, item = mounted[mid]; if (!item) return false;
      /* Handel af voordat render() de surface en daarmee target vervangt. */
      var verwerkt = item.handle(target);
      if (verwerkt) { actief = mid; toepassen(orchestrator.layout()); }
      return verwerkt;
    }
    function removeInstance(mid) {
      var def = defs[mid], item = mounted[mid];
      if (dood || (gestartIngelogd ? !identity.sameSession() : identity.authenticated()) || !def || !def.manifest.multipleInstances || mid === def.manifest.id || def.manifest.pinned) return false;
      retired[mid] = true; delete defs[mid]; delete mounted[mid];
      broker.removeInstance(mid); orchestrator.unregister(mid); state.unregisterModule(mid);
      if (item) { item.destroy(); item.root.remove(); }
      if (actief === mid) actief = Object.keys(mounted).find(function (iid) { return !mounted[iid].root.hidden; }) || null;
      state.hostSet('workspace', { active: actief, layout: orchestrator.layout() }, 'instance-removed');
      toepassen(orchestrator.layout()); return true;
    }
    function destroy() {
      dood = true; Object.keys(mounted).forEach(function (mid) { mounted[mid].destroy(); mounted[mid].root.remove(); });
      broker.destroy(); orchestrator.destroy(); navigation.destroy(); session.destroy(); state.destroy();
      defs = Object.create(null); mounted = Object.create(null);
    }
    return { version: SDK.version, id: id, register: registreer, instance: instance, removeInstance: removeInstance, mount: mount, setState: setState, dispatch: dispatch,
      setActive: function (mid) { if (mounted[mid]) { actief = mid; setState(surface, mid); } return actief; },
      setHidden: function (mid, hidden) { if (mounted[mid]) { mounted[mid].setHidden(hidden); toepassen(orchestrator.layout()); } },
      ids: function () { return Object.keys(defs).filter(function (mid) { return zichtbaar(defs[mid]); }); },
      manifests: function () { return Object.keys(defs).map(function (mid) { return defs[mid].manifest; }).filter(function (m, i, all) { return all.indexOf(m) === i; }); },
      active: function () { return actief; }, state: function () { return surface; }, stateEngine: state,
      registries: registries, orchestrator: orchestrator, contextEngine: contextEngine, navigation: navigation, blueprints: blueprints,
      assistantManifest: assistant.read, applyBlueprint: blueprints.apply,
      publish: function (type, data) { return broker.publish(type, data, 'workspace', true); },
      execute: function (actionId, data, target) { return broker.run(null, actionId, data, target); }, destroy: destroy };
  };
})(window, document);
