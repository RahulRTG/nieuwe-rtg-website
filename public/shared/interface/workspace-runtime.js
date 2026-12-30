/* De werkruimte-runtime: vereiste onderdelen en de registratie van modules. */
(function (w, d) {
  'use strict';
  var SDK = w.RTGModuleSDK, nummer = 0, rechtenGedeeld = null;
  if (!SDK || ['IdentityRuntime', 'SessionRuntime', 'WorkspaceRegistries', 'WorkspaceIntents', 'WorkspaceContext',
    'WorkspaceNavigation', 'WorkspaceState', 'WorkspacePolicy', 'WorkspaceOrchestrator', 'WorkspaceBroker',
    'WorkspaceModuleHost', 'WorkspaceBlueprints', 'WorkspaceAssistantManifest'].some(function (n) { return !w['RTG' + n]; })) return;
  w.RTGWorkspaceRuntime = function (opties) {
    var o = opties || {}, id = 'rtg-workspace-' + (++nummer), defs = Object.create(null), mounted = Object.create(null), retired = Object.create(null), ordinals = Object.create(null), counts = Object.create(null), sequence = 0, catalog = Object.create(null);
    var nonce = w.crypto && w.crypto.randomUUID ? w.crypto.randomUUID().replace(/-/g, '') : String(Date.now()) + String(Math.random()).slice(2);
    var surface = 'peek', actief = null, dood = false, registries = w.RTGWorkspaceRegistries();
    registries.registerWorldCatalog(w.RTGWorkspaceWorldCatalog || []);
    function fout(waar, error) { if (typeof o.error === 'function') o.error(waar, error); }
    var identity = w.RTGIdentityRuntime({ actor: o.actor }), session = w.RTGSessionRuntime({ identity: identity, deviceId: o.deviceId });
    var gestartIngelogd = identity.authenticated();
    var contextEngine = w.RTGWorkspaceContext();
    var navigation = w.RTGWorkspaceNavigation({ open: o.open });
    var rechten = null, serverRecht = function (p) { return !!rechten && rechten[p] === true; };
    var policy = w.RTGWorkspacePolicy({ actor: identity.actor(), permission: o.permission || serverRecht, tenantPolicy: o.tenantPolicy });
    var ready = Promise.resolve();
    if (!o.permission && identity.authenticated()) ready = Promise.resolve().then(function () {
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
      if (mid !== type && (!def.manifest.multipleInstances || !/^widget-[a-z0-9.-]{1,64}$/.test(mid)))
        throw new Error('Module staat dit widgetexemplaar niet toe.');
      if (retired[mid]) throw new Error('Gesloten widgetidentiteit kan niet opnieuw worden gebruikt.');
      if (defs[mid]) throw new Error('Dubbele module in workspace: ' + mid);
      var known = registries.get('module', type);
      if (known && known !== def.manifest) throw new Error('Afwijkende definitie voor ' + type);
      if (mid !== type && (Object.keys(defs).length >= 40 || Object.keys(defs).filter(function (iid) { return defs[iid].manifest.id === type; }).length >= 4))
        throw new Error('Maximaal vier werkstukken per app en veertig in de werkruimte.');
      var descriptor = beschrijf(mid);
      if (descriptor && (descriptor.type !== type || nativeKeys[descriptor.key])) throw new Error('Afwijkende of hergebruikte werkstukidentiteit.');
      if (descriptor) nativeKeys[descriptor.key] = mid;
      if (!known) registries.registerManifest(def.manifest); catalog[type] = def; defs[mid] = def;
      var label = descriptor ? descriptor.label : (counts[type] || 0) + 1;
      counts[type] = Math.max(counts[type] || 0, label); ordinals[mid] = { label: label, scope: descriptor ? descriptor.key : nonce + '-' + (++sequence) }; orchestrator.register(def.manifest, mid);
      state.registerModule(def.manifest, def.validators && def.validators.state, def.manifest.state.persistence, mid);
      var install = def.lifecycle && def.lifecycle.onInstall;
      if (!known && typeof install === 'function') try { install({ manifest: def.manifest }); } catch (e) { fout('onInstall:' + mid, e); }
      return def;
    }
    /* Alleen identiteit en appsoort reizen in de bestaande compositie mee.
       Het descriptor verleent geen rechten en bevat nooit formulierinhoud. */
    var nativeKeys = Object.create(null);
    function beschrijf(mid) {
      var m = typeof mid === 'string' && mid.length <= 71 && /^widget-([a-z][a-z0-9]*(?:[.-][a-z0-9]+)*)-([1-9][0-9]{0,5})-([a-f0-9]{32})$/.exec(mid);
      return m ? { type: m[1], label: Number(m[2]), key: m[3] } : null;
    }
    function toegelaten(def) {
      return !dood && (gestartIngelogd ? identity.sameSession() : !identity.authenticated()) && zichtbaar(def) &&
        (!o.moduleAllowed || o.moduleAllowed(def.manifest.id)) && (!o.deviceAllows || o.deviceAllows(surface, def.manifest.id));
    }
    function creation(type) {
      if (!identity.authenticated()) return { allowed: false, reason: 'Log in om werkstukken aan te maken en je indeling te bewaren.' };
      var def = catalog[type];
      if (!def || !def.manifest.multipleInstances || def.manifest.pinned || !toegelaten(def))
        return { allowed: false, reason: 'Deze app staat hier geen nieuw werkstuk toe.' };
      if (type.length > 24 || (counts[type] || 0) >= 999999 || !w.crypto || !w.crypto.randomUUID)
        return { allowed: false, reason: 'Een nieuwe werkstukidentiteit is hier niet beschikbaar.' };
      if (Object.keys(defs).length >= 40 || Object.keys(defs).filter(function (iid) { return defs[iid].manifest.id === type; }).length >= 4)
        return { allowed: false, reason: 'Maximaal vier werkstukken per app en veertig in de werkruimte. Sluit eerst een werkstuk.' };
      return { allowed: true, reason: '' };
    }
    function createInstance(type) {
      var check = creation(type); if (!check.allowed) return { ok: false, reason: check.reason };
      var mid = 'widget-' + type + '-' + ((counts[type] || 0) + 1) + '-' + w.crypto.randomUUID().replace(/-/g, '');
      registreer(catalog[type], { instanceId: mid }); return { ok: true, id: mid };
    }
    /* Een conflictvoorbeeld mag geen hosts aanmaken of lokale invoer sluiten. */
    function available(order) {
      var result = [], perType = Object.create(null), labels = Object.create(null), keys = Object.create(null);
      function add(mid, type, label) {
        if (result.length >= 40 || result.indexOf(mid) >= 0 || (perType[type] || 0) >= 4 || labels[type + ':' + label]) return;
        result.push(mid); perType[type] = (perType[type] || 0) + 1; labels[type + ':' + label] = true;
      }
      Object.keys(defs).forEach(function (mid) {
        if (mid === defs[mid].manifest.id && toegelaten(defs[mid])) add(mid, mid, ordinals[mid].label);
      });
      (Array.isArray(order) ? order : []).slice(0, 40).forEach(function (mid) {
        var descriptor = beschrijf(mid), def = defs[mid] || descriptor && catalog[descriptor.type];
        if (!def || retired[mid] || !toegelaten(def)) return;
        if (mid === def.manifest.id) return;
        if (!def.manifest.multipleInstances || def.manifest.pinned) {
          if (defs[mid]) add(mid, def.manifest.id, ordinals[mid].label); return;
        }
        if (descriptor && (descriptor.type !== def.manifest.id || keys[descriptor.key] ||
          (nativeKeys[descriptor.key] && nativeKeys[descriptor.key] !== mid))) return;
        if (!defs[mid] && !descriptor) return;
        add(mid, def.manifest.id, defs[mid] ? ordinals[mid].label : descriptor.label);
        if (descriptor && result.indexOf(mid) >= 0) keys[descriptor.key] = true;
      });
      return result;
    }
    function restore(order) {
      var ids = available(order);
      Object.keys(defs).forEach(function (mid) {
        if (mid !== defs[mid].manifest.id && ids.indexOf(mid) < 0) removeInstance(mid);
      });
      ids.forEach(function (mid) {
        if (!defs[mid]) { var descriptor = beschrijf(mid); registreer(catalog[descriptor.type], { instanceId: mid }); }
      });
      return ids;
    }
    /* De exemplaren van modules: aanvragen, monteren, stand toepassen en opruimen. */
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
        context: contextEngine.get, session: Object.freeze({ unchanged: unchanged }), intents: w.RTGWorkspaceIntents({ identity: { sameSession: unchanged, headers: identity.headers }, instanceId: defs[mid].manifest.multipleInstances ? 'widget-native-' + ordinals[mid].scope : undefined }),
        state: { get: vak.get, set: vak.set, snapshot: function () { return state.view(mid); } }, request: function (url, body, extra) { return !dood && defs[mid] ? aanvraag(url, body, extra) : Promise.reject(new Error('Workspace niet beschikbaar.')); },
        open: function (url, title) { if (dood || !defs[mid]) return false; return navigation.open(url, title, mid); },
        permission: function (p) { return policy.allowed(p, type); },
        setStatus: function (tekst, toon) { if (dood || !defs[mid]) return; status.textContent = String(tekst || ''); status.dataset.tone = toon || 'quiet'; },
        events: { publish: function (type, data) { return broker.publish(type, data, mid, false); },
          subscribe: function (type, fn) { return broker.subscribe(mid, type, fn, false); } },
        actions: { runBound: function (actionId, data, guard) { return broker.run(mid, actionId, data, null, guard); },
          run: function (actionId, data, target) { return broker.run(mid, actionId, data, target); } } };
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
    function instance(mid, preview) {
      var def = defs[mid];
      if (!def && preview && available([mid]).indexOf(mid) >= 0) {
        var descriptor = beschrijf(mid), manifest = descriptor && catalog[descriptor.type].manifest;
        if (manifest) return { id: mid, moduleId: manifest.id, manifest: manifest, title: manifest.title + ' ' + descriptor.label };
      }
      if (!def) return null;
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
    return { version: SDK.version, id: id, ready: ready, register: registreer, createInstance: createInstance, creation: creation, available: available, restore: restore, instance: instance, removeInstance: removeInstance, mount: mount, setState: setState, dispatch: dispatch,
      setActive: function (mid) { if (mounted[mid]) { actief = mid; setState(surface, mid); } return actief; },
      setHidden: function (mid, hidden) { if (mounted[mid]) { mounted[mid].setHidden(hidden); toepassen(orchestrator.layout()); } },
      ids: function () { return Object.keys(defs).filter(function (mid) { return zichtbaar(defs[mid]); }); },
      manifests: function () { return Object.keys(catalog).map(function (mid) { return catalog[mid].manifest; }).filter(function (m, i, all) { return all.indexOf(m) === i; }); },
      active: function () { return actief; }, state: function () { return surface; }, stateEngine: state,
      registries: registries, orchestrator: orchestrator, contextEngine: contextEngine, navigation: navigation, blueprints: blueprints,
      assistantManifest: assistant.read, applyBlueprint: blueprints.apply,
      publish: function (type, data) { return broker.publish(type, data, 'workspace', true); },
      execute: function (actionId, data, target) { return broker.run(null, actionId, data, target); }, destroy: destroy };
  };
})(window, document);
