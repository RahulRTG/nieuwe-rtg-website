/* Hervatten blijft bij het eigen trainingsschema. Alleen een bronverwijzing
   gaat naar Edge; vrije instructies, coach en metingen blijven bij de app. */
(function (w, d) {
  'use strict';
  var chosen = new URL(w.location.href).searchParams.get('training'), object = null, busy = false, uncertain = false;
  function token() { try { return w.localStorage.getItem('rtg_member_token') || ''; } catch (e) { return ''; } }
  var original = token();
  function current() { return !!original && original === token(); }
  function publish() {
    if (!current()) object = null;
    if (w.RTGAdaptief) w.RTGAdaptief.context({ bron: 'training.werkstuk', titel: 'Training', object: object, acties: [] });
  }
  function clear() { object = null; publish(); }
  function valid(data) {
    return data && data.ok === true && !data.error && Array.isArray(data.schema) &&
      Array.isArray(data.vandaagOpSchema) && Array.isArray(data.gedaan);
  }
  function unavailable() {
    clear();
    ['vandaag', 'schema', 'log'].forEach(function (id) {
      var el = d.getElementById(id); if (el) el.textContent = id === 'vandaag' ? 'Controleer uw schema opnieuw.' : '';
    });
    d.querySelectorAll('[data-deed],[data-weg]').forEach(function (b) { b.disabled = true; });
  }
  w.RTGTrainingWerkstuk = {
    selected: chosen !== null, current: current, clear: clear,
    project: function (data) {
      if (!current() || !valid(data)) { clear(); return null; }
      if (chosen === null) { clear(); return data; }
      var source = /^[a-f0-9]{8}$/.test(chosen) && data.schema.find(function (x) { return x && x.id === chosen; });
      if (!source) { clear(); return null; }
      object = { soort: 'training', id: source.id }; publish();
      return Object.assign({}, data, { schema: [source],
        vandaagOpSchema: data.vandaagOpSchema.filter(function (x) { return x && x.id === chosen; }), gedaan: [] });
    },
    api: function (path, body) {
      body = body || {};
      var write = path !== '/api/training';
      if (!current()) { unavailable(); return Promise.reject(new Error('Uw sessie is veranderd. Open uw schema opnieuw.')); }
      if (write && (busy || uncertain)) return Promise.reject(new Error('Controleer uw schema opnieuw voordat u nog iets noteert.'));
      if (write && chosen !== null && (!object ||
          !(path === '/api/training/deed' && body.schemaId === chosen || path === '/api/training/weg' && body.id === chosen)))
        return Promise.reject(new Error('Deze handeling hoort niet bij de gekozen training.'));
      if (write) busy = true;
      return Promise.resolve().then(function () {
        if (!current()) throw new Error('Uw sessie is veranderd. Open uw schema opnieuw.');
        return w.Veilig.api(path, body);
      }).then(function (data) {
        if (!current()) throw new Error('Uw sessie is veranderd. Open uw schema opnieuw.');
        if (!valid(data)) throw new Error('Geen bevestiging ontvangen. Controleer uw schema opnieuw.');
        if (path === '/api/training/deed' && body.schemaId &&
            !data.vandaagOpSchema.some(function (x) { return x && x.id === body.schemaId && x.gedaan === true; }))
          throw new Error('De gekozen training is niet bevestigd. Controleer uw schema opnieuw.');
        if (path === '/api/training/weg' && data.schema.some(function (x) { return x && x.id === body.id; }))
          throw new Error('Het verwijderen is niet bevestigd. Controleer uw schema opnieuw.');
        if (write) d.dispatchEvent(new CustomEvent('rtg-widget-changed', { detail: { id: 'training' } }));
        else uncertain = false;
        return data;
      }).catch(function (e) {
        if (write) uncertain = true;
        unavailable(); throw e;
      }).finally(function () { if (write) busy = false; });
    }
  };
  d.addEventListener('DOMContentLoaded', publish, { once: true });
  w.addEventListener('storage', function () { if (!current()) unavailable(); });
})(window, document);
