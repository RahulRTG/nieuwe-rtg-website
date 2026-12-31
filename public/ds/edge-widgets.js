/* Luie aansluiting op de bestaande widgetbron en Action Broker. Geen eigen
   endpoints, taakmutaties of tweede widgetregister. */
(function (w, d) {
  'use strict';
  var R = w.RTGDs, belofte, runtime, eigenRuntime = false, generatie = 0;
  if (!R) return;
  function script(pad, naam) {
    if (w[naam]) return Promise.resolve();
    return new Promise(function (ok, nee) {
      var bestaand = Array.prototype.find.call(d.scripts, function (s) { return s.getAttribute('src') === pad; });
      if (bestaand) {
        bestaand.addEventListener('load', function () { w[naam] ? ok() : nee(new Error('widget-module-ontbreekt')); }, { once: true });
        bestaand.addEventListener('error', nee, { once: true }); return;
      }
      var s = document.createElement('script');
      s.addEventListener('load', function () { w[naam] ? ok() : nee(new Error('widget-module-ontbreekt')); }, { once: true });
      s.addEventListener('error', function () { s.remove(); nee(new Error('widget-module-onbereikbaar')); }, { once: true });
      s.src = pad; s.async = false; document.head.appendChild(s);
    });
  }
  R.edgeWidgets = {
    laad: function () {
      if (belofte) return belofte;
      var versie = generatie;
      belofte = Promise.resolve().then(function () {
        return script('/shared/rtg-edge-icons.js', 'RTGEdgeIcons');
      });
      belofte = belofte.then(function () { return script('/shared/interface/module-sdk.js', 'RTGModuleSDK'); });
      belofte = belofte.then(function () { return script('/shared/interface/workspace-world-catalog.js', 'RTGWorkspaceWorldCatalog'); });
      belofte = belofte.then(function () { return script('/shared/interface/workspace-registries.js', 'RTGWorkspaceRegistries'); });
      belofte = belofte.then(function () { return script('/shared/interface/workspace-session.js', 'RTGIdentityRuntime'); });
      belofte = belofte.then(function () { return script('/shared/interface/workspace-intents.js', 'RTGWorkspaceIntents'); });
      belofte = belofte.then(function () { return script('/shared/interface/workspace-policy.js', 'RTGWorkspacePolicy'); });
      belofte = belofte.then(function () { return script('/shared/interface/workspace-assistant-manifest.js', 'RTGWorkspaceAssistantManifest'); });
      belofte = belofte.then(function () { return script('/shared/interface/workspace-context.js', 'RTGWorkspaceContext'); });
      belofte = belofte.then(function () { return script('/shared/interface/workspace-navigation.js', 'RTGWorkspaceNavigation'); });
      belofte = belofte.then(function () { return script('/shared/interface/workspace-state.js', 'RTGWorkspaceState'); });
      belofte = belofte.then(function () { return script('/shared/interface/workspace-orchestrator.js', 'RTGWorkspaceOrchestrator'); });
      belofte = belofte.then(function () { return script('/shared/interface/workspace-blueprints.js', 'RTGWorkspaceBlueprints'); });
      belofte = belofte.then(function () { return script('/shared/interface/workspace-broker.js', 'RTGWorkspaceBroker'); });
      belofte = belofte.then(function () { return script('/shared/interface/workspace-module-host.js', 'RTGWorkspaceModuleHost'); });
      belofte = belofte.then(function () { return script('/shared/interface/workspace-runtime.js', 'RTGWorkspaceRuntime'); });
      belofte = belofte.then(function () { return script('/shared/interface/world-desktop-copy.js', 'RTGDesktopUI'); });
      belofte = belofte.then(function () { return script('/shared/interface/world-widget-copy.js', 'RTGWidgetCopy'); });
      belofte = belofte.then(function () { return script('/shared/interface/world-widget-data.js', 'RTGWidgetData'); });
      belofte = belofte.then(function () { return script('/shared/interface/world-widget-surfaces.js', 'RTGWidgetSurfaces'); });
      belofte = belofte.then(function () { return script('/shared/interface/world-widget-owner.js', 'RTGWidgetOwner'); });
      belofte = belofte.then(function () { return script('/shared/interface/world-widget-live.js', 'RTGWidgetLive'); });
      belofte = belofte.then(function () { return script('/shared/spraak.js', 'Spraak'); }).then(function () {
        return R.edgeCatalogus();
      }).then(function (catalogus) {
        if (versie !== generatie) throw new Error('sessie-veranderd');
        /* Foundation gebruikt uitsluitend haar bestaande profielservice,
           ook zonder desktophost; geen ledengegevens in een gezinswerkruimte. */
        var foundation = d.body.dataset.rtgWorld === 'foundation';
        var bestaand = w.RTGDesktopHome && w.RTGDesktopHome.current;
        var apps = catalogus.apps.filter(function (a) { if (!w.RTGWidgetData.supports(a.id)) return w.RTGWidgetOwner.supports(a) && (!foundation || a.worlds.indexOf('foundation') >= 0); return (foundation ? !!w.Sessie && w.RTGWidgetData.sourceKind(a.id) === 'family' : w.RTGWidgetData.sourceKind(a.id) !== 'family') && w.RTGWidgetData.supports(a.id) && w.RTGWidgetData.previewAvailable(a.id); });
        eigenRuntime = !bestaand;
        runtime = bestaand ? bestaand.runtime : w.RTGWorkspaceRuntime({ workspaceId: 'edge-widgets',
          request: foundation ? function () { return Promise.reject(new Error('signed-out')); } : undefined,
          services: {familyRequest:w.RTGWidgetData.familyRequest} });
        if (eigenRuntime) {
        runtime.register(w.RTGWidgetData.definition());
        var host = d.createElement('div'); host.hidden = true;
        runtime.mount(host); runtime.setHidden('desktop.widgets', true);
        }
        var eigenaar = runtime;
        return { apps: apps, run: function (actie, data) {
          if (versie !== generatie) return Promise.reject(new Error('sessie-veranderd'));
          return eigenaar.execute(actie, data);
        } };
      }).catch(function (e) { if (versie === generatie) belofte = null; throw e; });
      return belofte;
    },
    wis: function () { generatie++; if (runtime && eigenRuntime) runtime.destroy(); runtime = null; belofte = null; }
  };
}(window, document));
