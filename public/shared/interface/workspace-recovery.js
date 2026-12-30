/* Existing local/server conflict choices. Presentation has no storage or
   authorization of its own; the workspace continuity owner remains in charge. */
(function (w) {
  'use strict';
  w.RTGWorkspaceRecovery = function (o) {
    var server = null;
    var recovery = document.createElement('section'); recovery.hidden = true;
    var message = document.createElement('p'); message.setAttribute('role', 'status'); recovery.appendChild(message);
    var comparison = document.createElement('p'); recovery.appendChild(comparison);
    function choice(label, action) {
      var b = document.createElement('button'); b.type = 'button'; b.textContent = label;
      b.onclick = action; recovery.appendChild(b); return b;
    }
    o.list.tabIndex = -1;
    var localChoice = choice('Mijn indeling gebruiken', function () { if (o.continuity().resolve('local')) o.list.focus(); });
    var serverChoice = choice('Serverindeling gebruiken', function () {
      var closes = server && o.runtime.instance && o.runtime.ids().some(function (id) {
        var item = o.runtime.instance(id);
        return item && item.manifest.multipleInstances && !item.manifest.pinned && id !== item.moduleId && server.order.indexOf(id) < 0;
      });
      if (closes && !w.confirm('Deze indeling sluit lokale werkstukken. Niet-bewaarde invoer gaat verloren. Bewaarde brongegevens blijven bestaan. Doorgaan?')) return;
      if (o.continuity().resolve('server')) o.list.focus();
    });
    var retry = choice('Opnieuw synchroniseren', function () { o.continuity().sync(o.runtime.ids()); });
    o.host.insertBefore(recovery, o.host.firstChild);
    function describe(x) {
      function name(id) { var item = o.runtime.instance && o.runtime.instance(id, true); if (item) return item.title; var m = o.runtime.manifests().find(function (r) { return r.id === id; }); return m ? m.title : id; }
      return 'Volgorde: ' + x.order.map(name).join(', ') + '. Verborgen: ' + (x.hidden.map(name).join(', ') || 'geen') +
        '. Actief: ' + (name(x.active) || 'geen') + '. Dichtheid: ' + (x.density === 'compact' ? 'compact' : 'ruim') + '.';
    }
    return { conflict: function (x) {
      server = x && x.server;
      recovery.hidden = !x; localChoice.hidden = serverChoice.hidden = !x; retry.hidden = true;
      message.textContent = x ? 'Uw werkruimte is elders gewijzigd. Kies welke indeling u wilt gebruiken.' : '';
      comparison.textContent = x ? 'Dit apparaat: ' + describe(x.local) + ' Server: ' + describe(x.server) : '';
    }, syncError: function (failed) {
      recovery.hidden = !failed; localChoice.hidden = serverChoice.hidden = true; retry.hidden = !failed;
      message.textContent = failed ? 'Synchronisatie niet bevestigd. Uw lokale indeling blijft bewaard.' : '';
      comparison.textContent = '';
    }, destroy: function () { if (recovery.parentNode) recovery.parentNode.removeChild(recovery); } };
  };
})(window);
