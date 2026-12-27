/* Presentation only: all actions return to the account-owned controller. */
(function (w) {
  'use strict';
  w.RTGWorkspaceDropView = function (host, runtime, actions) {
    function el(tag, text, parent) {
      var e = document.createElement(tag); if (text) e.textContent = text;
      if (parent) parent.appendChild(e); return e;
    }
    function button(text, fn, parent) {
      var wrap = el('span', '', parent), e = el('button', text, wrap); e.type = 'button'; e.className = 'ds-knop'; e.onclick = fn; return e;
    }
    function field(text, tag, parent) {
      var label = el('label', '', parent); label.className = '';
      el('span', text, label).className = 'ds-veld__label';
      var input = el(tag, '', label); input.className = 'ds-veld__invoer'; return input;
    }
    var root = el('section', '', host); root.hidden = true;
    var launch = button('Werkruimte overdragen', actions.open, root);
    var manage = button('Bestaande overdrachten', actions.history, root);
    var panel = el('section', '', root); panel.hidden = true;
    panel.setAttribute('aria-label', 'Werkruimte overdragen');
    var title = el('h3', 'Werkruimte overdragen', panel); title.tabIndex = -1;
    el('p', 'Pilot: alleen de opgeslagen indeling, zonder inhoud of inloggegevens. Beide inlogs bevestigen afzonderlijk. Een inlog is niet hetzelfde als een fysiek apparaat.', panel);
    var message = el('p', '', panel); message.setAttribute('role', 'status');
    var history = el('section', '', panel); history.hidden = true;
    var historyButtons = [];
    var start = el('div', '', panel), sessionLabel = el('p', '', start);
    var target = field('Andere eigen inlog', 'select', start);
    var prepare = button('Opgeslagen indeling voorbereiden', function () { actions.prepare(target.value); }, start);
    var input = field('Ontvangen RTG-code', 'textarea', start); input.maxLength = 500;
    var inspect = button('Code inspecteren', function () { actions.inspect(input.value.trim()); }, start);
    var summary = el('p', '', panel), checkpoint = el('p', '', panel), local = el('p', '', panel);
    var details = el('details', '', panel); el('summary', 'Overdrachtsreferentie', details);
    var identity = field('Intentie en bevestigingsdigest', 'textarea', details); identity.readOnly = true;
    var code = field('Code voor de gekozen inlog', 'textarea', panel); code.readOnly = true; code.parentNode.hidden = true;
    var buttons = {};
    [['review', 'Aanbod opnieuw bekijken'], ['offer', 'Dit aanbod bevestigen'], ['code', 'Overdrachtscode tonen'], ['accept', 'Ontvangst bevestigen'],
      ['preview', 'Indeling bekijken'], ['apply', 'Deze indeling hier gebruiken'], ['status', 'Status vernieuwen'],
      ['revoke', 'Overdracht intrekken'], ['restart', 'Nieuwe overdracht']].forEach(function (r) {
      buttons[r[0]] = button(r[1], actions[r[0]], panel);
    });
    var close = button('Paneel sluiten (aanbod blijft bestaan)', actions.close, panel);
    function describe(c) {
      if (!c) return '';
      function name(id) { var m = runtime.manifests().find(function (x) { return x.id === id; }); return m ? m.title : id || 'geen'; }
      return 'Volgorde: ' + c.order.map(name).join(', ') + '. Verborgen: ' + (c.hidden.map(name).join(', ') || 'geen') +
        '. Actief: ' + name(c.active) + '. Dichtheid: ' + (c.density === 'compact' ? 'compact' : 'ruim') + '.';
    }
    var statusNames = { DRAFT: 'Nog niet aangeboden', OFFERED: 'Aangeboden', ACCEPTED: 'Ontvangst bevestigd',
      REVOKED: 'Ingetrokken', EXPIRED: 'Verlopen', PREVIEW: 'Indeling ter beoordeling', APPLIED_LOCALLY: 'Indeling hier toegepast' };
    return {
      open: function () { panel.hidden = false; title.focus(); },
      close: function () { panel.hidden = true; input.value = ''; code.value = ''; code.parentNode.hidden = true; (launch.parentNode.hidden ? manage : launch).focus(); },
      sessions: function (r) {
        sessionLabel.textContent = 'Deze inlog: ' + r.huidige + '. Kies op de bron de inlog die op de ontvanger staat.';
        target.replaceChildren();
        (r.sessies || []).filter(function (x) { return x.sid !== r.huidige && /^[A-Za-z0-9_-]{12}$/.test(x.sid); }).slice(0, 100)
          .forEach(function (x) { var opt = el('option', (x.toestelNaam || 'Eigen inlog') + ': ' + x.sid, target); opt.value = x.sid; });
        if (!target.options.length) { var opt = el('option', 'Geen andere eigen inlog beschikbaar', target); opt.value = ''; }
      },
      history: function (items, show) {
        history.replaceChildren(); historyButtons = []; history.hidden = !show;
        el('h4', 'Bestaande overdrachten', history);
        if (!items.length) el('p', 'Geen overdrachten gevonden voor deze inlog.', history);
        items.forEach(function (item) {
          var row = el('div', '', history);
          el('p', (item.role === 'sender' ? 'Naar inlog ' + item.targetSession : 'Van inlog ' + item.sourceSession) +
            '. Geldig tot: ' + item.expiresAt + '.', row);
          historyButtons.push(button('Open aanbod: revisie ' + item.object.revision + ', ' + statusNames[item.status], function () {
            actions.resume({ intentId: item.intentId, expectedVersion: item.version, confirmationDigest: item.confirmationDigest });
          }, row));
        });
      },
      collapseHistory: function () { history.hidden = true; },
      message: function (text) { message.textContent = text; },
      conceal: function () { input.value = ''; code.value = ''; code.parentNode.hidden = true; },
      code: function (value) { code.value = value || ''; code.parentNode.hidden = !value; },
      render: function (state, enabled, working, snapshot, managed) {
        var i = state.intent, cp = state.checkpoint, busy = working || state.busy;
        root.hidden = !enabled && !i && !managed; launch.disabled = manage.disabled = busy;
        launch.parentNode.hidden = !enabled; manage.parentNode.hidden = !managed && !enabled && !i;
        historyButtons.forEach(function (b) { b.disabled = busy; });
        start.hidden = !!i || !enabled; prepare.disabled = inspect.disabled = busy || !enabled;
        summary.textContent = i ? (statusNames[state.stage] || 'Status onbekend') + '. Broninlog: ' + i.sourceSession +
          '. Doelinlog: ' + i.targetSession + '. Bronrevisie: ' + i.object.revision + '. Geldig tot: ' + i.expiresAt +
          '. Alleen de indeling gaat mee. Intrekken blokkeert nieuw ophalen, maar draait een toegepaste indeling niet terug.' : '';
        checkpoint.textContent = cp ? 'Aangeboden indeling: ' + describe(cp.composition) : '';
        local.textContent = cp && i.role === 'recipient' ? 'Huidige indeling hier: ' + describe(snapshot) : '';
        details.hidden = !i; identity.value = i ? i.intentId + '\n' + i.confirmationDigest : '';
        var live = i && !['REVOKED', 'EXPIRED'].includes(i.status) && Date.parse(i.expiresAt) > Date.now();
        var visible = { review: live && i.role === 'sender' && i.status === 'DRAFT' && !cp,
          restart: i && ['REVOKED', 'EXPIRED'].includes(i.status), offer: live && i.role === 'sender' && i.status === 'DRAFT' && !!cp,
          code: live && i.role === 'sender' && i.status === 'OFFERED',
          accept: live && i.role === 'recipient' && i.status === 'OFFERED',
          preview: live && i.role === 'recipient' && i.status === 'ACCEPTED',
          apply: live && state.stage === 'PREVIEW' && !!cp, status: !!i, revoke: live };
        Object.keys(buttons).forEach(function (key) {
          buttons[key].parentNode.hidden = !visible[key];
          buttons[key].disabled = busy || (!enabled && !['status', 'revoke'].includes(key));
        });
        close.disabled = false;
      },
      destroy: function () { root.remove(); }
    };
  };
})(window);
