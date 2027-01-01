  function date(day) { var x = new Date(); x.setDate(x.getDate() + (day || 0));
    return [x.getFullYear(), String(x.getMonth() + 1).padStart(2, '0'), String(x.getDate()).padStart(2, '0')].join('-'); }
  function session() { return w.Sessie && w.Sessie.huidig(); }
  // Presentation only: the server remains the authority. The lesson preview
  // belongs to a confirmed child profile, not every visitor of FoundationOS.
  function previewAvailable(id) {
    if (id !== 'foundation-leren') return true;
    var s = session(), p = s && s.profiel;
    return !!(s && s.code && s.token && p && p.rol === 'kind' && p.leeftijdBevestigd === true && !p.gast);
  }
  function scope() {
    var s = session(), p = s && s.profiel;
    return JSON.stringify([s && s.code, s && s.token, p && p.id, p && p.rol, p && p.leeftijdBevestigd, p && p.gast]);
  }
  function changed() { var e = new Error('signed-out'); e.status = 401; return e; }
  w.RTGWidgetData = {
    previewAvailable: previewAvailable, overview: overview, overviewIds: Object.keys(overviews), familyRequest: familyRequest,
    sourceKind: function(id) { return partnerSources[id] ? partnerSources[id].identity : family[id] ? 'family' : sources[id] ? 'member' : null; },
    supports: function (id) { return Object.prototype.hasOwnProperty.call(sources, id) || Object.prototype.hasOwnProperty.call(family, id); }, date: date,
    definition: function () {
      return w.RTGModuleSDK.define({ id: 'desktop.widgets', title: 'Widgets', maturity: 'L3', pinned: true,
        capabilities: ['widgets.read', 'notes.update'], services: ['agenda', 'notities', 'kern-comm', 'tg-account', 'rtmail'],
        actions: ['desktop.widget.read', 'desktop.task.check', 'desktop.task.inspect'], permissions: [], state: { persistence: 'session' }
      }, function (ctx) {
        var cache = new Map(), pending = Object.create(null), controller = new AbortController(), writeController = new AbortController(), boundedRead = readBudget();
        var roleIdentities = Object.create(null);
        function roleIdentity(id) {
          var role=partnerSources[id].identity, keys={supplier:'rtg_sup_token',office:'rtg_office_token'};
          if (!keys[role]) throw new Error('unknown-widget-identity');
          if (!roleIdentities[role]) roleIdentities[role]=w.RTGIdentityRuntime({tokenKey:keys[role],actor:{type:role}});
          return roleIdentities[role];
        }
        var current = scope(), generation = 0, destroyed = false, writes = Object.create(null), uncertain = new Set();
        function invalidate() {
          controller.abort(); controller = new AbortController();
          current = scope(); generation++; cache.clear(); pending = Object.create(null);
          if (!memberCurrent()) writeController.abort();
        }
        function memberCurrent() { return !destroyed && ctx.session && typeof ctx.session.unchanged === 'function' && ctx.session.unchanged(); }
        function sessionChanged() {
          if (current !== scope() || !memberCurrent() || Object.keys(roleIdentities).some(function(role){return !roleIdentities[role].sameSession();})) invalidate();
        }
        function storage(e) { if (e.key == null || /(?:token|sessie|session)/i.test(e.key || '')) sessionChanged(); }
        // Reuse the session lifecycle; the frame already reloads on these events.
        w.addEventListener('rtf-session-changed', sessionChanged);
        w.addEventListener('pageshow', sessionChanged);
        w.addEventListener('storage', storage);
        function read(p) {
          if (destroyed) return Promise.reject(changed());
          if (!p || !w.RTGWidgetData.supports(p.id)) return Promise.reject(new Error('unsupported-widget'));
          if (current !== scope()) invalidate();
          var epoch = generation;
          function stillCurrent() {
            if (destroyed || epoch !== generation || current !== scope()) throw changed();
            // Family sources have their own profile boundary above. Member
            // sources must retain the identity captured by the existing runtime.
            if (partnerSources[p.id]) { if (!roleIdentity(p.id).sameSession()) throw changed(); }
            else if (!family[p.id] && !(ctx.session && typeof ctx.session.unchanged === 'function' && ctx.session.unchanged())) throw changed();
          }
          try { stillCurrent(); } catch (e) { return Promise.reject(e); }
          if (!previewAvailable(p.id)) {
            var unavailable = new Error('Leerlingwerk is alleen beschikbaar voor een leerlingprofiel met bevestigde leeftijd.');
            unavailable.status = 403; return Promise.reject(unavailable);
          }
          var id = p.id, offset = Math.max(0, Math.min(30, Number(p.offset) || 0));
          var body = id === 'agenda' || id === 'foundation-agenda' ? { van: date(offset), tot: date(offset + 6) } : id === 'rtmail' ? { map: 'in', limit: 3 } : {};
          if (overviews[id] && overviews[id].body) body = Object.assign({}, overviews[id].body);
          // Alleen identieke leesvragen binnen dezelfde bevoegdheid delen werk.
          // De projectie blijft per widget; bron, huis en periode horen bij de sleutel.
          var key = JSON.stringify([w.RTGWidgetData.sourceKind(id), family[id] || sources[id], body]);
          if (p.fresh) cache.delete(key);
          var cached = cacheRead(cache, key);
          if (cached) return Promise.resolve(cached).then(function (data) { stillCurrent(); return data; });
          if (pending[key]) return pending[key];
          var signal = controller.signal;
          var job = boundedRead(function () {
            stillCurrent();
            return partnerSources[id] ? roleIdentity(id).request(sources[id], body, { signal: signal }) : family[id] ? ctx.services.familyRequest(family[id], body, { signal: signal }) :
              ctx.request(sources[id], body, { signal: signal });
          }, signal);
          // Deze redactieleespoort gebruikt 409 voor ontbrekende bevoegdheid.
          // Normaliseer alleen dat expliciete contract: oude data moet verdwijnen.
          if(partnerSources[id] && partnerSources[id].deniedStatus) job=job.catch(function(e){
            if(e.status===partnerSources[id].deniedStatus)e.status=403;throw e;
          });
          var task = job.catch(function (e) { stillCurrent(); throw e; }).then(function (j) { stillCurrent(); var data = Object.assign({}, j, { widgetReadAt: Date.now() });
            cacheWrite(cache, key, data); return data; })
            .finally(function () { if (pending[key] === task) delete pending[key]; });
          pending[key] = task; return task;
        }
        function changeTask(p) {
          // Taakmutaties behoren aan het lid. Een gezins- of partnerwissel
          // mag hun lopende of onbekende uitkomst niet vergeten.
          function valid() { return memberCurrent(); }
          if (!valid()) return Promise.reject(changed());
          var key = JSON.stringify([p.id, p.index]);
          function fail(outcome) { var e = new Error(outcome === 'unknown' ? 'task-outcome-unknown' : 'task-change-pending'); e.outcome = outcome; return e; }
          if (uncertain.has(key)) return Promise.reject(fail('unknown'));
          if (writes[key]) return writes[key].af === p.af ? writes[key].promise : Promise.reject(fail('blocked'));
          var body = { id: p.id, index: p.index, af: p.af }, sent = false;
          var job = Promise.resolve().then(function () {
            if (!valid()) throw changed();
            sent = true; return ctx.request('/api/notities/vink', body, { signal: writeController.signal });
          }).then(function (j) {
            if (!valid()) throw changed();
            if (!j || j.ok !== true) throw fail('unknown');
            return j;
          }).catch(function (e) {
            var known = !sent || (e.status >= 400 && e.status < 500 && e.status !== 408);
            if (!e.outcome) e.outcome = known ? 'blocked' : 'unknown';
            if (e.outcome === 'unknown' && valid()) uncertain.add(key);
            throw e;
          }).finally(function () {
            if (valid()) { cache.delete(JSON.stringify(['member', sources.notities, {}])); if (writes[key] && writes[key].promise === job) delete writes[key]; }
          });
          writes[key] = { af: p.af, promise: job }; return job;
        }
        return { actions: {
          'desktop.widget.read': { validate: function (p) { return !!p && w.RTGWidgetData.supports(p.id); }, run: read },
          'desktop.task.inspect': { validate: function (p) {
            return !!p && typeof p.id === 'string' && Number.isInteger(p.index) && p.index >= 0 && typeof p.text === 'string';
          }, run: function (p) {
            var key = JSON.stringify([p.id, p.index]);
            if (!uncertain.has(key)) return Promise.reject(new Error('task-not-uncertain'));
            return read({ id: 'notities', fresh: true }).then(function (j) {
              if (destroyed || !ctx.session.unchanged() || current !== scope()) throw changed();
              var notes = (j.eigen || []).concat(j.gedeeld || []), note = notes.find(function (n) { return n.id === p.id && !n.archief; });
              var item = note && note.items && note.items[p.index];
              if (!item || item.t !== p.text || typeof item.af !== 'boolean') throw new Error('task-changed');
              // Dit bevestigt alleen de ACTUELE bronstand, niet wie de wijziging
              // uitvoerde. Inspectie verstuurt nooit een schrijfverzoek.
              uncertain.delete(key); return { ok: true, observed: item.af, executed: false };
            });
          } },
          'desktop.task.check': { audit: true, validate: function (p) {
            return !!p && typeof p.id === 'string' && Number.isInteger(p.index) && p.index >= 0 && typeof p.af === 'boolean';
          }, run: changeTask }
        }, destroy: function () { destroyed = true; invalidate(); controller.abort();
          writeController.abort(); writes = Object.create(null); uncertain.clear();
          w.removeEventListener('rtf-session-changed', sessionChanged); w.removeEventListener('pageshow', sessionChanged); w.removeEventListener('storage', storage); } };
      });
    }
  };
})(window);
