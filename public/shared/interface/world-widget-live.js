/* Keep live previews separate from the library's search and composition. */
(function (w, d) {
  'use strict';
  w.RTGWidgetLive = function (app, root, o) {
    var U = w.RTGDesktopUI, T = w.RTGWidgetCopy, offset = o.state.offset || 0, revision = 0;
    var timer = null, destroyed = false, blocked = false, busy = false, queued = false;
    function schedule() {
      clearTimeout(timer);
      if (!destroyed && !blocked && !d.hidden) timer = setTimeout(background, 30000);
    }
    function background() {
      if (destroyed || blocked || d.hidden || !root.isConnected) return;
      if (root.contains(d.activeElement) || !root.getClientRects().length) { schedule(); return; }
      load(true, true);
    }
    var ui = w.RTGWidgetSurfaces(app, root, { state:o.state, compact: o.compact, open: o.open, days: function () { return offset; },
      offset: function (delta) { offset = Math.max(0, Math.min(28, offset + delta)); o.state.offset = offset; load(false); }, run: o.run,
      changed: function (id) { d.dispatchEvent(new CustomEvent('rtg-widget-changed', { detail: { id: id } })); } });
    var supported = w.RTGWidgetData.supports(app.id);
    root.dataset.widgetLive = supported ? 'true' : 'false';
    root.dataset.compact = o.compact ? 'true' : 'false';
    function load(fresh, quietly) {
      if (destroyed) return;
      if (busy) { if (!quietly) { queued = true; revision++; } return; }
      busy = true; clearTimeout(timer);
      var version = ++revision;
      if (!quietly) { root.textContent = ''; root.dataset.state = 'loading'; delete root.dataset.contentState;
        root.appendChild(ui.copy('p', 'wd-widget-empty', 'loading')); }
      o.run('desktop.widget.read', { id: app.id, offset: offset, fresh: fresh }).then(function (j) {
        if (version !== revision || !root.isConnected) return;
        if (quietly && root.contains(d.activeElement)) return;
        ui.render(j); root.dataset.state = 'ready'; blocked = false;
        var time = U.el('time', 'wd-widget-updated'), at = new Date(j.widgetReadAt); time.dateTime = at.toISOString();
        time.textContent = T('current') + ' ' + new Intl.DateTimeFormat(d.documentElement.lang || 'nl', { hour: '2-digit', minute: '2-digit' }).format(at);
        root.appendChild(time);
      }).catch(function (e) {
        if (version !== revision || !root.isConnected) return;
        var state = e.message === 'signed-out' || e.status === 401 ? 'guest' : e.status === 403 ? 'locked' : 'error';
        blocked = state === 'guest' || state === 'locked';
        root.dataset.state = state; delete root.dataset.contentState; root.textContent = '';
        root.appendChild(ui.copy('p', 'wd-widget-empty', state === 'guest' && o.compact ? 'guestCompact' : state));
        if (state === 'error') root.appendChild(ui.button('retry', function () { load(true); }));
        // Compact cards already open the real app through their header. The
        // domain keeps its access flow; no second login action is invented here.
        else if (!o.compact) root.appendChild(ui.open());
      }).finally(function () {
        busy = false;
        if (destroyed) return;
        if (queued) { queued = false; load(true); } else schedule();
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
    function refresh(e) { if (!root.isConnected) return; if (e.detail && e.detail.id === app.id) load(true); }
    function visibility() { if (d.hidden) clearTimeout(timer); else background(); }
    if (supported) { load(false); d.addEventListener('rtg-widget-changed', refresh);
      d.addEventListener('visibilitychange', visibility); w.addEventListener('online', background); } else fallback();
    return { destroy: function () { destroyed = true; revision++; clearTimeout(timer);
      d.removeEventListener('rtg-widget-changed', refresh); d.removeEventListener('visibilitychange', visibility);
      w.removeEventListener('online', background); } };
  };
})(window, document);
