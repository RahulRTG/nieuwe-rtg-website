/* Persoonlijke compositie van Adaptive Workspace. Deze laag kent uitsluitend
   ids, volgorde, zichtbaarheid en dichtheid; de modules en hun data niet. */
(function (w) {
  'use strict';
  w.RTGWorkspaceComposer = function (opties) {
    var o = opties || {}, runtime = o.runtime, state = 'peek', editing = false;
    var continuity, layout, syncBegonnen = false;
    var templateSection = document.createElement('section'); templateSection.className = 'rtg-ss-templates'; templateSection.hidden = true;
    var templateTitle = document.createElement('h4'); templateTitle.textContent = 'Kies een indeling'; templateSection.appendChild(templateTitle);
    var templateHelp = document.createElement('p'); templateHelp.className = 'rtg-ss-quiet';
    templateHelp.textContent = 'Een indeling ordent alleen functies waarvoor u al toegang heeft.'; templateSection.appendChild(templateHelp);
    var templateList = document.createElement('div'); templateList.className = 'rtg-ss-template-list'; templateSection.appendChild(templateList);
    o.editor.insertBefore(templateSection, o.editorList);
    var host = o.list.parentNode || o.bank;
    var recovery = w.RTGWorkspaceRecovery({ host: host, list: o.list, runtime: runtime,
      continuity: function () { return continuity; } });
    continuity = w.RTGWorkspaceContinuity({ ready: runtime.ready, available: runtime.available, onChange: function (x) {
      if (!x) return; if (runtime.restore) x.order = runtime.restore(x.order); layout = x; draw(state, editing); if (o.onChange) o.onChange(x);
    }, onConflict: recovery.conflict, onSyncError: recovery.syncError });
    layout = continuity.load(runtime.ids());
    if (!layout.updatedAt) runtime.ids().forEach(function (id) {
      var item = instance(id);
      if (item && item.manifest.defaultHidden && layout.hidden.indexOf(id) < 0) layout.hidden.push(id);
    });
    function save() {
      layout.active = runtime.active(); layout = continuity.save(layout);
      o.root.dataset.rtgDensity = layout.density; return layout;
    }
    /* VASTE MODULES STAAN VOORAAN EN BLIJVEN STAAN. Het manifest zegt `pinned`
       (module-sdk.js); de werelden zijn er een, want op een telefoon is deze
       ruimte de bank en de bank draagt de werelden bovenaan (WERELD.md). Een
       opgeslagen indeling van voor deze regel kan ze ergens anders of verborgen
       hebben; dat wordt hier stil rechtgezet, want een lid dat de werelden kwijt
       is heeft geen knop om ze terug te halen. */
    function instance(id) {
      if (runtime.instance) return runtime.instance(id);
      var m = runtime.manifests().find(function (x) { return x.id === id; });
      return m ? { manifest: m, title: m.title } : null;
    }
    function vast(id) { var item = instance(id); return !!(item && item.manifest.pinned); }
    function vastVooraan(order) {
      var voor = order.filter(vast), rest = order.filter(function (id) { return !vast(id); });
      return voor.concat(rest);
    }
    function draw(nextState, isEditing) {
      var focusedTemplate = document.activeElement && document.activeElement.dataset.ssTemplateId;
      state = nextState || state; editing = isEditing === true;
      o.list.textContent = ''; o.editorList.textContent = ''; templateList.textContent = '';
      layout.hidden = layout.hidden.filter(function (id) { return !vast(id); });
      layout.order = runtime.mount(o.list, vastVooraan(layout.order));
      layout.order.forEach(function (id) {
        var hidden = layout.hidden.indexOf(id) >= 0; runtime.setHidden(id, hidden);
        var item = instance(id); if (!item) return; var m = item.manifest;
        if (m.pinned) {
          /* Geen grijze knop zonder uitleg (GRAMMATICA.md): de rij zegt waarom
             hier niets te kiezen valt. */
          var vastRij = document.createElement('p'); vastRij.className = 'rtg-ss-vast';
          vastRij.textContent = item.title + ' staat vast: de werelden horen bovenaan de bank.';
          o.editorList.appendChild(vastRij); return;
        }
        var b = document.createElement('button'); b.type = 'button';
        b.textContent = item.title + (hidden ? ' toevoegen' : ' verbergen');
        b.dataset.ssAction = hidden ? 'show' : 'hide'; b.dataset.ssModuleId = id;
        o.editorList.appendChild(b);
        if (m.multipleInstances && id !== m.id) {
          var close = document.createElement('button'); close.type = 'button';
          close.textContent = item.title + ' sluiten'; close.dataset.widgetClose = id; o.editorList.appendChild(close);
        }
      });
      creationButtons();
      o.bank.toggleAttribute('data-ss-editing', editing); o.editor.hidden = !editing;
      if (runtime.blueprints && typeof runtime.blueprints.templates === 'function') {
        var templates = runtime.blueprints.templates().filter(function (x) { return x.available; });
        templates.forEach(function (x) {
          var b = document.createElement('button'); b.type = 'button'; b.dataset.ssAction = 'template';
          b.dataset.ssTemplateId = x.id; b.setAttribute('aria-label', 'Gebruik indeling ' + x.label);
          var strong = document.createElement('strong'); strong.textContent = x.label; b.appendChild(strong);
          var span = document.createElement('span'); span.textContent = x.description; b.appendChild(span);
          templateList.appendChild(b);
          if (editing && focusedTemplate === x.id) b.focus();
        });
        templateSection.hidden = templates.length === 0;
      }
      o.root.dataset.rtgDensity = layout.density; runtime.setState(state, layout.active);
      o.density.querySelectorAll('button').forEach(function (b) {
        b.setAttribute('aria-pressed', b.dataset.ssAction === 'density-' + layout.density ? 'true' : 'false');
      });
    }
/* Werkplekken samenstellen: aanmaken, verplaatsen, sluiten en sjablonen toepassen. */
    function creationButtons() {
      if (!runtime.creation) return;
      runtime.manifests().filter(function (m) { return m.multipleInstances && !m.pinned; }).forEach(function (m) {
        var check = runtime.creation(m.id), b = document.createElement('button'); b.type = 'button';
        b.textContent = m.title + ' nieuw werkstuk'; b.dataset.widgetCreate = m.id; b.disabled = !check.allowed;
        o.editorList.appendChild(b);
        var help = document.createElement('p'); help.className = 'rtg-ss-quiet';
        help.textContent = check.allowed ? 'Een nieuw werkstuk begint leeg. Bewaar inhoud in de app.' : check.reason;
        o.editorList.appendChild(help);
      });
    }
    function createWork(type) {
      var result = runtime.createInstance(type); if (!result.ok) { draw(state, editing); return; }
      layout.order.push(result.id); draw(state, editing); runtime.setActive(result.id); save();
      var root = o.list.querySelector('[data-rtg-instance="' + result.id + '"]');
      if (root) { root.setAttribute('tabindex', '-1'); root.focus(); }
    }
    function closeClick(event) {
      var create = event.target.closest('[data-widget-create]');
      if (create) { createWork(create.dataset.widgetCreate); return; }
      var b = event.target.closest('[data-widget-close]'); if (!b) return;
      if (!w.confirm('Dit werkstuk sluiten? Niet-bewaarde invoer gaat verloren. Bewaarde brongegevens blijven bestaan.')) return;
      var id = b.dataset.widgetClose; if (!runtime.removeInstance(id)) return;
      layout = continuity.forget(id); save(); draw(state, editing);
      var next = o.editorList.querySelector('button'); if (next) next.focus();
    }
    if (o.editorList.addEventListener) o.editorList.addEventListener('click', closeClick);
    function move(id, richting) {
      var i = layout.order.indexOf(id), j = i + richting; if (i < 0 || j < 0 || j >= layout.order.length) return;
      if (vast(id) || vast(layout.order[j])) return;   // een vaste module verschuift niet, en niets schuift eroverheen
      var t = layout.order[j]; layout.order[j] = id; layout.order[i] = t; save(); draw(state, editing);
    }
    function hide(id, aan) {
      if (aan && vast(id)) return;                      // de werelden zijn niet weg te zetten (WERELD.md)
      var i = layout.hidden.indexOf(id); if (aan && i < 0) layout.hidden.push(id); if (!aan && i >= 0) layout.hidden.splice(i, 1);
      if (aan && layout.active === id) layout.active = null; save(); draw(state, editing);
    }
    function activeOrFirst() {
      var a = runtime.active(); if (a && layout.hidden.indexOf(a) < 0) return a;
      return layout.order.find(function (id) { return layout.hidden.indexOf(id) < 0; }) || null;
    }
    function verwerkt(r) {
      if (!r || !r.ok) return r;
      var rijen = r.blueprint.layout, gekozen = rijen.map(function (x) { return x.module; });
      runtime.ids().forEach(function (id) { if (gekozen.indexOf(id) < 0) gekozen.push(id); });
      layout.order = gekozen; layout.hidden = rijen.filter(function (x) { return x.state === 'hidden'; }).map(function (x) { return x.module; });
      runtime.ids().forEach(function (id) { if (!rijen.some(function (x) { return x.module === id; }) && layout.hidden.indexOf(id) < 0) layout.hidden.push(id); });
      var focus = rijen.find(function (x) { return x.state === 'focus'; });
      var eerste = rijen.find(function (x) { return x.state !== 'hidden'; });
      layout.active = focus ? focus.module : eerste ? eerste.module : null;
      runtime.setActive(layout.active); save(); draw(state, editing); return r;
    }
    function blueprint(input) { return verwerkt(runtime.applyBlueprint(input)); }
    function template(id) {
      if (!runtime.blueprints || typeof runtime.blueprints.applyTemplate !== 'function')
        return { ok: false, errors: ['werkruimtetemplates niet beschikbaar'] };
      return verwerkt(runtime.blueprints.applyTemplate(id));
    }
    var receiver = w.RTGWorkspaceDropReceiver ? w.RTGWorkspaceDropReceiver({ runtime: runtime, store: continuity }) : null;
    var dropPanel = receiver && w.RTGWorkspaceDropPanel ? w.RTGWorkspaceDropPanel({ host: host, receiver: receiver,
      runtime: runtime, show: function () { if (o.root.__rtgSecondScreen) o.root.__rtgSecondScreen.setState('workspace'); } }) : null;
    return {
      drop: receiver,
      draw: draw, save: save, move: move, hide: hide,
      setDensity: function (x) { layout.density = x === 'compact' ? 'compact' : 'comfortable'; save(); draw(state, editing); },
      setActive: function (id, bewaren) { layout.active = id || null; if (id) runtime.setActive(id); if (bewaren) save(); return layout.active; },
      active: function () { return layout.active || runtime.active(); }, activeOrFirst: activeOrFirst,
      applyBlueprint: blueprint, applyTemplate: template,
      sync: function () { if (syncBegonnen) return Promise.resolve(layout); syncBegonnen = true; return continuity.sync(runtime.ids()); },
      destroy: function () { if (o.editorList.removeEventListener) o.editorList.removeEventListener('click', closeClick); continuity.destroy(); recovery.destroy(); if (dropPanel) dropPanel.destroy(); }
    };
  };
})(window);
