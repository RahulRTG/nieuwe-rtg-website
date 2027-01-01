/* Browserclient van het RTG Experience Kernel. Geen businesslogica: hij toont
   serverprojecties en stuurt actions altijd via preview + Action Broker. */
(function (w, d) {
  'use strict';
  if (w.RTGExperience) return;
  if (d.body && d.body.getAttribute('data-rtg-experience') === 'off') return;
  var token = null;
  try { token = localStorage.getItem('rtg_member_token'); } catch (e) {}
  var world = d.body && d.body.getAttribute('data-rtg-world');

  // Een geopend scherm blijft aan zijn oorspronkelijke identiteit gebonden.
  // Een wissel maakt ook vertraagde antwoorden en oude previews ongeldig.
  var vervallen = false;
  function sessieActueel() {
    var huidig = null;
    try { huidig = localStorage.getItem('rtg_member_token'); } catch (e) {}
    if (!vervallen && token && huidig === token) return true;
    vervallen = true;
    if (state) {
      state.bootstrap = null; state.actionEvidence = null; state.pending = null; state.flash = null;
      if (state.dialog) { state.dialog.close(); state.dialog.replaceChildren(); }
      if (state.trigger) { state.trigger.disabled = true; state.trigger.textContent = 'Open uw sessie opnieuw'; }
    }
    return false;
  }
  function sessieFout() { var e = new Error('Uw sessie is veranderd. Open dit scherm opnieuw.'); e.code = 'SESSION_CHANGED'; return e; }
  function api(pad, body) {
    if (!sessieActueel()) return Promise.reject(sessieFout());
    return fetch('/api/experience/' + pad, { method: 'POST', headers: {
      'Content-Type': 'application/json', Authorization: 'Bearer ' + token
    }, body: JSON.stringify(body || {}), keepalive: pad === 'resume' }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!sessieActueel()) throw sessieFout();
        if (!r.ok) { var fout = new Error(j.error || 'Er ging iets mis.');
          fout.status = r.status; fout.code = j.code; throw fout; }
        return j;
      });
    });
  }
  function element(tag, cls, tekst) {
    var e = d.createElement(tag); if (cls) e.className = cls;
    if (tekst != null) e.textContent = tekst; return e;
  }
  function idem() {
    return w.RTGId('xp');
  }

  var state = { bootstrap: null, actionEvidence: null, dialog: null, trigger: null,
    pending: null, flash: null, staleAttention: false };
  function statusTekst(p) {
    if (p.completeness.status !== 'COMPLETE') return { text: 'Beeld gedeeltelijk', mobile: '!', level: 'action' };
    if (p.attentionSummary.actionRequired) return { text: p.attentionSummary.actionRequired + ' vraagt actie', mobile: String(p.attentionSummary.actionRequired), level: 'action' };
    if (p.attentionSummary.open) return { text: p.attentionSummary.open + ' voor vandaag', mobile: String(p.attentionSummary.open), level: 'attention' };
    return { text: 'Actueel', mobile: '✓', level: 'quiet' };
  }
  function werkTriggerBij() {
    if (!state.trigger || !state.bootstrap) return;
    var s = statusTekst(state.bootstrap.projection);
    state.trigger.textContent = s.text; state.trigger.dataset.level = s.level;
    state.trigger.dataset.mobile = s.mobile;
    state.trigger.setAttribute('aria-label', s.text + ' · open context en aandacht');
  }
