/* Allowlisted, existing domain contracts. No arbitrary endpoint from a card.
   Reads coalesce in this module; task changes go through the Action Broker. */
(function (w) {
  'use strict';
  var sources = {
    agenda: '/api/agenda/bereik', notities: '/api/notities/mijn', reizen: '/api/reis/reizen',
    foodcourt: '/api/foodcourt', table: '/api/member/rechterhand/table', attenties: '/api/member/rechterhand/attenties',
    verificatie: '/api/auth/me', geld: '/api/pay/overzicht', bestanden: '/api/bestanden/mijn',
    training: '/api/training', kantoor: '/api/kantoor/wereld', veilig: '/api/veiligheid', comm: '/api/comm/inbox',
    reisboek: '/api/member/rechterhand/reisboek', 'mijn-isolatie': '/api/isolatie/mijn',
    onderneming: '/api/onderneming/mijn'
  };
  var family = { 'foundation-agenda': '/api/foundation/gezin/agenda/bereik',
    'foundation-leren': '/api/rtf/leerling/dag', 'foundation-schrijven': '/api/rtf/leren/schrijfsels' };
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
  function confirmed(data) {
    if (!data || typeof data !== 'object' || Array.isArray(data) || data.ok === false || data.error ||
        typeof data.status === 'number' && data.status >= 400) {
      var error = new Error('invalid-widget-response');
      if (data && (data.status === 401 || data.status === 403)) error.status = data.status;
      throw error;
    }
    return data;
  }
  w.RTGWidgetData = {
    /* Hoort een serverhandeling (/api/pay/...) bij de bron van deze widget? */
    bijPad: function (id, pad) { var deel = function (p) { return String(p || '').split('/')[2]; };
      return !!sources[id] && deel(pad) === deel(sources[id]) && ['member', 'auth'].indexOf(deel(pad)) < 0; },
    previewAvailable: previewAvailable,
    supports: function (id) { return Object.prototype.hasOwnProperty.call(sources, id) || Object.prototype.hasOwnProperty.call(family, id); }, date: date,
    definition: function () {
      return w.RTGModuleSDK.define({ id: 'desktop.widgets', title: 'Widgets', maturity: 'L3', pinned: true,
        capabilities: ['widgets.read', 'notes.update'], services: ['agenda', 'notities', 'kern-comm', 'tg-account'],
        actions: ['desktop.widget.read', 'desktop.task.check'], permissions: [], state: { persistence: 'session' }
      }, function (ctx) {
        var cache = Object.create(null), pending = Object.create(null), controller = new AbortController();
        var current = scope(), generation = 0, destroyed = false, taskState = 'ready', taskEpoch = 0;
        function discardNotes() {
          taskEpoch++;
          [cache, pending].forEach(function (map) { Object.keys(map).forEach(function (key) { if (key.indexOf('notities:') === 0) delete map[key]; }); });
        }
        function invalidate() {
          current = scope(); generation++; cache = Object.create(null); pending = Object.create(null);
        }
        function storage(e) { if (e.key == null || e.key === 'rtf_sessie') invalidate(); }
        // Reuse the session lifecycle; the frame already reloads on these events.
        w.addEventListener('rtf-session-changed', invalidate);
        w.addEventListener('storage', storage);
        function read(p) {
          if (destroyed) return Promise.reject(changed());
          if (current !== scope()) invalidate();
          var epoch = generation, noteEpoch = taskEpoch;
          if (p.id === 'notities' && taskState === 'pending') return Promise.reject(new Error('task-busy'));
          function stillCurrent() {
            if (destroyed || epoch !== generation || current !== scope()) throw changed();
            if (p.id === 'notities' && noteEpoch !== taskEpoch) throw new Error('stale-task-read');
            // Family sources have their own profile boundary above. Member
            // sources must retain the identity captured by the existing runtime.
            if (!family[p.id] && !(ctx.session && typeof ctx.session.unchanged === 'function' && ctx.session.unchanged())) throw changed();
          }
          try { stillCurrent(); } catch (e) { return Promise.reject(e); }
          if (!previewAvailable(p.id)) {
            var unavailable = new Error('Leerlingwerk is alleen beschikbaar voor een leerlingprofiel met bevestigde leeftijd.');
            unavailable.status = 403; return Promise.reject(unavailable);
          }
          var id = p.id, offset = Math.max(0, Math.min(30, Number(p.offset) || 0)), key = id + ':' + offset;
          if (p.fresh) delete cache[key];
          if (cache[key] && Date.now() - cache[key].at < 30000) return Promise.resolve(cache[key].data).then(function (data) { stillCurrent(); return data; });
          if (pending[key] && (!p.fresh || pending[key].fresh)) return pending[key].task;
          var body = id === 'agenda' || id === 'foundation-agenda' ? { van: date(offset), tot: date(offset + 6) } : {};
          var job = family[id] ? ctx.services.familyRequest(family[id], body) :
            ctx.request(sources[id], body, { signal: controller.signal });
          /* Eerst welke onderneming van u is, dan haar dagbeeld; de server toetst beide. */
          if (id === 'onderneming') job = job.then(function (j) { var eigen = (j.ondernemingen || [])[0];
            return eigen ? ctx.request('/api/onderneming/dagbeeld', { id: eigen.id }, { signal: controller.signal }) : { geen: true }; });
          var entry = { fresh: !!p.fresh };
          var task = job.then(function (j) { stillCurrent(); confirmed(j);
            if (id === 'notities') {
              if (taskState === 'reload') {
                if (!Array.isArray(j.eigen) || j.gedeeld != null && !Array.isArray(j.gedeeld)) throw new Error('invalid-task-read');
                taskState = 'ready';
              }
            }
            var data = Object.assign({}, j, { widgetReadAt: Date.now() });
            if (pending[key] === entry) cache[key] = { at: data.widgetReadAt, data: data }; return data; })
            .finally(function () { if (pending[key] === entry) delete pending[key]; });
          entry.task = task; pending[key] = entry; return task;
        }
        return { actions: {
          'desktop.widget.read': { validate: function (p) { return !!p && w.RTGWidgetData.supports(p.id); }, run: read },
          'desktop.task.check': { audit: true, validate: function (p) {
            return !!p && typeof p.id === 'string' && Number.isInteger(p.index) && p.index >= 0 && typeof p.af === 'boolean' && Number.isSafeInteger(p.revisie) && p.revisie >= 0;
          }, run: function (p) {
            if (destroyed || !(ctx.session && ctx.session.unchanged && ctx.session.unchanged())) return Promise.reject(changed());
            if (taskState !== 'ready') return Promise.reject(new Error('task-reread-required'));
            taskState = 'pending'; discardNotes();
            return ctx.request('/api/notities/vink', { id: p.id, index: p.index, af: p.af, revisie: p.revisie }, { signal: controller.signal })
              .then(function (j) {
                if (destroyed || !ctx.session.unchanged()) throw changed();
                confirmed(j);
                if (j.ok !== true || !Number.isSafeInteger(j.revisie) || j.revisie !== p.revisie + 1) throw new Error('unconfirmed-task');
                return j;
              }).finally(function () { taskState = 'reload'; discardNotes(); }); } }
        }, destroy: function () { destroyed = true; invalidate(); controller.abort();
          w.removeEventListener('rtf-session-changed', invalidate); w.removeEventListener('storage', storage); } };
      });
    }
  };
})(window);
