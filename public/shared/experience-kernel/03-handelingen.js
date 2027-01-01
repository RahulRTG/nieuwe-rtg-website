  /* Preview, bevestiging, bronverversing en gedeelde schermingang. */
  function vernieuwAandacht(knop) {
    knop.disabled = true; knop.textContent = 'Vernieuwen…';
    return laad(state.bootstrap.currentContext.id).then(function () {
      state.flash = 'Dit aandachtspunt is gewijzigd. Bekijk de actuele informatie en bevestig opnieuw.';
      tekenDialog();
    }, function () {
      state.flash = 'Dit aandachtspunt is gewijzigd. De actuele informatie kon niet worden opgehaald. Vernieuw aandacht om verder te gaan.';
      tekenDialog();
    });
  }
  function aandachtGewijzigd(knop) {
    state.pending = null; state.staleAttention = true; return vernieuwAandacht(knop);
  }
  function bevestig(a, knop) {
    if (state.staleAttention) { vernieuwAandacht(knop); return; }
    if (!state.pending || state.pending.attentionId !== a.id) {
      knop.disabled = true;
      api('intent/preview', { intent: 'attention.acknowledge', version: 1,
        contextId: state.bootstrap.currentContext.id,
        parameters: { world: state.bootstrap.currentWorld, attentionId: a.id }
      }).then(function (r) {
        if (!a.revision || (r.preview.parameters || {}).attentionRevision !== a.revision)
          return aandachtGewijzigd(knop);
        state.pending = { attentionId: a.id, previewId: r.preview.id, idem: idem() };
        knop.disabled = false; knop.dataset.confirm = '1'; knop.textContent = 'Bevestig gezien';
      }).catch(function (e) {
        if (e.code === 'STALE_ATTENTION') return aandachtGewijzigd(knop);
        knop.disabled = false; knop.textContent = e.message;
      });
      return;
    }
    knop.disabled = true; knop.textContent = 'Vastleggen…';
    var pending = state.pending;
    api('intent/execute', { previewId: pending.previewId,
      idempotencyKey: pending.idem, confirmed: true }).then(function () {
      state.pending = null; return laad(state.bootstrap.currentContext.id);
    }).then(function () { tekenDialog(); }).catch(function (e) {
      if (e.code === 'STALE_ATTENTION' && state.pending === pending) return aandachtGewijzigd(knop);
      knop.disabled = false; knop.textContent = e.message;
    });
  }
  function bewaarResume() {
    if (!state.bootstrap || !state.bootstrap.currentContext) return;
    api('resume', { world: state.bootstrap.currentWorld, contextId: state.bootstrap.currentContext.id,
      surface: location.pathname }).catch(function () {});
  }
  function laad(contextId) {
    return api('bootstrap', { world: world, contextId: contextId }).then(function (b) {
      state.bootstrap = b; state.staleAttention = false; werkTriggerBij();
      return api('evidence', { limit: 5 }).then(function (e) { state.actionEvidence = e; return b; },
        function (e) { if (!sessieActueel()) throw sessieFout(); state.actionEvidence = null; return b; });
    });
  }
  function beschikbaar() { return !!world && sessieActueel() && !!state.bootstrap; }
  function open() {
    if (!beschikbaar()) return false;
    tekenDialog();
    if (state.dialog.showModal) state.dialog.showModal(); else state.dialog.setAttribute('open', '');
    return true;
  }
  function menuActie() {
    if (!beschikbaar()) return null;
    var label = w.RTGi18n && w.RTGi18n.t ? w.RTGi18n.t('menu.context', 'Context en aandacht') : 'Context en aandacht';
    return { id: 'experience.context', label: label, doe: open };
  }
  function start() {
    if (!token || !world) return;
    var links = d.querySelector('.os-switcher__links'), actief = links && links.querySelector('[aria-current="page"]');
    /* Op een telefoon blijft de huidige wereld volledig in beeld; de andere
       werelden blijven horizontaal bereikbaar. */
    if (links && actief && w.matchMedia && w.matchMedia('(max-width:760px)').matches) {
      var ankerWereld = function () {
        var vak = links.getBoundingClientRect(), plek = actief.getBoundingClientRect();
        if (plek.right > vak.right) links.scrollLeft += plek.right - vak.right;
        else if (plek.left < vak.left) links.scrollLeft -= vak.left - plek.left;
      };
      w.requestAnimationFrame(ankerWereld);
      w.addEventListener('load', ankerWereld, { once: true });
    }
    var oud = d.querySelector('.os-switcher__state');
    if (oud) {
      var knop = element('button', oud.className + ' xp-trigger', 'Verbinden…'); knop.type = 'button';
      knop.addEventListener('click', open);
      oud.replaceWith(knop); state.trigger = knop;
    }
    laad().catch(function () { if (state.trigger) state.trigger.textContent = 'Niet verbonden'; });
    w.addEventListener('pagehide', bewaarResume);
    w.addEventListener('storage', sessieActueel);
    w.addEventListener('focus', sessieActueel);
  }

  w.RTGExperience = { api: api, available: beschikbaar, open: open, menuActie: menuActie, bootstrap: function () { return sessieActueel() ? state.bootstrap : null; },
    reload: laad, preview: function (x) { return api('intent/preview', x); },
    execute: function (x) { return api('intent/execute', x); } };
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', start); else start();
})(window, document);
