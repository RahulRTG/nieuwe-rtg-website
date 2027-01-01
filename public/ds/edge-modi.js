/* RTG Design System: de inhoud van Edge-modi. Alleen echte aansluitingen op
   bestaande diensten; mockupfuncties krijgen geen loze knop
   (AFBOUWPROGRAMMA.md par. 2). */
(function (w, d) {
  'use strict';
  var R = w.RTGDs;
  if (!R || !R.edge) return;
  var h = R.hulp, el = h.el, svg = h.svg, I = h.ICONEN, E = R.edge, D = E.delen;

  /* De schermeigenaar bezit listeners en rechten; Edge presenteert. */
  function schermActies() {
    var acties = Array.prototype.slice.call(d.querySelectorAll('[data-ds-actie]')).filter(function (x) {
      return !x.closest('.ds-edge') && !x.disabled && x.getAttribute('aria-disabled') !== 'true' && !x.closest('[hidden]') &&
        !x.closest('dialog:not([open])') && (x.getClientRects().length > 0 || x.hasAttribute('data-rtg-edge-bar'));
    }).map(function (x) {
      return { bron: 'scherm', current: x.getAttribute('aria-current'), id: x.getAttribute('data-ds-actie-id') || x.id || '',
        /* Een pictogramknop heeft soms bewust geen zichtbare tekst. Dezelfde
           toegankelijke naam die de knop zelf bezit is dan ook de naam in de
           Edge. Zonder deze stap verschenen Vorige en Volgende als losse
           tekens en waren ze vanuit de universele bediening niet vindbaar. */
        label: x.getAttribute('data-ds-actie') || x.getAttribute('aria-label') || x.textContent.trim(),
        doe: function () { x.click(); } };
    });
    /* Een open wereldwerkblad blijft eigenaar van zijn levende formulier en
       listeners. Het framecontract geeft uitsluitend de expliciet
       gedeclareerde acties door; de Edge kopieert geen domeinlogica. */
    if (w.RTGDesktopFrame && typeof w.RTGDesktopFrame.actions === 'function') {
      acties = acties.concat(w.RTGDesktopFrame.actions().map(function (actie) {
        return Object.assign({}, actie, { bron: 'werkblad' });
      }));
    }
    acties = R.edgeContext(acties);
    return voegAppmenuActiesToe(acties, 'functies').map(function (actie) {
      var doe = actie.doe;
      if (doe) actie.doe = function () {
        if (R.edgePresentatie && R.edgePresentatie.sluit) R.edgePresentatie.sluit();
        return doe();
      };
      return actie;
    });
  }

  /* Appmenu ontdekt de actuele handelingen en bezit hun uitvoeringscontract.
     De Edge maakt daarvan alleen een presentatie-adapter; zo blijven
     appknoppen, springpunten en expliciet geregistreerde acties exact dezelfde
     functies uitvoeren en ontstaat er geen tweede actieregister. */
  function appmenuActie(item) {
    return { bron: 'scherm', id: item.id || item.capability || '', label: item.label, doe: function () {
      if (typeof item.doe === 'function') return item.doe();
      if (item.knop && typeof item.knop.click === 'function') return item.knop.click();
      if (item.spring && typeof item.spring.scrollIntoView === 'function') {
        item.spring.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    } };
  }
  function voegAppmenuActiesToe(bestaand, bron) {
    var uit = bestaand.slice();
    var menu = w.RTGAppMenu;
    if (!menu || typeof menu[bron] !== 'function') return uit;
    menu[bron]().forEach(function (item) {
      if (!item || !String(item.label || '').trim()) return;
      var actie = appmenuActie(item);
      if (uit.some(function (a) { return R.edgeZelfdeActie(a,actie); })) return;
      uit.push(actie);
    });
    return uit;
  }
  function systeemActies() {
    var acties = [
      { label: 'Home', href: '/apps/app.html', icoon: I.home },
      { label: 'Werelden', href: '/apps/wereld.html', icoon: I.werelden },
      { label: 'Acties op dit scherm', doe: function () {
        var a = schermActies(), inhoud = a.length ? D.lijst(a) : el('p', 'ds-edge__bladtekst');
        if (!a.length) inhoud.textContent = 'Op dit scherm zijn geen handelingen.';
        D.openBlad('Acties', d.querySelector('.ds-edgewerk__menu > summary'), inhoud);
      } }
    ];
    if (R.weergave) acties.push({ label: 'Weergave', doe: R.weergave.open });
    if (w.RTGSprong && typeof w.RTGSprong.open === 'function') {
      acties.push({ label: 'Alle functies', doe: function () { w.RTGSprong.open(); } });
    }
    acties.push(
      { label: 'Berichten', href: '/apps/comm.html', icoon: I.bericht },
      { label: 'RTG Media', href: '/apps/media.html' },
      { label: 'Uw account', href: '/apps/ik.html' },
      { label: 'Privacy en veiligheid', href: '/apps/veilig.html' }
    );
    acties = voegAppmenuActiesToe(acties, 'systeemfuncties');
    // DS-schermen zonder legacy Appmenu gebruiken exact dezelfde owneractie.
    var context = w.RTGExperience && w.RTGExperience.menuActie && w.RTGExperience.menuActie();
    if (context && !acties.some(function (a) { return a.id === context.id; })) acties.push(context);
    return acties;
  }

  E.openMenu = function (bron) { D.openBlad('Menu', bron, D.lijst(systeemActies())); };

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
    var veld = veldMetStuur(balk, 'Vraag Rahul', 300, function (q, stuur) { E.vraag(q, stuur); });
    if (opties && opties.vraag) veld.value = opties.vraag;
    setTimeout(function () { veld.focus(); }, 0);
  });

  /* Objectacties: een scherm geeft het object en zijn handelingen mee. */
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
