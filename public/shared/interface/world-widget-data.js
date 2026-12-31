/* Allowlisted, existing domain contracts. No arbitrary endpoint from a card.
   Reads coalesce in this module; task changes go through the Action Broker. */
(function (w) {
  'use strict';
  var sources = {
    rtmail: '/api/member/rtmail/vak', agenda: '/api/agenda/bereik', notities: '/api/notities/mijn', reizen: '/api/reis/reizen',
    foodcourt: '/api/foodcourt', table: '/api/member/rechterhand/table', attenties: '/api/member/rechterhand/attenties',
    verificatie: '/api/auth/me', geld: '/api/pay/overzicht', bestanden: '/api/bestanden/mijn',
    training: '/api/training', kantoor: '/api/kantoor/wereld', veilig: '/api/veiligheid', comm: '/api/comm/inbox',
    reisboek: '/api/member/rechterhand/reisboek', 'mijn-isolatie': '/api/isolatie/mijn'
  };
  var family = { 'foundation-agenda': '/api/foundation/gezin/agenda/bereik',
    'foundation-leren': '/api/rtf/leerling/dag', 'foundation-schrijven': '/api/rtf/leren/schrijfsels' };
  // Expliciete projecties van bestaande eigenaren. Geen endpointdetectie of
  // willekeurige JSON-weergave: alleen hieronder toegelaten velden gaan naar Edge.
  var overviews = {
    cellier: { path: '/api/member/rechterhand/cellier', list: 'flessen', title: 'naam', detail: ['domein', 'jaargang', 'staat'] },
    garderobe: { path: '/api/member/rechterhand/garderobe', list: 'stukken', title: 'naam', detail: ['categorie', 'merk', 'kleur'] },
    maison: { path: '/api/member/rechterhand/maison', list: 'taken', title: 'wat', detail: ['dag'], flag: 'klaar' },
    entourage: { path: '/api/member/rechterhand/entourage', list: 'gezelschap', title: 'naam', detail: ['band'], note: 'bron' },
    cercle: { path: '/api/member/rechterhand/cercle', list: 'clubs', title: 'naam', detail: ['stad'] },
    hangar: { path: '/api/member/rechterhand/hangar', list: 'toestellen', title: 'naam', detail: ['type', 'positie'] },
    'geld-logboek': { path: '/api/member/rechterhand/logboek', list: 'objecten', title: 'naam', detail: ['soort'] },
    'geld-mecenaat': { path: '/api/member/rechterhand/mecenaat', list: 'giften', title: 'doel', detail: ['thema', 'datum'] },
    'geld-nalatenschap': { path: '/api/member/rechterhand/nalatenschap', list: 'documenten', title: 'titel', detail: ['soort'] },
    doelen: { path: '/api/doelen', list: 'doelen', title: 'titel', detail: ['reden'] },
    medicijnen: { path: '/api/medicatie', list: 'middelen', title: 'naam', detail: [], note: 'uitleg' },
    voeding: { path: '/api/voeding', list: 'week', nested: 'maaltijden', title: 'wat', detail: ['op', 'label'], note: 'uitleg' },
    gedachten: { path: '/api/gedachten', list: 'notities', title: 'tekst', detail: ['op'], note: 'uitleg' },
    onderhoud: { path: '/api/home/onderhoud', list: 'meldingen', title: 'titel', detail: ['plek', 'status'] },
    loopbaan: { path: '/api/carriere/ledger/mijn', list: 'feiten', title: 'wat', detail: ['op', 'kapitaal'], revoked: 'ingetrokken' }
  };
  Object.keys(overviews).forEach(function (id) { sources[id] = overviews[id].path; });
  function overview(id, data) {
    var spec = overviews[id]; if (!spec) return null;
    function list(value) { if (!Array.isArray(value)) throw new Error('invalid-widget-data'); return value; }
    function record(value) { if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('invalid-widget-record'); return value; }
    function scalar(value) {
      if (value == null) return '';
      if (typeof value !== 'string' && typeof value !== 'number') throw new Error('invalid-widget-field');
      return String(value);
    }
    var rows = list(record(data)[spec.list]);
    if (spec.nested) rows = rows.flatMap(function (x) { return list(record(x)[spec.nested]); });
    var shown = rows.slice(0, 3).map(function (item) {
      var x = record(item), title = scalar(x[spec.title]);
      if (!title.trim()) throw new Error('missing-widget-title');
      var status = null;
      if (spec.flag) {
        if (typeof x[spec.flag] !== 'boolean') throw new Error('invalid-widget-state');
        status = x[spec.flag] ? 'completed' : 'openTask';
      }
      if (spec.revoked && x[spec.revoked]) status = 'revoked';
      return { title: title.slice(0, 180), detail: spec.detail.map(function (key) { return scalar(x[key]); }).filter(Boolean).join(' · ').slice(0, 240), status: status };
    });
    return { rows: shown, more: rows.length > shown.length, note: spec.note ? scalar(data[spec.note]) : '' };
  }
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
    previewAvailable: previewAvailable, overview: overview, overviewIds: Object.keys(overviews),
    supports: function (id) { return Object.prototype.hasOwnProperty.call(sources, id) || Object.prototype.hasOwnProperty.call(family, id); }, date: date,
    definition: function () {
      return w.RTGModuleSDK.define({ id: 'desktop.widgets', title: 'Widgets', maturity: 'L3', pinned: true,
        capabilities: ['widgets.read', 'notes.update'], services: ['agenda', 'notities', 'kern-comm', 'tg-account', 'rtmail'],
        actions: ['desktop.widget.read', 'desktop.task.check'], permissions: [], state: { persistence: 'session' }
      }, function (ctx) {
        var cache = Object.create(null), pending = Object.create(null), controller = new AbortController();
        var current = scope(), generation = 0, destroyed = false, writes = Object.create(null), uncertain = new Set();
        function invalidate() {
          current = scope(); generation++; cache = Object.create(null); pending = Object.create(null); writes = Object.create(null); uncertain.clear();
        }
        function storage(e) { if (e.key == null || e.key === 'rtf_sessie') invalidate(); }
        // Reuse the session lifecycle; the frame already reloads on these events.
        w.addEventListener('rtf-session-changed', invalidate);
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
          if (pending[key]) return pending[key];
          var body = id === 'agenda' || id === 'foundation-agenda' ? { van: date(offset), tot: date(offset + 6) } : id === 'rtmail' ? { map: 'in', limit: 3 } : {};
          var job = family[id] ? ctx.services.familyRequest(family[id], body) :
            ctx.request(sources[id], body, { signal: controller.signal });
          var task = job.then(function (j) { stillCurrent(); var data = Object.assign({}, j, { widgetReadAt: Date.now() });
            cache[key] = { at: data.widgetReadAt, data: data }; return data; })
            .finally(function () { if (pending[key] === task) delete pending[key]; });
          pending[key] = task; return task;
        }
        function changeTask(p) {
          function valid() { return !destroyed && ctx.session && typeof ctx.session.unchanged === 'function' && ctx.session.unchanged() && current === scope(); }
          if (!valid()) return Promise.reject(changed());
          var key = JSON.stringify([p.id, p.index]), epoch = generation;
          function fail(outcome) { var e = new Error(outcome === 'unknown' ? 'task-outcome-unknown' : 'task-change-pending'); e.outcome = outcome; return e; }
          if (uncertain.has(key)) return Promise.reject(fail('unknown'));
          if (writes[key]) return writes[key].af === p.af ? writes[key].promise : Promise.reject(fail('blocked'));
          var body = { id: p.id, index: p.index, af: p.af }, sent = false;
          var job = Promise.resolve().then(function () {
            if (!valid() || epoch !== generation) throw changed();
            sent = true; return ctx.request('/api/notities/vink', body, { signal: controller.signal });
          }).then(function (j) {
            if (!valid() || epoch !== generation) throw changed();
            if (!j || j.ok !== true) throw fail('unknown');
            return j;
          }).catch(function (e) {
            var known = !sent || (e.status >= 400 && e.status < 500 && e.status !== 408);
            if (!e.outcome) e.outcome = known ? 'blocked' : 'unknown';
            if (e.outcome === 'unknown' && valid() && epoch === generation) uncertain.add(key);
            throw e;
          }).finally(function () {
            if (epoch === generation) { delete cache['notities:0']; if (writes[key] && writes[key].promise === job) delete writes[key]; }
          });
          writes[key] = { af: p.af, promise: job }; return job;
        }
        return { actions: {
          'desktop.widget.read': { validate: function (p) { return !!p && w.RTGWidgetData.supports(p.id); }, run: read },
          'desktop.task.check': { audit: true, validate: function (p) {
            return !!p && typeof p.id === 'string' && Number.isInteger(p.index) && p.index >= 0 && typeof p.af === 'boolean';
          }, run: changeTask }
        }, destroy: function () { destroyed = true; invalidate(); controller.abort();
          w.removeEventListener('rtf-session-changed', invalidate); w.removeEventListener('storage', storage); } };
      });
    }
  };
})(window);
