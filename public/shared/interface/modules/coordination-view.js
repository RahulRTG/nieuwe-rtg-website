/* De visuele projectie van Universele Regie. Brondata en bevoegdheden blijven
   bij Service en het Privékantoor; dit vlak tekent alleen hun regiebeeld. */
(function (w, d) {
  'use strict';
  function el(tag, cls, text) {
    var node = d.createElement(tag); if (cls) node.className = cls;
    if (text != null) node.textContent = text; return node;
  }
  function button(text, action, cls) {
    var node = el('button', cls || 'rtg-coordination-action', text); node.type = 'button';
    node.dataset.rtgCoordinationAction = action; return node;
  }
  function phaseName(id) {
    return ({ request: 'Ontvangen', triage: 'Beoordelen', match: 'Matchen', offer: 'Voorstel',
      agreement: 'Akkoord nodig', plan: 'Voorbereiden', execute: 'In uitvoering',
      verify: 'Controleren', settle: 'Afrekenen', close: 'Afgerond', cancel: 'Gestopt',
      dispute: 'Geschil', escalate: 'Herstel nodig' })[id] || 'In behandeling';
  }
  function card(item, selected, state) {
    var source = item.source || {}, phase = item.phase || {};
    var node = button('', 'select', 'rtg-coordination-case');
    node.dataset.rtgCoordinationId = item.id || '';
    node.setAttribute('aria-pressed', selected ? 'true' : 'false');
    var top = el('span', 'rtg-coordination-case-top');
    top.appendChild(el('span', 'rtg-coordination-kind', item.kind === 'service' ? 'Service' : 'Concierge'));
    top.appendChild(el('span', 'rtg-coordination-phase', phaseName(phase.id)));
    node.appendChild(top); node.appendChild(el('strong', '', item.title || source.id || 'RTG-zaak'));
    if (state !== 'peek') {
      var roles = (item.responsibilities || []).map(function (x) { return x.role; }).filter(Boolean).slice(0, 3);
      if (roles.length) node.appendChild(el('small', '', roles.join(' · ')));
    }
    return node;
  }
  function detail(root, item) {
    if (!item) return;
    var source = item.source || {}, attention = item.attention || {};
    var block = el('div', 'rtg-coordination-detail');
    block.appendChild(el('p', 'rtg-ss-quiet', source.id || 'Zaak'));
    var actions = el('div', 'rtg-coordination-actions');
    actions.appendChild(button(item.kind === 'service' ? 'Open hulp' : 'Open Privékantoor', 'open', 'rtg-module-primary'));
    if (item.kind === 'service' && !item.phase.terminal)
      actions.appendChild(button('Vraag een mens', 'human'));
    block.appendChild(actions);
    if (attention.decisionRequired) block.appendChild(el('p', 'rtg-coordination-attention', 'Uw besluit is nodig voordat RTG verdergaat.'));
    if (attention.recovery) block.appendChild(el('p', 'rtg-coordination-attention', 'Deze zaak vraagt herstel of menselijke aandacht.'));
    if (item.phase.sourceState) block.appendChild(el('p', 'rtg-ss-quiet', 'Stand bij de bron: ' + item.phase.sourceState));
    var roles = (item.responsibilities || []).map(function (r) { return r.role; }).filter(Boolean);
    if (roles.length) block.appendChild(el('p', '', 'Betrokken: ' + roles.join(' · ')));
    if ((item.relations || []).length) {
      block.appendChild(el('h4', '', 'Samenhang en voortgang'));
      var list = el('ul');
      item.relations.slice(0, 40).forEach(function (r) {
        list.appendChild(el('li', '', (r.label || 'Onderdeel') + (r.state ? ' · ' + r.state : '')));
      }); block.appendChild(list);
    }
    var next = (item.actions || []).filter(function (a) { return a.authority === 'source-domain' && a.label; });
    if (next.length) block.appendChild(el('p', '', 'In de bronzaak beschikbaar: ' + next.map(function (a) { return a.label; }).join(' · ') + '.'));
    root.appendChild(block);
  }
  function workosBinding(root, binding) {
    var b = binding || {};
    if (b.phase === 'checking') {
      root.appendChild(el('p', 'rtg-ss-quiet', 'WorkOS controleert deze zaak binnen uw gekozen werkruimte.')); return;
    }
    if (b.phase === 'bound') {
      root.appendChild(el('p', 'rtg-ss-quiet', 'Werkruimte bevestigd · ' + b.workspace.id + ' · ' + b.tenant.id)); return;
    }
    if (b.phase === 'unavailable') {
      var text = b.reason === 'workspace-not-selected'
        ? 'Kies en verbind eerst een WorkOS-werkruimte voor deze zaak.'
        : b.reason === 'session-changed'
          ? 'Uw account is gewijzigd. Verbind WorkOS opnieuw.'
          : 'Deze zaak kan niet veilig aan de gekozen werkruimte worden gekoppeld.';
      root.appendChild(el('p', 'rtg-coordination-attention', text));
    }
  }
  w.RTGCoordinationView = function (root, model) {
    var m = model || {}, items = Array.isArray(m.items) ? m.items : [];
    root.textContent = '';
    if (m.loading && !items.length) {
      root.appendChild(el('p', 'rtg-ss-quiet', 'Uw lopende zaken worden opgehaald…')); return;
    }
    if (m.error && !items.length) {
      root.appendChild(el('p', 'rtg-module-error', 'Uw zaken zijn nu niet beschikbaar. Probeer het opnieuw.'));
      root.appendChild(button('Opnieuw proberen', 'refresh')); return;
    }
    if (m.missingSources && m.missingSources.length) {
      var warning = el('p', 'rtg-coordination-attention', 'Dit overzicht is onvolledig. Niet beschikbaar: ' + m.missingSources.join(', ') + '.');
      warning.setAttribute('role', 'status'); root.appendChild(warning);
      root.appendChild(button('Opnieuw proberen', 'refresh'));
    }
    if (m.selectedId && !items.some(function (x) { return x.id === m.selectedId; })) {
      var missing = el('p', 'rtg-coordination-attention', 'Uw gekozen zaak staat niet meer in dit overzicht. Ververs of kies zelf een andere zaak.');
      missing.setAttribute('role', 'status'); root.appendChild(missing);
      if (items.length && (!m.missingSources || !m.missingSources.length)) root.appendChild(button('Verversen', 'refresh'));
    }
    if (!items.length) {
      if (!m.missingSources || !m.missingSources.length)
        root.appendChild(el('p', 'rtg-ss-quiet', 'Er zijn geen lopende service- of conciergezaken.'));
      if (!m.missingSources || !m.missingSources.length) root.appendChild(button('Verversen', 'refresh')); return;
    }
    var selected = items.find(function (x) { return x.id === m.selectedId; }) || (!m.selectedId && items[0]);
    var list = el('div', 'rtg-coordination-list');
    items.slice(0, m.state === 'peek' ? 2 : 8).forEach(function (item) {
      list.appendChild(card(item, item === selected, m.state));
    });
    root.appendChild(list); if (m.state !== 'peek') { workosBinding(root, m.binding); detail(root, selected); }
  };
})(window, document);
