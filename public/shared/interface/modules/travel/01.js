    /* De reismodule: verwerkt de uitkomst van een aanvraag en handelt de knoppen af. */
    function run(id, payload) { ctx.actions.run(id, payload).catch(function () {}); }
    function verwerk(uitkomst) {
      requestResult = uitkomst;
      if (uitkomst && uitkomst.type === 'received') ctx.events.publish('travel.request.received', {
        ref: uitkomst.application && uitkomst.application.ref || null, tripId: gekozen && gekozen.id || null
      });
      else if (uitkomst && uitkomst.type === 'uncertain') ctx.events.publish('travel.request.uncertain', { tripId: gekozen && gekozen.id || null });
      if (uitkomst && uitkomst.type === 'received') continuity.complete();
      teken();
    }
    var api = {
      actions: null,
      mount: function (body) {
        root = d.createElement('div'); root.className = 'rtg-module-travel'; body.appendChild(root);
        continuity.mount(); teken();
      },
      render: function (s, meta) { state = s; active = !!(meta && meta.active); if (s !== 'peek') { laadDossier(); laadCatalogus(); } teken(); },
      onDeactivate: function () { active = false; if (edge) edge.clear(); },
      onEvent: function (event) { suggestion = event.payload || null; ctx.state.set({ suggestion: suggestion }, 'driver-detected'); teken(); },
      handle: function (target) {
        var b = target && target.closest && target.closest('[data-rtg-travel-action]'); if (!b || !root.contains(b)) return false;
        var actie = b.dataset.rtgTravelAction, payload = actiePayload();
        if (actie === 'open') run('travel.open', {});
        else if (actie === 'open-flow') run('travel.request.open-flow', openFlowPayload());
        else if (actie === 'attach-driver' && suggestion) run('travel.driver.attach', suggestion);
        else if (actie === 'choose') { gekozen = vind(b.dataset.rtgTravelTrip); requestResult = null; draft = continuity.retain();
          if (gekozen) controller.open(gekozen); teken(); focusLater('[data-rtg-travel-input="date"]'); }
        else if (actie === 'back-catalog') run('travel.request.catalog', {});
        else if (actie === 'minus' || actie === 'plus') { draft.participants = Math.max(1, Math.min(20, draft.participants + (actie === 'plus' ? 1 : -1)));
          controller.edit(); continuity.touch(); teken(); }
        else if (actie === 'remember') run('travel.request.remember', { enabled: !!b.checked });
        else if (actie === 'edit') run('travel.request.edit', {});
        else if (actie === 'review') run('travel.request.review', payload);
        else if (actie === 'submit') run('travel.request.submit', payload);
        else if (actie === 'check') run('travel.request.check', { tripId: payload.tripId });
        else if (actie === 'status' && requestResult && requestResult.application) {
          run('travel.request.status', { ref: requestResult.application.ref });
        }
        return true;
      },
      destroy: function () {
        if (stop) stop.abort(); continuity.destroy();
        if (edge) edge.destroy(); root = null;
      }
    };
    continuity = w.RTGTravelContinuity({ context: ctx, draft: function () { return draft; },
      apply: function (value) { draft.date = value.date; draft.participants = value.participants; }, draw: teken,
      state: function () { return { trip: gekozen, phase: requestState.phase }; } });
    api.actions = w.RTGTravelActions({ context: ctx, controller: controller, continuity: continuity,
      trip: function () { return gekozen; }, find: vind, draw: teken, focus: focusLater,
      result: function (value) { requestResult = value; }, process: verwerk,
      currentResult: function () { return requestResult; },
      catalog: function () { gekozen = null; requestResult = null; continuity.reset(); draft = continuity.retain();
        teken(); focusLater('[data-rtg-travel-action="choose"]'); },
      attach: function (payload) {
        var attached = { conversationId: payload.conversationId, preview: String(payload.preview || '').slice(0, 180) };
        ctx.state.set({ suggestion: null, driverContext: attached }, 'driver-attached'); suggestion = null;
        ctx.events.publish('travel.driver.attached', attached); teken(); return { ok: true, driverContext: attached };
      } });
    return api;
  }));
})(window, document);
