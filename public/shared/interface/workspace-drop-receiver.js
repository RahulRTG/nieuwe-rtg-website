/* Local reception belongs to the existing workspace store and runtime. A
   checkpoint cannot introduce unavailable modules or rearrange pinned chrome. */
(function (w) {
  'use strict';
  w.RTGWorkspaceDropReceiver = function (o) {
    return {
      snapshot: function () { return JSON.parse(JSON.stringify(o.store.current())); },
      apply: function (cp, expected) {
        if (!cp || !cp.composition || typeof o.store.applyCheckpoint !== 'function') return false;
        var c = cp.composition, ids = o.runtime.ids(), pinned = o.runtime.manifests().filter(function (m) {
          return m.pinned && ids.includes(m.id);
        }).map(function (m) { return m.id; });
        if (!Array.isArray(c.order) || !Array.isArray(c.hidden) || c.order.length !== ids.length ||
          c.order.some(function (id) { return !ids.includes(id); }) ||
          c.hidden.some(function (id) { return pinned.includes(id); }) ||
          pinned.some(function (id, index) { return c.order[index] !== id; })) return false;
        return o.store.applyCheckpoint(cp, expected, ids) === true;
      }
    };
  };
})(window);
