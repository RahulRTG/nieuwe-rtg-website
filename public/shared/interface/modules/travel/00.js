/* TravelOS Living Module boven de bestaande Reisbureau-API. */
(function (w, d) {
  'use strict';
  var SDK = w.RTGModuleSDK; if (!SDK || !w.RTGTravelContinuity || !w.RTGTravelEdge || !w.RTGTravelActions) return;
  SDK.add(SDK.define({
    id: 'travel', name: 'Travel', version: '3.5.0', maturity: 'L4', runtime: { minVersion: '0.1.0' }, priority: 50,
    states: SDK.states, surfaces: { peek: true, panel: true, workspace: true, focus: true },
    capabilities: ['location.read', 'calendar.read', 'payments.request', 'notifications'],
    permissions: ['travel.read', 'travel.manage'], services: ['member', 'dom-reisbureau', 'mobiliteit', 'bk-reiswijzer'],
    actions: ['travel.open', 'travel.driver.attach', 'travel.request.review', 'travel.request.submit',
      'travel.request.check', 'travel.request.status', 'travel.request.open-flow', 'travel.request.edit', 'travel.request.catalog',
      'travel.request.remember'],
    assistant: { actions: [{ id: 'travel.open', kind: 'open' },
      { id: 'travel.request.catalog', kind: 'search' }, { id: 'travel.request.review', kind: 'propose' },
      { id: 'travel.request.open-flow', kind: 'open' }] },
    events: { publishes: ['travel.driver.attached', 'travel.loaded', 'travel.request.received', 'travel.request.uncertain'],
      subscribes: ['messages.driver-details.detected'] },
    state: { persistence: 'session', schema: 'travel.state.v1' }, performance: { peekBudgetKb: 40, panelBudgetKb: 150 }
  }, function (ctx) {
    var root, state = 'peek', dossier = null, catalogus = null, catalogusFout = '', suggestion = ctx.state.get().suggestion || null;
    var dossierBezig = false, catalogusBezig = false, requestResult = null, gekozen = null;
    var draft = { date: '', participants: 2, note: '' }, requestState = { phase: 'idle', busy: false };
    var active = false, continuity;
    var stop = typeof AbortController === 'function' ? new AbortController() : null;
    var controller = w.RTGTravelRequestController && w.RTGTravelRequestController.create({
      api: function (pad, body) { return ctx.request(pad, body, { signal: stop && stop.signal }); },
      sameSession: ctx.session && ctx.session.unchanged || function () { return false; },
      onChange: function (s, reden) {
        requestState = s;
        if (reden === 'submitting') ctx.setStatus('versturen', 'busy');
        else if (reden === 'uncertain') ctx.setStatus('uitkomst onbekend', 'warning');
        else if (reden === 'received') ctx.setStatus('ontvangen', 'ok');
        // Bij invoer alleen Edge verversen: de DOM bewaart cursor en focus.
        if (reden !== 'edit') teken(); else edgeSync();
      }
    });

    function laadDossier() {
      if (dossierBezig || dossier) return; dossierBezig = true; ctx.setStatus('laden', 'busy');
      ctx.request('/api/member/huis/dossier', {}, { signal: stop && stop.signal }).then(function (j) {
        dossier = j || {}; ctx.setStatus(dossier.reis ? 'live' : 'geen reis', dossier.reis ? 'ok' : 'quiet');
        ctx.events.publish('travel.loaded', { hasTrip: !!dossier.reis, openItems: Array.isArray(dossier.open) ? dossier.open.length : 0 });
      }).catch(function (e) { if (e.name !== 'AbortError') { dossier = {}; ctx.setStatus('offline', 'warning'); } })
        .finally(function () { dossierBezig = false; teken(); });
    }
    function laadCatalogus() {
      if (catalogusBezig || catalogus) return; catalogusBezig = true; catalogusFout = ''; teken();
      ctx.request('/api/reisbureau', {}, { signal: stop && stop.signal }).then(function (j) {
        catalogus = Array.isArray(j && j.reizen) ? j.reizen : [];
      }).catch(function (e) {
        if (e.name !== 'AbortError') { catalogus = []; catalogusFout = e.message || 'Het reisaanbod kon niet worden geladen.'; }
      }).finally(function () { catalogusBezig = false; teken(); });
    }
    function invoer() { return { date: draft.date, participants: draft.participants, note: draft.note }; }
    function vind(id) { return (catalogus || []).find(function (reis) { return reis.id === id; }); }
    function focusLater(selector) { Promise.resolve().then(function () { var n = root && root.querySelector(selector); if (n) n.focus(); }); }
    function actiePayload() { return Object.assign({ tripId: gekozen && gekozen.id || '' }, invoer()); }
    function openFlowPayload() { var saved = continuity.model(); return Object.assign({ tripId: gekozen && gekozen.id || '',
      remember: saved.remember, hasNote: !!draft.note }, continuity.fields()); }
    var edge = w.RTGTravelEdge && w.RTGTravelEdge({ instanceId: ctx.instanceId, run: ctx.actions.runBound, actionPayload: actiePayload,
      flowPayload: openFlowPayload, state: function () { return { trip: gekozen, phase: requestState.phase, request: requestResult }; } });
    function edgeSync() { if (edge) edge.sync(active, state); }
    function tekenAanvraag() {
      if (state === 'peek') return;
      if (!w.RTGTravelView) return;
      w.RTGTravelView.renderRequest(root, { controller: !!controller, catalog: catalogus, catalogLoading: catalogusBezig,
        catalogError: catalogusFout, trip: gekozen, draft: invoer(), phase: requestState.phase,
        busy: requestState.busy, result: requestResult, remember: continuity.model().remember,
        rememberBusy: continuity.model().busy }, function (veld, waarde) {
        draft[veld] = waarde; controller.edit(); continuity.touch();
      });
    }
    function teken() {
      if (!root) return; root.textContent = '';
      if (w.RTGTravelView) w.RTGTravelView.renderDossier(root, {
        suggestion: suggestion, dossier: dossier, dossierLoading: dossierBezig, state: state
      });
      tekenAanvraag(); edgeSync();
    }

