/* Eigen relatieaantekeningen blijven in het eigen dossier, los van sociale personen. */
(function (w, d) {
  'use strict';
  w.RTGAttentieWerkstuk = function (raw) {
    function token() { try { return w.localStorage.getItem('rtg_member_token') || ''; } catch (e) { return ''; } }
    var original = token(), busy = false, uncertain = false, object = null, baseline = {}, generation = 0;
    function current() { return !!original && original === token(); }
    function publish(id) {
      generation++;
      object = current() && /^[a-f0-9]{8}$/.test(id || '') ? { soort: 'attentie', id: id } : null;
      if (w.RTGAdaptief) w.RTGAdaptief.context({ bron: 'sociaal.attenties', titel: 'Aandacht', object: object, acties: [] });
    }
    function capture(ids) {
      var out = {};
      d.querySelectorAll('#main input[id],#main select[id],#main textarea[id]').forEach(function (el) {
        if (!ids || ids.includes(el.id)) out[el.id] = el.value;
      }); return out;
    }
    function unavailable() {
      publish(null);
      if (!current()) { var main = d.getElementById('main'); if (main) main.textContent = 'Uw sessie is veranderd. Open Aandacht opnieuw.'; }
      d.querySelectorAll('#rAdd,#rBewaar,#rWeg,#gAdd,[data-g]').forEach(function (b) { b.disabled = true; });
    }
    d.addEventListener('DOMContentLoaded', function () { publish(object && object.id); }, { once: true });
    return {
      current: current, publish: publish, unavailable: unavailable, capture: capture,
      dirty: function (submitted) {
        var now = capture(), kept = {};
        Object.keys(now).forEach(function (id) {
          var prior = submitted && Object.prototype.hasOwnProperty.call(submitted, id) ? submitted[id] : baseline[id];
          if (now[id] !== prior) kept[id] = now[id];
        }); return kept;
      },
      restore: function (kept) {
        baseline = capture();
        Object.keys(kept).forEach(function (id) { var el = d.getElementById(id); if (el) el.value = kept[id]; });
      },
      api: async function (path, body) {
        var write = path.indexOf('attenties/') === 0, scope = generation;
        if (!current()) { unavailable(); throw new Error('Uw sessie is veranderd. Open Aandacht opnieuw.'); }
        if (write && (busy || uncertain)) throw new Error('Controleer uw dossier opnieuw voordat u verder bewaart.');
        if (write) busy = true;
        try {
          var data = await raw(path, body);
          if (!current()) throw new Error('Uw sessie is veranderd. Open Aandacht opnieuw.');
          if (!data || data.error || data.ok === false || (write && data.ok !== true)) throw new Error('Geen bevestiging ontvangen. Controleer uw dossier opnieuw.');
          if (path === 'attenties') {
            if (!Array.isArray(data.relaties) || !Array.isArray(data.banden) || !Array.isArray(data.aankomend)) throw new Error('Het dossier kon niet volledig worden gelezen.');
            if (scope === generation) uncertain = false;
          }
          if (write) d.dispatchEvent(new CustomEvent('rtg-widget-changed', { detail: { id: 'attenties' } }));
          return data;
        } catch (e) { if (write) uncertain = true; if (path !== 'ai' && (scope === generation || !current())) unavailable(); throw e; }
        finally { if (write) busy = false; }
      }
    };
  };
})(window, document);
