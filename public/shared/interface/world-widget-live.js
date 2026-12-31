/* Keep live previews separate from the library's search and composition. */
(function (w, d) {
  'use strict';
  w.RTGWidgetLive = function (app, root, o) {
    if (!w.RTGWidgetData.supports(app.id) && w.RTGWidgetOwner && w.RTGWidgetOwner.supports(app)) {
      root.dataset.widgetLive = 'false'; root.dataset.compact = o.compact ? 'true' : 'false';
      return w.RTGWidgetOwner.create(app, root);
    }
    function identityKey() { try { return w.RTGDs && typeof w.RTGDs.sessie === 'function' ? w.RTGDs.sessie() : null; } catch(e) { return null; } }
    var identity = identityKey();
    function current() { if(identity !== null && identity !== identityKey()){sessionChanged();return false;}return true; }
    var U = w.RTGDesktopUI, T = w.RTGWidgetCopy, offset = o.state.offset || 0, revision = 0, vorig = null, timer, pendingRefresh = false, destroyed = false, warning = null, retry = null;
    var ui = w.RTGWidgetSurfaces(app, root, { state:o.state, compact: o.compact, open: o.open, days: function () { return offset; },
      offset: function (delta) { offset = Math.max(0, Math.min(28, offset + delta)); o.state.offset = offset; load(false, true); }, run: action,
      changed: function (id) { d.dispatchEvent(new CustomEvent('rtg-widget-changed', { detail: { id: id } })); } });
    var supported = w.RTGWidgetData.supports(app.id);
    root.dataset.widgetLive = supported ? 'true' : 'false';
    root.dataset.compact = o.compact ? 'true' : 'false';
    function action(name, args) {
      var version = revision;
      return Promise.resolve().then(function () { if (destroyed || !current() || version !== revision) throw new Error('widget-action-expired'); return o.run(name, args); }).then(function (value) {
        if (destroyed || !current() || version !== revision) throw new Error('widget-action-expired'); return value;
      }).catch(function (e) {
        if (!destroyed && current() && version === revision && (e.status === 401 || e.status === 403 || e.message === 'signed-out')) {
          revision++; pendingRefresh = false; vorig = null; clearWarning();
          root.textContent = ''; delete root.dataset.contentState;
          root.dataset.state = e.status === 403 ? 'locked' : 'guest';
          root.appendChild(ui.copy('p', 'wd-widget-empty', root.dataset.state === 'guest' && o.compact ? 'guestCompact' : root.dataset.state));
          if (!o.compact) root.appendChild(ui.open());
        }
        throw e;
      });
    }
    function occupied() { return root.contains(d.activeElement) || !!root.querySelector('[aria-busy="true"]'); }
    function visible() { return !d.hidden && (!root.getClientRects || root.getClientRects().length > 0); }
    function clearWarning() {
      if (warning) warning.remove(); if (retry) retry.remove(); warning = null; retry = null;
    }
    function stale() {
      root.dataset.state = 'stale';
      if (warning) return;
      warning = ui.copy('p', 'wd-widget-warning', 'stale'); warning.setAttribute('role', 'status');
      retry = ui.button('retry', function () { load(true, false, true); });
      root.appendChild(warning); root.appendChild(retry);
    }
    function load(fresh, stil, force) {
      if (destroyed || !current()) return;
      if (fresh && !force && (!visible() || occupied())) { pendingRefresh = true; return; }
      pendingRefresh = false;
      var version = ++revision, rendering = false;
      if (!fresh) { clearWarning(); vorig = null; }
      if (vorig === null || !fresh) { root.textContent = ''; root.dataset.state = 'loading'; delete root.dataset.contentState; root.appendChild(ui.copy('p', 'wd-widget-empty', 'loading')); }
      o.run('desktop.widget.read', { id: app.id, offset: offset, fresh: fresh }).then(function (j) {
        if (destroyed || !current() || version !== revision || !root.isConnected) return;
        if (fresh && !force && occupied()) { pendingRefresh = true; return; }
        clearWarning(); rendering = true; ui.render(j); root.dataset.state = 'ready';
        var inhoud = root.textContent;
        // Mail en gesprekken hebben al hun eigen gebeurtenis-ID en aandachtbron.
        // Een previewverversing mag daarvoor geen tweede melding versturen.
        if (vorig !== null && vorig !== inhoud && !stil && app.id !== 'rtmail' && app.id !== 'leverancier-rtmail' && app.id !== 'comm' && w.RTGEdgeMoment) w.RTGEdgeMoment.meld({
          id:'widget:' + app.id + ':' + version + ':' + Date.now(), text:app.name + ' is bijgewerkt', kort:app.name + ' bijgewerkt',
          open:function () { if (w.RTGDs && w.RTGDs.edgePresentatie) w.RTGDs.edgePresentatie.open('werkruimte'); o.open(); }
        });
        vorig = inhoud;
        var time = U.el('time', 'wd-widget-updated'), at = new Date(j.widgetReadAt); time.dateTime = at.toISOString();
        time.textContent = T('current') + ' ' + new Intl.DateTimeFormat(d.documentElement.lang || 'nl', { hour: '2-digit', minute: '2-digit' }).format(at);
        root.appendChild(time);
      }).catch(function (e) {
        if (destroyed || !current() || version !== revision || !root.isConnected) return;
        var state = e.message === 'signed-out' || e.status === 401 ? 'guest' : e.status === 403 ? 'locked' : 'error';
        // Alleen een tijdelijke leesfout mag de laatst bekende inhoud behouden.
        // Een ingetrokken sessie of toegang wist die inhoud direct, ook bij focus.
        if (state === 'error' && vorig !== null && !rendering) { stale(); return; }
        clearWarning(); vorig = null;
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
    function leave() { Promise.resolve().then(function () { if (!destroyed && root.isConnected && pendingRefresh && visible() && !occupied()) load(true, true); }); }
    root.addEventListener('focusout', leave);
    function wake() { if (!destroyed && supported && root.isConnected && visible()) load(true, true); }
    d.addEventListener('visibilitychange', wake); w.addEventListener('online', wake);
    function sessionChanged(e) {
      var now = identityKey(); if(e && identity !== null && identity === now)return;identity = now;
      // Intrekking wint van focus en late antwoorden; nooit oude broninhoud
      // laten staan totdat de volgende minuutpoll toevallig voorbij komt.
      revision++; pendingRefresh = false; vorig = null; clearWarning();
      root.textContent = ''; root.dataset.state = 'guest'; delete root.dataset.contentState;
      if (supported) root.appendChild(ui.copy('p', 'wd-widget-empty', o.compact ? 'guestCompact' : 'guest'));
    }
    function storage(e) { if (e.key == null || /(?:token|sessie|session)/i.test(e.key || '')) sessionChanged(e); }
    w.addEventListener('storage', storage); w.addEventListener('rtf-session-changed', sessionChanged); w.addEventListener('pageshow', sessionChanged);
    function refresh(e) { if (!root.isConnected) return; if (e.detail && e.detail.id === app.id) load(true, true); }
    if (supported) { timer = w.setInterval(function () { if (root.isConnected && visible()) load(true); }, 60000); if (visible()) load(false); else { pendingRefresh = true; Promise.resolve().then(wake); } d.addEventListener('rtg-widget-changed', refresh); } else fallback();
    return { destroy: function () { destroyed = true; revision++; d.removeEventListener('visibilitychange', wake); w.removeEventListener('online', wake); w.removeEventListener('storage', storage); w.removeEventListener('rtf-session-changed', sessionChanged); w.removeEventListener('pageshow', sessionChanged); root.removeEventListener('focusout', leave); w.clearInterval(timer); d.removeEventListener('rtg-widget-changed', refresh); } };
  };
})(window, document);
