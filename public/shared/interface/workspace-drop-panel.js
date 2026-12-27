/* Existing workspace surface, gated by the authenticated server. No checkpoint
   or transport code is persisted; management remains available when execution closes. */
(function (w) {
  'use strict';
  var mounted = null;
  function token() { try { return w.localStorage.getItem('rtg_member_token') || ''; } catch (_) { return ''; } }
  function unavailable() { return new Error('continuity_unavailable'); }
  function create(o) {
    var session = token(), dead = false, generation = 0, working = false, enabled = false, timer = null;
    var flow, view, ready, managed = false;
    function valid(turn) { return !dead && session && token() === session && turn === generation; }
    function render() { if (view && flow) view.render(flow.current(), enabled, working, o.receiver.snapshot(), managed); }
    async function request(url, body, turn) {
      if (!valid(turn)) throw unavailable();
      var r = await w.fetch(url, { method: 'POST', credentials: 'same-origin', cache: 'no-store',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + session }, body: JSON.stringify(body || {}) });
      var data = await r.json();
      if (!valid(turn) || !r.ok) throw new Error(data.code || 'continuity_unavailable'); return data;
    }
    async function availability(turn) {
      enabled = false;
      var r = await request('/api/ik/workspace', {}, turn);
      enabled = r.continuity && r.continuity.enabled === true;
      if (!enabled) throw new Error('continuity_disabled'); return r.workspace;
    }
    async function history(turn, show) {
      view.history([]);
      var r = await request('/api/ik/workspace/continuity/list', {}, turn);
      if (r.ok !== true || !Array.isArray(r.items) || r.items.length > 100 ||
        !r.items.every(w.RTGWorkspaceDropSchema.intentValid) ||
        new Set(r.items.map(function (x) { return x.intentId; })).size !== r.items.length) throw unavailable();
      managed = true; view.history(r.items, show);
    }
    function explain(e) {
      if (e.message === 'continuity_local_changed' || e.message === 'continuity_not_applied')
        return 'De lokale indeling is gewijzigd, nog niet gesynchroniseerd of niet beschikbaar. Los dit eerst op en bekijk de indeling opnieuw.';
      if (e.message === 'continuity_close_first') return 'Sluit eerst de huidige overdracht. Sluiten trekt het aanbod niet in.';
      if (e.message === 'continuity_disabled') return 'Deze pilot is niet beschikbaar. Status en intrekking blijven bereikbaar voor een bestaande overdracht.';
      return 'De handeling is niet bevestigd. Controleer de status of inspecteer een nieuw aanbod. Er is niets automatisch opnieuw uitgevoerd.';
    }
    async function run(work, management) {
      if (working || dead) return;
      working = true; var turn = generation; view.message('Bezig…'); render();
      try {
        var workspace = management ? null : await availability(turn);
        await work(turn, workspace);
        if (valid(turn)) view.message('');
      } catch (e) { if (valid(turn)) { view.code(''); view.message(explain(e)); } }
      finally { working = false; if (!dead) render(); }
    }
    function expireAt(time) {
      if (timer) w.clearTimeout(timer);
      timer = w.setTimeout(function () { timer = null; view.code(''); flow.conceal(); render(); },
        Math.max(0, Math.min(time - Date.now(), 2147483647)));
    }
    function clear() {
      generation += 1; if (timer) w.clearTimeout(timer); timer = null; view.code(''); flow.close();
    }
    async function openReference(ref) {
      await ready;
      if (dead) throw unavailable();
      if (working) { view.open(); view.message('Wacht tot de huidige handeling is afgerond en inspecteer de code opnieuw.'); return; }
      if (flow.current().intent) { view.open(); view.message(explain(new Error('continuity_close_first'))); return; }
      if (o.show) o.show(); view.open();
      return run(async function () { await flow.inspect(ref); expireAt(Date.parse(flow.current().intent.expiresAt)); });
    }
    var actions = {
      history: function () { view.open(); return run(function (turn) { return history(turn, true); }, true); },
      resume: function (ref) { return run(async function () {
        if (timer) w.clearTimeout(timer); timer = null; view.conceal(); flow.close();
        await flow.resume(ref); view.collapseHistory(); expireAt(Date.parse(flow.current().intent.expiresAt));
      }, true); },
      open: function () { view.open(); return run(async function (turn) { view.sessions(await request('/api/mijn/sessies', {}, turn)); }); },
      prepare: function (sid) { return run(async function (turn, workspace) {
        await flow.prepare(sid, workspace.revision); expireAt(Date.parse(flow.current().intent.expiresAt));
      }); },
      inspect: function (code) { return run(async function (turn) {
        if (flow.current().intent) throw new Error('continuity_close_first');
        var r = await request('/api/link/los', { tekst: code }, turn);
        if (!r.onderwerp || !r.onderwerp.continuity) throw unavailable();
        await flow.inspect(r.onderwerp.continuity); expireAt(Date.parse(flow.current().intent.expiresAt));
      }); },
      code: function () { return run(async function () {
        var r = await flow.code(); view.code(r.code);
        expireAt(Math.min(Date.parse(flow.current().intent.expiresAt), r.expiresAt));
      }); },
      close: function () { generation += 1; flow.conceal(); view.close(); render(); },
      restart: function () { clear(); return actions.open(); }
    };
    ['review', 'offer', 'accept', 'preview', 'apply', 'status', 'revoke'].forEach(function (name) {
      actions[name] = function () { return run(async function () { await flow[name](); view.code(''); }, ['status', 'revoke'].includes(name)); };
    });
    view = w.RTGWorkspaceDropView(o.host, o.runtime, actions);
    flow = w.RTGWorkspaceDropFlow({ snapshot: o.receiver.snapshot, apply: o.receiver.apply, onChange: render });
    function conceal() { changed(); if (!dead && document.hidden) { generation += 1; view.conceal(); flow.conceal(); } }
    function changed() { if (token() !== session) api.destroy(); }
    var api = { open: openReference, destroy: function () {
      if (dead) return; dead = true; clear(); flow.destroy(); view.destroy();
      document.removeEventListener('visibilitychange', conceal); w.removeEventListener('storage', changed); w.removeEventListener('focus', changed);
      if (mounted === api) mounted = null;
    } };
    document.addEventListener('visibilitychange', conceal); w.addEventListener('storage', changed); w.addEventListener('focus', changed);
    mounted = api;
    working = true; render();
    ready = availability(generation).catch(function () {}).then(function () { return history(generation); }).catch(function () {}).finally(function () { working = false; if (!dead) render(); });
    return api;
  }
  create.open = function (ref) { return mounted ? mounted.open(ref) : Promise.reject(unavailable()); };
  w.RTGWorkspaceDropPanel = create;
})(window);
