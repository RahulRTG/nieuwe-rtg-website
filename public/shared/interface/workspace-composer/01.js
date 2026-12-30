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
