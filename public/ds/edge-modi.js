/* RTG Design System: de inhoud van Edge-modi. Alleen echte aansluitingen op
   bestaande diensten; mockupfuncties krijgen geen loze knop
   (AFBOUWPROGRAMMA.md par. 2). */
(function (w, d) {
  'use strict';
  var R = w.RTGDs;
  if (!R || !R.edge) return;
  var h = R.hulp, el = h.el, svg = h.svg, I = h.ICONEN, E = R.edge, D = E.delen;

  /* De handelingen van DIT scherm: elk element met data-ds-actie. Het scherm
     bezit ze, met zijn eigen listeners en rechten; de Edge toont en klikt. */
  function schermActies() {
    var acties = Array.prototype.slice.call(d.querySelectorAll('[data-ds-actie]')).filter(function (x) {
      return !x.closest('.ds-edge') && !x.disabled && x.getAttribute('aria-disabled') !== 'true' && !x.closest('[hidden]') &&
        !x.closest('dialog:not([open])') && (x.getClientRects().length > 0 || x.hasAttribute('data-rtg-edge-bar'));
    }).map(function (x) {
      return { id: x.getAttribute('data-ds-actie-id') || x.id || '',
        // Gebruik ook de toegankelijke naam van pictogramknoppen.
        label: x.getAttribute('data-ds-actie') || x.getAttribute('aria-label') || x.textContent.trim(),
        doe: function () { x.click(); } };
    });
    /* Een open wereldwerkblad houdt zijn eigen formulier en listeners; het
       framecontract geeft alleen de gedeclareerde acties door. */
    if (w.RTGDesktopFrame && typeof w.RTGDesktopFrame.actions === 'function') {
      acties = acties.concat(w.RTGDesktopFrame.actions());
    }
    if (typeof R.edgeContext === 'function') acties = R.edgeContext(acties);
    return voegAppmenuActiesToe(acties, 'functies');
  }

  /* Appmenu ontdekt de actuele handelingen en bezit hun uitvoeringscontract.
     De Edge maakt daarvan alleen een presentatie-adapter; zo blijven
     appknoppen, springpunten en expliciet geregistreerde acties exact dezelfde
     functies uitvoeren en ontstaat er geen tweede actieregister. */
  function appmenuActie(item) {
    return { id: item.id || item.capability || '', label: item.label, doe: function () {
      if (typeof item.doe === 'function') return item.doe();
      if (item.knop && typeof item.knop.click === 'function') return item.knop.click();
      if (item.spring && typeof item.spring.scrollIntoView === 'function') {
        item.spring.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    } };
  }
  function voegAppmenuActiesToe(bestaand, bron) {
    var uit = bestaand.slice(), gezien = {};
    uit.forEach(function (a) { gezien[String(a.label || '').trim().toLowerCase()] = true; });
    var menu = w.RTGAppMenu;
    if (!menu || typeof menu[bron] !== 'function') return uit;
    menu[bron]().forEach(function (item) {
      var sleutel = String(item && item.label || '').trim().toLowerCase();
      if (!sleutel || gezien[sleutel]) return;
      gezien[sleutel] = true;
      uit.push(appmenuActie(item));
    });
    return uit;
  }
  function systeemActies() {
    var acties = [];
    if (R.weergave && R.weergave.open) acties.push({ label: 'Weergave', doe: R.weergave.open });
    if (w.RTGSprong && typeof w.RTGSprong.open === 'function') {
      acties.push({ label: 'Alle functies', doe: function () { w.RTGSprong.open(); } });
    }
    acties.push(
      { label: 'Berichten', href: '/apps/comm.html', icoon: I.bericht },
      { label: 'RTG Media', href: '/apps/media.html' },
      { label: 'Uw account', href: '/apps/ik.html' },
      { label: 'Privacy en veiligheid', href: '/apps/veilig.html' }
    );
    return voegAppmenuActiesToe(acties, 'systeemfuncties');
  }

  D.schermActies = schermActies;

  E.registreer('navigatie', function () {
    var balk = D.balk();
    var home = D.knop('home', 'Home', svg(I.home));
    home.addEventListener('click', function () {
      if (w.RTGDesktopFrame && w.RTGDesktopFrame.isOpen()) w.RTGDesktopFrame.collapse();
      else w.location.assign('/apps/app.html');
    });
    balk.appendChild(home);
    balk.appendChild(D.linkKnop('/apps/wereld.html', 'Werelden', svg(I.werelden)));
    balk.appendChild(D.rahulKnop());
    balk.appendChild(D.bladKnop('acties', 'Acties', svg(I.acties), 'Acties', function () {
      var a = schermActies();
      if (a.length) return D.lijst(a);
      var p = el('p', 'ds-edge__bladtekst');
      p.textContent = 'Op dit scherm zijn geen handelingen.';
      return p;
    }));
    /* Dezelfde bestemmingen als de bestaande Edge-diensten
       (shared/rtg-adaptive-edge-services.js): geen eigen register. */
    balk.appendChild(D.bladKnop('menu', 'Menu', svg(I.menu), 'Menu', function () {
      return D.lijst(systeemActies());
    }));
  });

  /* Bestaande Command-eigenaar eerst; anders de ledenvraagweg. */
  function vraagRahul(q, bron) {
    if (w.RTGMetgezel && typeof w.RTGMetgezel.rahul === 'function') {
      function nietGeopend() {
        var melding = el('p', 'ds-edge__bladtekst', { 'role': 'status' });
        melding.textContent = 'Rahul kon niet worden geopend. Uw vraag blijft in de balk; probeer het opnieuw.';
        D.openBlad('Rahul', bron, melding);
      }
      try { Promise.resolve(w.RTGMetgezel.rahul(q)).then(function (overgenomen) {
        if (overgenomen === false) nietGeopend();
      }, nietGeopend); }
      catch (e) { nietGeopend(); }
      return;
    }
    var t = R.token();
    var uit = el('p', 'ds-edge__bladtekst', { 'aria-live': 'polite' });
    if (!t) {
      uit.textContent = 'Log in om Rahul te spreken.';
      var f = d.createDocumentFragment();
      f.appendChild(uit);
      f.appendChild(D.lijst([{ label: 'Inloggen', href: '/apps/app.html' }]));
      return D.openBlad('Rahul', bron, f);
    }
    var vak = el('div'); vak.appendChild(uit);
    uit.textContent = 'Rahul denkt mee...';
    D.openBlad('Rahul', bron, vak);
    var Z = w.RTGEdgeRahulzicht, z = Z && Z.lees(w);
    function vraag() { fetch('/api/fluister', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + t },
      body: JSON.stringify(z ? { q: q, context: z.context } : w.RTGEdgeBlikveld ? { q: q, context: w.RTGEdgeBlikveld.voorRahul() } : { q: q })
    }).then(function (r) { return r.json().catch(function () { return {}; }); })
      .then(function (data) {
        if (R.token() !== t || !uit.isConnected) return;
        if (z && JSON.stringify(z.context.verwijzingen) !== JSON.stringify((Z.lees(w) || { context: {} }).context.verwijzingen)) {
          uit.textContent = 'Uw selectie is veranderd. Vraag opnieuw bij het juiste werkstuk.'; return;
        }
        uit.textContent = (data && (data.antwoord || data.reply || data.error)) || 'Ik kwam er niet uit.';
        if (w.RTGEdgeConcepthost) w.RTGEdgeConcepthost.toon(data, vak, t);
      })
      .catch(function () { uit.textContent = 'Even geen verbinding; probeer het zo weer.'; }); }
    /* Naar de actie zelf: shared/rahul-tab/brengen.js. */
    var B = w.RTGRahulBrengen;
    if (B) B.bij(w, q, uit, D.lijst).then(function (weg) { if (!weg) vraag(); }); else vraag();
  }
  function veldMetStuur(balk, label, max, bij) {
    var veld = el('input', 'ds-edge__veld', { type: 'text', maxlength: String(max), autocomplete: 'off', 'aria-label': label, placeholder: label });
    var stuur = el('button', 'ds-edge__knop', { type: 'button', 'aria-label': 'Verstuur' });
    stuur.innerHTML = svg(I.stuur);
    stuur.addEventListener('click', function () {
      if (stuur.disabled) return;
      var t = veld.value.trim();
      if (!t) return veld.focus();
      bij(t, stuur, veld);
    });
    veld.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); stuur.click(); } });
    balk.appendChild(veld);
    balk.appendChild(stuur);
    return veld;
  }

  E.registreer('rahul', function (opties) {
    var balk = D.balk();
    var sluit = D.knop('sluit', '', svg(I.sluit));
    sluit.setAttribute('aria-label', 'Sluit Rahul');
    sluit.addEventListener('click', function () { E.terug(); });
    balk.appendChild(sluit);
    var mond = el('span', 'ds-edge__knop ds-edge__knop--rahul', { 'aria-hidden': 'true' });
    mond.innerHTML = h.lippen();
    balk.appendChild(mond);
    var veld = veldMetStuur(balk, 'Vraag Rahul', 300, function (q, stuur) { vraagRahul(q, stuur); });
    if (opties && opties.vraag) veld.value = opties.vraag;
    setTimeout(function () { veld.focus(); }, 0);
  });

  /* Objectacties blijven van het scherm. */
  E.registreer('object', function (opties) {
    opties = opties || {};
    var balk = D.balk();
    if (opties.beeld) balk.appendChild(el('img', 'ds-edge__object', { src: opties.beeld, alt: opties.titel || '' }));
    (opties.acties || []).forEach(function (a) {
      var b = D.knop('object', a.label, a.icoon ? svg(a.icoon) : '');
      b.addEventListener('click', function () { a.doe(); });
      balk.appendChild(b);
    });
    balk.appendChild(D.rahulKnop());
    var terug = D.knop('terug', 'Terug', svg(I.sluit));
    terug.addEventListener('click', function () { E.terug(); });
    balk.appendChild(terug);
  });

  /* Bericht: antwoorden in een gesprek dat het scherm al voert. Het scherm
     verstuurt; de Edge levert alleen het veld. */
  E.registreer('bericht', function (opties) {
    opties = opties || {};
    var balk = D.balk();
    var icoon = el('span', 'ds-edge__knop', { 'aria-hidden': 'true' });
    icoon.innerHTML = svg(I.bericht);
    balk.appendChild(icoon);
    veldMetStuur(balk, opties.label || 'Bericht', opties.max || 2000, function (t, stuur, veld) {
      if (typeof opties.verstuur !== 'function') return;
      stuur.disabled = true;
      Promise.resolve().then(function () { return opties.verstuur(t); }).then(function (resultaat) {
        if (resultaat === false || (resultaat && (resultaat.ok === false || resultaat.error))) {
          throw new Error('Bericht niet verzonden');
        }
        /* Tijdens het verzenden kan iemand al aan de volgende zin beginnen. */
        if (veld.value.trim() === t) veld.value = '';
      }).catch(function () {
        if (!stuur.isConnected) return;
        var melding = el('p', 'ds-edge__bladtekst', { role: 'status' });
        melding.textContent = 'Uw bericht is niet verzonden. Uw tekst blijft staan; probeer het opnieuw.';
        D.openBlad('Bericht niet verzonden', stuur, melding);
      }).then(function () { stuur.disabled = false; });
    });
  });
}(window, document));
