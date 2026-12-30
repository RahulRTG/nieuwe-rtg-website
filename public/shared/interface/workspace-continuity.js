/* RTG WORKSPACE CONTINUITY.

   Alleen compositie reist mee: modulevolgorde, zichtbaarheid, actieve module en
   dichtheid. Geen formulierinhoud, tokens, berichten of brondata. Lokaal is de
   snelle start; een accountkopie maakt dezelfde ruimte op een ander toestel. */
(function (w) {
  'use strict';
  var KEY = 'rtg.interface.workspace.v2', OUD = 'rtg.interface.second-screen.v1';

  function ids(lijst) {
    var gezien = Object.create(null), uit = [];
    (Array.isArray(lijst) ? lijst : []).forEach(function (id) {
      id = String(id || '');
      if (/^[a-z][a-z0-9]*(?:[.-][a-z0-9]+)*$/.test(id) && !gezien[id] && uit.length < 40) {
        gezien[id] = true; uit.push(id);
      }
    });
    return uit;
  }
  function schoon(invoer, beschikbaar) {
    var x = invoer || {}, alle = ids(beschikbaar), order = ids(x.order);
    order = order.filter(function (id) { return alle.indexOf(id) >= 0; });
    alle.forEach(function (id) { if (order.indexOf(id) < 0) order.push(id); });
    var hidden = ids(x.hidden).filter(function (id) { return order.indexOf(id) >= 0; });
    var active = order.indexOf(x.active) >= 0 && hidden.indexOf(x.active) < 0 ? x.active : null;
    return { version: 2, order: order, hidden: hidden, active: active,
      density: x.density === 'compact' ? 'compact' : 'comfortable',
      revision: Number.isSafeInteger(x.revision) && x.revision >= 0 ? x.revision : null,
      updatedAt: /^\d{4}-\d\d-\d\dT/.test(String(x.updatedAt || '')) ? x.updatedAt : null };
  }
  function token() { try { return w.localStorage.getItem('rtg_member_token') || ''; } catch (e) { return ''; } }
  function lokaalLees(owner) {
    var box = null;
    try {
      var raw = w.localStorage.getItem(KEY);
      box = raw && raw.length < 20000 ? JSON.parse(raw) : null;
    } catch (e) {}
    return owner && box && box.owner === owner ? box.workspace : null;
  }
  function lokaalSchrijf(x, owner) {
    if (!owner) return;
    try { w.localStorage.setItem(KEY, JSON.stringify({ owner: owner, workspace: x })); } catch (e) {}
  }
  function eigenaar(t) {
    if (!t || !w.crypto || !w.crypto.subtle || typeof TextEncoder !== 'function') return Promise.resolve('');
    return w.crypto.subtle.digest('SHA-256', new TextEncoder().encode('rtg-workspace:' + t)).then(function (digest) {
      return Array.from(new Uint8Array(digest), function (b) { return b.toString(16).padStart(2, '0'); }).join('');
    }).catch(function () { return ''; });
  }
  w.RTGWorkspaceContinuity = function (opties) {
    var o = opties || {}, alle = [], huidig = null, gesynchroniseerd = false, bezig = null, timer = null;
    var gestartMet = token(), owner = '', dood = false, vervallen = false, revision = 0;
    var writing = false, conflict = null, onlyLocal = false;
    function clean(x, fallback) {
      return schoon(x, typeof o.available === 'function' ? o.available(x && x.order || fallback) : fallback);
    }
    function geldig() {
      if (dood || vervallen) return false;
      if (gestartMet && token() === gestartMet) return true;
      vervallen = true; clearTimeout(timer); timer = null; conflict = null;
      if (typeof o.onConflict === 'function') o.onConflict(null);
      if (typeof o.onSyncError === 'function') o.onSyncError(false);
      huidig = clean(null, alle); return false;
    }
    function meld(x) { if (geldig() && typeof o.onChange === 'function') o.onChange(x); }
    function syncError(value) { if (geldig() && typeof o.onSyncError === 'function') o.onSyncError(value); }
    function post(url, body) {
      if (!geldig()) return Promise.reject(new Error('session-changed'));
      return w.fetch(url, { method: 'POST', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + gestartMet },
        body: JSON.stringify(body || {}) }).then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (j) {
          if (!geldig()) throw new Error('session-changed');
          if (!r.ok) {
            var error = new Error(j.error || 'sync-failed');
            error.status = r.status; error.body = j; throw error;
          }
          if (!j.workspace || !Number.isSafeInteger(j.workspace.revision) || j.workspace.revision < 0)
            throw new Error('invalid-workspace-revision');
          return j;
        });
      });
    }
    var gebonden = (o.ready ? Promise.resolve(o.ready).then(function () { return eigenaar(gestartMet); }) : eigenaar(gestartMet)).then(function (ref) {
      if (!geldig()) return;
      owner = ref;
      // Oude ongebonden indelingen hebben geen aantoonbare eigenaar.
      try { w.localStorage.removeItem(OUD); } catch (e) {}
      if (revision) lokaalSchrijf(huidig, owner);
      else { var lokaal = clean(lokaalLees(owner), alle); if (lokaal.updatedAt) { huidig = lokaal; meld(huidig); } }
    });
    function load(beschikbaar) { alle = ids(beschikbaar); huidig = clean(null, alle); return huidig; }
    function meldConflict(server) {
      conflict = server ? clean(server, alle) : null;
      if (typeof o.onConflict === 'function') o.onConflict(conflict ? {
        local: clean(huidig, alle), server: clean(conflict, alle)
      } : null);
    }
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
