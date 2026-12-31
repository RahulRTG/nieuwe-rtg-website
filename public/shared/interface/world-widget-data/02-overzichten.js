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
    function field(obj,key) { return key.split('.').reduce(function(value,part) { return value == null ? undefined : record(value)[part]; },obj); }
    var value = field(record(data),spec.list);
    if (value === undefined) throw new Error('invalid-widget-data');
    var rows = spec.single ? (value === null ? [] : [record(value)]) : list(value);
    var partial = (spec.partialLists || []).reduce(function(yes,key){return list(field(data,key)).length > 0 || yes;},false);
    if(spec.degraded){if(typeof data[spec.degraded]!=='boolean')throw new Error('invalid-widget-availability');partial=partial || data[spec.degraded];}
    if(spec.available){if(typeof data[spec.available]!=='boolean')throw new Error('invalid-widget-availability');partial=partial || !data[spec.available];}
    if (spec.nested) rows = rows.flatMap(function (x) { return list(record(x)[spec.nested]); });
    var shown = rows.slice(0, 3).map(function (item) {
      var x = record(item), title = scalar(field(x,spec.title));
      if (!title.trim()) throw new Error('missing-widget-title');
      var status = null;
      if (spec.flag) {
        if (typeof x[spec.flag] !== 'boolean') throw new Error('invalid-widget-state');
        status = x[spec.flag] ? 'completed' : 'openTask';
      }
      if (spec.state) {
        if(typeof x[spec.state.field]!=='boolean')throw new Error('invalid-widget-state');
        status=x[spec.state.field]?spec.state.yes:spec.state.no;
      }
      if (spec.revoked && x[spec.revoked]) status = 'revoked';
      return { title: title.slice(0, 180), detail: spec.detail.map(function (key) {
        var value=scalar(field(x,key));
        if (!value || !(spec.dates || []).includes(key)) return value;
        var stamp=new Date(value);if(Number.isNaN(stamp.getTime()))throw new Error('invalid-widget-date');
        return new Intl.DateTimeFormat(w.document && w.document.documentElement.lang || 'nl',
          {day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'}).format(stamp);
      }).filter(Boolean).join(' · ').slice(0, 240), status: status };
    });
    return { rows: shown, context: spec.context || null, partial: partial, more: rows.length > shown.length, note: spec.note ? scalar(data[spec.note]) : '' };
  }
