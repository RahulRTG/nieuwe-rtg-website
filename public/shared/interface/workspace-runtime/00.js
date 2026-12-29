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
