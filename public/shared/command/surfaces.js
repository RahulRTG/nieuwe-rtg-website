/* Two work surfaces, one Command host. Only presentation ownership lives here:
   an iframe is never copied, reparented or navigated when it changes surface.
   Domain state, permissions and media remain with the original document. */
(function (w) {
  'use strict';
  w.RTGCommandSurfaces = function (o) {
    var edge = null, main = null, expanded = false, previous = '';
    function mains() { return o.panes().filter(function (p) { return p !== edge; }); }
    function selected() {
      var all = mains();
      if (all.indexOf(main) < 0) main = all[all.length - 1] || null;
      return main;
    }
    function describe(p) { return p ? { url: p.url, title: p.titel } : null; }
    function state() {
      return { edge: describe(edge), main: describe(selected()), expanded: !!(edge && expanded),
        activeSurface: edge && o.active() === edge ? 'edge' : 'main' };
    }
    function result(ok, reason) { return Object.assign({ ok: ok }, reason ? { reason: reason } : {}, state()); }
    function sync() {
      if (o.panes().indexOf(edge) < 0) edge = null;
      var root = o.root(); if (!root) return;
      var current = selected(), order = mains();
      root.dataset.edgeOpen = String(!!edge); root.dataset.edgeExpanded = String(!!(edge && expanded));
      root.dataset.activeSurface = state().activeSurface; root.dataset.mainPanes = String(order.length);
      o.panes().forEach(function (p) {
        var isEdge = p === edge;
        p.el.dataset.commandSurface = isEdge ? 'edge' : 'main';
        p.el.dataset.mainOrder = isEdge ? '' : String(order.indexOf(p));
        p.el.classList.toggle('ds-command-edge-pane', isEdge);
        p.el.classList.toggle('ds-command-main-selected', p === current);
      });
      var next = JSON.stringify(state());
      if (next !== previous) {
        previous = next;
        w.dispatchEvent(new w.CustomEvent('rtg-command-surfacechange', { detail: state() }));
      }
    }
    function select(p) { if (p && p !== edge) main = p; }
    function pin(p) {
      if (!p || o.panes().indexOf(p) < 0) return result(false, 'no-main');
      if (edge && edge !== p) return result(false, 'edge-occupied');
      edge = p; expanded = false; selected(); o.select(p); return result(true);
    }
    function swap() {
      var current = selected();
      if (!edge || !current) return result(false, 'two-surfaces-required');
      var old = edge; edge = current; main = old; o.sync(); return result(true);
    }
    function close() {
      if (!edge) return result(false, 'no-edge');
      var old = edge; edge = null; expanded = false;
      o.remove(old); o.sync(); return result(true);
    }
    function setExpanded(value) {
      if (!edge) return result(false, 'no-edge');
      expanded = value === true;
      o.sync();
      return result(true);
    }
    function open(url, title) {
      var safe;
      try {
        safe = new w.URL(url, w.location.href);
        if (safe.origin !== w.location.origin || !/^\/apps\/[a-zA-Z0-9._/-]+\.html$/.test(safe.pathname) ||
          /^\/apps\/(?:app|index|bureau)\.html$/.test(safe.pathname)) return result(false, 'unsupported-route');
      } catch (e) { return result(false, 'unsupported-route'); }
      var path = safe.pathname + safe.search + safe.hash;
      if (edge) {
        if (edge.url !== path) return result(false, 'edge-occupied');
        o.select(edge); return result(true);
      }
      return pin(o.create(path, title));
    }
    return { mainPanes: mains, main: selected, edge: function () { return edge; }, select: select, sync: sync,
      pinCurrent: function () { return pin(o.active() || selected()); }, swapSurfaces: swap, closeEdge: close,
      setEdgeExpanded: setExpanded, openInEdge: open, getSurfaceState: state,
      reset: function () { edge = null; main = null; expanded = false; previous = ''; } };
  };
})(window);
