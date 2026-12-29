/* Keep live previews separate from the library's search and composition. */
(function (w, d) {
  'use strict';
  w.RTGWidgetLive = function (app, root, o) {
    var U = w.RTGDesktopUI, T = w.RTGWidgetCopy, offset = o.state.offset || 0, revision = 0;
    var ui = w.RTGWidgetSurfaces(app, root, { state:o.state, compact: o.compact, open: o.open, days: function () { return offset; },
      offset: function (delta) { offset = Math.max(0, Math.min(28, offset + delta)); o.state.offset = offset; load(false); }, run: o.run,
      changed: function (id) { d.dispatchEvent(new CustomEvent('rtg-widget-changed', { detail: { id: id } })); } });
    var supported = w.RTGWidgetData.supports(app.id);
    root.dataset.widgetLive = supported ? 'true' : 'false';
    root.dataset.compact = o.compact ? 'true' : 'false';
    /* Wat u in deze app kunt DOEN, uit dezelfde index als Rahul en de Edge
       (EDGE.md par. 16). Een tik opent de app bij die knop; drukken doet u. Niet voor
       een gast of een dichte bron: daar gaat eerst de app zelf over. */
    function doen() {
      var B = w.RTGRahulBrengen, versie = revision;
      if (!B || !w.RTGIdentityRuntime || !w.RTGIdentityRuntime().authenticated()) return;
      B.vanScherm(w, app.url).then(function (lijst) {
        if (!lijst.length || versie !== revision || !root.isConnected) return;
        var meer = U.el('details', 'wd-date-controls'); meer.appendChild(ui.copy('summary', '', 'doen'));
        lijst.forEach(function (h) {
          var b = U.el('button', 'wd-text-button', h.label); b.type = 'button'; b.dataset.rtgHandeling = h.id;
          b.onclick = function () { B.handeling(w, h, function () { o.open(); }); }; meer.appendChild(b);
        });
        /* En terug: Rahul krijgt de vraag over DEZE app, langs zijn ene ingang. */
        var R = w.RTGMetgezel && w.RTGMetgezel.rahul ? w.RTGMetgezel.rahul : w.RTGVraag;
        if (R) { var v = ui.button('rahul', function () { R(T('rahulVraag').replace('{app}', app.name)); }, 'wd-text-button'); meer.appendChild(v); }
        root.appendChild(meer);
      });
    }
    function load(fresh) {
      var version = ++revision; root.textContent = ''; root.dataset.state = 'loading'; delete root.dataset.contentState;
      root.appendChild(ui.copy('p', 'wd-widget-empty', 'loading'));
      o.run('desktop.widget.read', { id: app.id, offset: offset, fresh: fresh }).then(function (j) {
        if (version !== revision || !root.isConnected) return;
        ui.render(j); root.dataset.state = 'ready';
        var time = U.el('time', 'wd-widget-updated'), at = new Date(j.widgetReadAt); time.dateTime = at.toISOString();
        time.textContent = T('current') + ' ' + new Intl.DateTimeFormat(d.documentElement.lang || 'nl', { hour: '2-digit', minute: '2-digit' }).format(at);
        root.appendChild(time); doen();
      }).catch(function (e) {
        if (version !== revision || !root.isConnected) return;
        var state = e.message === 'signed-out' || e.status === 401 ? 'guest' : e.status === 403 ? 'locked' : 'error';
        root.dataset.state = state; delete root.dataset.contentState; root.textContent = '';
        root.appendChild(ui.copy('p', 'wd-widget-empty', state === 'guest' && o.compact ? 'guestCompact' : state));
        if (state === 'error') root.appendChild(ui.button('retry', function () { load(true); }));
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
    function refresh(e) { if (!root.isConnected) return; if (e.detail && e.detail.id === app.id) load(true); }
    if (supported) { load(false); d.addEventListener('rtg-widget-changed', refresh); } else { fallback(); doen(); }
    return { destroy: function () { revision++; d.removeEventListener('rtg-widget-changed', refresh); } };
  };
})(window, document);
