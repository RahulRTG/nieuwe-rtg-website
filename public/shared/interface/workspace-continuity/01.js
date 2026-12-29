    /* Bewaart en synchroniseert de stand van de werkruimte, met keuze bij een conflict. */
    function schedule() {
      clearTimeout(timer);
      timer = setTimeout(function () {
        timer = null;
        if (!geldig() || writing || conflict || onlyLocal || !gesynchroniseerd || huidig.revision === null) return;
        writing = true;
        var verzonden = revision, base = huidig.revision;
        post('/api/ik/workspace/zet', { workspace: huidig, expectedRevision: base }).then(function (j) {
          if (!geldig()) return;
          if (j.workspace.revision !== base + 1) throw new Error('invalid-workspace-revision');
          if (revision === verzonden) huidig = clean(j.workspace, alle);
          else huidig.revision = j.workspace.revision;
          lokaalSchrijf(huidig, owner);
          syncError(false);
          if (revision !== verzonden) schedule();
        }).catch(function (error) {
          if (!geldig()) return;
          var current = error.body && error.body.currentWorkspace;
          if (error.status === 409 && current && Number.isSafeInteger(current.revision) && current.revision >= 0)
            meldConflict(current);
          // Onzekere opslag wordt niet blind herhaald; opnieuw lezen beslist.
          else { gesynchroniseerd = false; syncError(true); }
        }).finally(function () { writing = false; });
      }, 250);
    }
    function bewaar(x, alleenLokaal) {
      if (!geldig()) return clean(null, alle);
      var base = huidig && huidig.revision;
      onlyLocal = alleenLokaal === true;
      revision += 1; huidig = clean(x, alle); huidig.revision = base;
      huidig.updatedAt = new Date().toISOString();
      lokaalSchrijf(huidig, owner);
      if (conflict) meldConflict(conflict);
      else if (!alleenLokaal && gesynchroniseerd) schedule();
      return huidig;
    }
    function resolve(choice) {
      if (!geldig() || !conflict || (choice !== 'local' && choice !== 'server')) return false;
      var server = conflict;
      onlyLocal = false;
      revision += 1;
      if (choice === 'server') huidig = clean(server, alle);
      else huidig.revision = server.revision;
      meldConflict(null); gesynchroniseerd = true; lokaalSchrijf(huidig, owner); meld(huidig);
      if (choice === 'local') schedule();
      return true;
    }
    function sync(beschikbaar) {
      alle = ids(beschikbaar || alle); if (bezig) return bezig;
      if (writing || conflict) return Promise.resolve(huidig);
      clearTimeout(timer); timer = null;
      gesynchroniseerd = false; onlyLocal = false;
      bezig = gebonden.then(function () {
        return post('/api/ik/workspace', {});
      }).then(function (j) {
        if (!geldig()) return clean(null, alle);
        gesynchroniseerd = true;
        syncError(false);
        var server = clean(j.workspace, alle), local = clean(huidig, alle);
        function inhoud(x) { return JSON.stringify([x.order, x.hidden, x.active, x.density]); }
        if (local.updatedAt && inhoud(local) !== inhoud(server)) {
          var first = local.revision === null && server.revision === 0 && !server.updatedAt;
          if (local.revision !== server.revision && !first) meldConflict(server);
          else { huidig.revision = server.revision; schedule(); }
        } else huidig = server;
        lokaalSchrijf(huidig, owner);
        meld(huidig); return huidig;
      }).catch(function () { syncError(true); return geldig() ? huidig : clean(null, alle); }).finally(function () { bezig = null; });
      return bezig;
    }
    function forget(id) {
      if (!geldig()) return clean(null, alle);
      alle = alle.filter(function (iid) { return iid !== id; });
      return bewaar(clean(Object.assign({}, huidig, { order: huidig.order.filter(function (iid) { return iid !== id; }) }), alle));
    }
    function changed() { if (!geldig() && typeof o.onChange === 'function') o.onChange(clean(null, alle)); }
    function applyCheckpoint(cp, expected, available) {
      var schema = w.RTGWorkspaceDropSchema;
      if (!geldig() || writing || bezig || timer || conflict || !gesynchroniseerd || !schema ||
        JSON.stringify(huidig) !== expected || !cp || !Number.isSafeInteger(cp.sourceRevision) || cp.sourceRevision < 0 ||
        !schema.checkpoint(cp, { object: { revision: cp.sourceRevision } })) return false;
      // The receiver supplies the current policy-filtered runtime inventory.
      var permitted = ids(available || alle);
      var next = schoon(Object.assign({}, cp.composition, { revision: cp.sourceRevision }), permitted);
      if (['order', 'hidden', 'active', 'density'].some(function (key) {
        return JSON.stringify(next[key]) !== JSON.stringify(cp.composition[key]);
      })) return false;
      alle = permitted; revision += 1; onlyLocal = true; huidig = next; huidig.updatedAt = new Date().toISOString();
      lokaalSchrijf(huidig, owner); meld(huidig); return true;
    }
    if (w.addEventListener) w.addEventListener('storage', changed);
    function destroy() {
      dood = true; clearTimeout(timer); timer = null;
      if (w.removeEventListener) w.removeEventListener('storage', changed);
    }
    return { load: load, save: bewaar, forget: forget, sync: sync, resolve: resolve, applyCheckpoint: applyCheckpoint,
      current: function () { return geldig() ? huidig : clean(null, alle); }, destroy: destroy };
  };
})(window);
