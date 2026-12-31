/* Keep live previews separate from the library's search and composition. */
(function (w, d) {
  'use strict';
  w.RTGWidgetLive = function (app, root, o) {
    var U = w.RTGDesktopUI, T = w.RTGWidgetCopy, offset = o.state.offset || 0, revision = 0, vorig = null, timer, pendingRefresh = false, destroyed = false;
    var ui = w.RTGWidgetSurfaces(app, root, { state:o.state, compact: o.compact, open: o.open, days: function () { return offset; },
      offset: function (delta) { offset = Math.max(0, Math.min(28, offset + delta)); o.state.offset = offset; load(false, true); }, run: o.run,
      changed: function (id) { d.dispatchEvent(new CustomEvent('rtg-widget-changed', { detail: { id: id } })); } });
    var supported = w.RTGWidgetData.supports(app.id);
    root.dataset.widgetLive = supported ? 'true' : 'false';
    root.dataset.compact = o.compact ? 'true' : 'false';
    function occupied() { return root.contains(d.activeElement) || !!root.querySelector('[aria-busy="true"]'); }
    function load(fresh, stil, force) {
      if (destroyed) return;
      if (fresh && !force && occupied()) { pendingRefresh = true; return; }
      pendingRefresh = false;
      var version = ++revision;
      if (vorig === null || !fresh) { root.textContent = ''; root.dataset.state = 'loading'; delete root.dataset.contentState; root.appendChild(ui.copy('p', 'wd-widget-empty', 'loading')); }
      o.run('desktop.widget.read', { id: app.id, offset: offset, fresh: fresh }).then(function (j) {
        if (version !== revision || !root.isConnected) return;
        if (fresh && !force && occupied()) { pendingRefresh = true; return; }
        ui.render(j); root.dataset.state = 'ready';
        var inhoud = root.textContent;
        if (vorig !== null && vorig !== inhoud && !stil && w.RTGEdgeMoment) w.RTGEdgeMoment.meld({
          id:'widget:' + app.id + ':' + version + ':' + Date.now(), text:app.name + ' is bijgewerkt', kort:app.name + ' bijgewerkt',
          open:function () { if (w.RTGDs && w.RTGDs.edgePresentatie) w.RTGDs.edgePresentatie.open('werkruimte'); o.open(); }
        });
        vorig = inhoud;
        var time = U.el('time', 'wd-widget-updated'), at = new Date(j.widgetReadAt); time.dateTime = at.toISOString();
        time.textContent = T('current') + ' ' + new Intl.DateTimeFormat(d.documentElement.lang || 'nl', { hour: '2-digit', minute: '2-digit' }).format(at);
        root.appendChild(time);
      }).catch(function (e) {
        if (version !== revision || !root.isConnected) return;
        var state = e.message === 'signed-out' || e.status === 401 ? 'guest' : e.status === 403 ? 'locked' : 'error';
        root.dataset.state = state; delete root.dataset.contentState; root.textContent = '';
        root.appendChild(ui.copy('p', 'wd-widget-empty', state === 'guest' && o.compact ? 'guestCompact' : state));
        if (state === 'error') root.appendChild(ui.button('retry', function () { load(true, false, true); }));
        // Compact cards already open the real app through their header. The
        // domain keeps its access flow; no second login action is invented here.
        else if (!o.compact) root.appendChild(ui.open());
      });
    }
    function fallback() {
      root.classList.add('wd-capability-' + app.type);
      root.dataset.state = 'capability';
      // A capability has its own identity. A world-wide stock photo neither
      // describes its records nor belongs to every app of the same type.
      if (!o.compact) { var emblem = U.el('div', 'wd-capability-emblem'); emblem.appendChild(U.icon(app.icon)); root.appendChild(emblem); }
      if (app.id === 'navigatie') { root.appendChild(ui.copy('p', 'wd-widget-empty', 'noRoute')); root.appendChild(ui.open('route')); return; }
      app.sections.slice(0, 2).forEach(function (s, i) {
        var title;
        if (o.compact) { title = U.el('p', 'wd-capability-subject', s); root.appendChild(title); }
        else { title = ui.row(s, '', app.icon).querySelector('strong'); delete title.dataset.userContent; }
        U.key(title, 'desktopApp.' + app.id + '.section' + i, s);
      });
      if (!app.sections.length) root.appendChild(ui.copy('p', 'wd-widget-empty', 'empty'));
      if (!o.compact) root.appendChild(ui.open('browse'));
    }
    function leave() { Promise.resolve().then(function () { if (!destroyed && root.isConnected && pendingRefresh && !occupied()) load(true, true); }); }
    root.addEventListener('focusout', leave);
    function refresh(e) { if (!root.isConnected) return; if (e.detail && e.detail.id === app.id) load(true, true); }
    if (supported) { timer = w.setInterval(function () { if (root.isConnected && !d.hidden && !root.contains(d.activeElement)) load(true); }, 60000); load(false); d.addEventListener('rtg-widget-changed', refresh); } else fallback();
    return { destroy: function () { destroyed = true; revision++; root.removeEventListener('focusout', leave); w.clearInterval(timer); d.removeEventListener('rtg-widget-changed', refresh); } };
  };
})(window, document);
