  /* De bestaande contextdialoog en aandachtpresentatie. */
  function herlaadDialoog(contextId) {
    return laad(contextId).then(tekenDialog, function () {
      if (!sessieActueel() || !state.bootstrap) return;
      state.flash = 'De context kon niet worden vernieuwd. Probeer het opnieuw.';
      tekenDialog();
    });
  }
  function bouwDialog() {
    var dlg = element('dialog', 'xp-dialog ds-dialoog ds-experience'); dlg.setAttribute('aria-label', 'Context en aandacht');
    dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); });
    d.body.appendChild(dlg); state.dialog = dlg; return dlg;
  }
  function tekenDialog() {
    if (!sessieActueel() || !state.bootstrap) return;
    var b = state.bootstrap, p = b.projection, dlg = state.dialog || bouwDialog();
    dlg.replaceChildren();
    var head = element('div', 'xp-head'), kop = element('div');
    kop.appendChild(element('small', '', b.manifests[b.currentWorld].name.toUpperCase()));
    kop.appendChild(element('h2', '', 'Wat nu aandacht vraagt'));
    head.appendChild(kop);
    var sluit = element('button', 'xp-close', '×'); sluit.type = 'button'; sluit.setAttribute('aria-label', 'Sluiten');
    sluit.addEventListener('click', function () { dlg.close(); }); head.appendChild(sluit); dlg.appendChild(head);

    var context = element('div', 'xp-context'); context.appendChild(element('label', '', 'Context'));
    var keuze = element('select');
    b.contexts.forEach(function (c) { var o = element('option', '', c.label); o.value = c.id;
      o.selected = c.id === b.currentContext.id; keuze.appendChild(o); });
    keuze.disabled = b.contexts.length < 2;
    keuze.addEventListener('change', function () { herlaadDialoog(keuze.value); });
    context.appendChild(keuze); dlg.appendChild(context);
    if (state.flash) { var flash = element('p', 'xp-flash', state.flash); flash.setAttribute('role', 'status');
      dlg.appendChild(flash); state.flash = null; }

    var lijst = element('div', 'xp-list');
    /* ACKNOWLEDGED blijft als bewijs in de projectie bestaan, maar is geen
       open aandacht meer. Het paneel is een werkvoorraad, geen auditlog. */
    var openAandacht = p.attention.filter(function (a) { return a.lifecycle !== 'ACKNOWLEDGED'; });
    if (!openAandacht.length) lijst.appendChild(element('p', 'xp-empty', 'Er vraagt op dit moment niets om uw aandacht.'));
    openAandacht.forEach(function (a) {
      var rij = element('article', 'xp-item'), tekst = element('div');
      tekst.appendChild(element('div', 'xp-severity', a.severity === 'ACTION_REQUIRED' ? 'Actie nodig' : 'Voor vandaag'));
      tekst.appendChild(element('b', '', a.title));
      if (a.explanation) tekst.appendChild(element('p', '', a.explanation));
      rij.appendChild(tekst);
      var knop = element('button', 'xp-action', state.staleAttention ? 'Vernieuw aandacht' : 'Gezien');
      knop.type = 'button';
      knop.addEventListener('click', function () { bevestig(a, knop); });
      rij.appendChild(knop); lijst.appendChild(rij);
    });
    dlg.appendChild(lijst);
    if (w.RTGExperienceActions) w.RTGExperienceActions.render(dlg, {
      bootstrap: b, actionEvidence: state.actionEvidence, api: api, idem: idem,
      done: function (message) { state.flash = message; state.pending = null;
        herlaadDialoog(state.bootstrap.currentContext.id); }
    });
    var meta = element('div', 'xp-meta');
    meta.dataset.partial = p.completeness.status === 'COMPLETE' ? '0' : '1';
    meta.textContent = p.completeness.status === 'COMPLETE'
      ? 'Live samengesteld uit ' + p.provenance.sources.length + ' domeinbronnen · RTG bezit hier geen tweede kopie.'
      : 'Onvolledig beeld · bron niet beschikbaar: ' + p.completeness.missingSources.join(', ');
    dlg.appendChild(meta);
  }
