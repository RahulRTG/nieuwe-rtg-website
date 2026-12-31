/* RTG Design System: de schil van een gemigreerd scherm.

   Een gemigreerd scherm draagt html[data-ds], laadt /ds/rtg-ds.css, dit
   script in de <head> en daarna gewoon shared/basis.js. Het document bezit
   de grens; deze schil kan een legacydocument dus nooit stil promoveren.
   De basis houdt dan al zijn gedrag (offline, begrenzing, de
   springlink, het toegankelijkheidsprofiel, de toestelsleutel, de gids, de
   taal) en laat zijn oude vormlagen weg: het Heritage- en editorial-blad,
   rust.css, de iOS-laag en de drie generaties Edge (samen ruim 150 kB CSS
   met zo'n 700x !important). Wat dit script daarvoor in de plaats zet:

   1. de Edge (/ds/edge.js voor de vorm en het wisselen, /ds/edge-modi.js
      voor wat er in een modus staat);
   2. de zoekknop in de kop als ingang van de sprong.

   Het lid is alleen het token dat al in localStorage staat. Deze schil
   beslist nergens over toegang; de server doet dat bij elke aanroep. */
(function (w, d) {
  'use strict';
  if (w.RTGDs) return;
  /* De leden-app is nog geen DS-scherm maar draagt wel deze Edge, als gast
     (EDGE.md par. 15.2). /shared/edge/command-center.js laadt deze schil daar
     pas als het lid binnen is. */
  var gast = d.documentElement.hasAttribute('data-ds-edge-gast') && w.RTGEdgeGast;
  if (!d.documentElement.hasAttribute('data-ds') && !gast) return;
  /* Ingebed (een blad van de werktafel, een iframe, ?embed=1): de buitenste
     schil heeft al een Edge en een kop; dit scherm tekent er dan geen tweede
     (EDGE.md, zelfde regel als rtg-edge-system.js). Vroeg gezet, zodat de kop
     niet eerst verschijnt en dan wegvalt. */
  var ingebed = false;
  try { ingebed = w.self !== w.top; } catch (e) { ingebed = true; }
  if (ingebed || /(?:^|[?&])embed=1(?:&|$)/.test(w.location.search || '')) d.documentElement.classList.add('ds-ingebed');

  var ICONEN = {
    home: '<path d="M3 11.5 12 4l9 7.5M5.5 10v10h13V10M9 20v-6h6v6"/>',
    werelden: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.5 2.6 3.6 5.4 3.6 8.5s-1.1 5.9-3.6 8.5c-2.5-2.6-3.6-5.4-3.6-8.5s1.1-5.9 3.6-8.5Z"/>',
    acties: '<rect x="4" y="4" width="6" height="6"/><rect x="14" y="4" width="6" height="6"/><rect x="4" y="14" width="6" height="6"/><rect x="14" y="14" width="6" height="6"/>',
    menu: '<circle cx="6" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="18" cy="12" r="1"/>',
    stuur: '<path d="M12 19V5M6 11l6-6 6 6"/>',
    sluit: '<path d="M6 6l12 12M18 6 6 18"/>',
    bericht: '<path d="M4 5h16v11H9l-5 4z"/>',
    pijl: '<path d="m9 18 6-6-6-6"/>'
  };
  /* De lippen: het gezicht van Rahul. Altijd met een zichtbaar of
     voorleesbaar woord erbij; het teken alleen is geen uitleg. */
  var LIPPEN = '<path d="M2 12C8 6 14 3 19 4c2 .5 4 2 5 2s3-1.5 5-2c5-1 11 2 17 8-6 .5-12 1-22 1S8 12.5 2 12Z"/>' +
    '<path d="M2 12.6c6 1.4 12 1.9 22 1.9s16-.5 22-1.9C42 18.5 34 22 24 22S6 18.5 2 12.6Z"/>';
  var lippenTeller = 0;
  /* De lippen met hun eigen verloop (champagne naar brons); elk exemplaar een
     eigen id, want twee keer hetzelfde id in een pagina breekt de verwijzing. */
  function lippen() {
    if (w.RTGEdgeBrand) return w.RTGEdgeBrand.html();
    var id = 'dsLippen' + (++lippenTeller);
    return '<svg viewBox="0 0 48 24" aria-hidden="true" focusable="false"><defs><linearGradient id="' + id +
      '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="ds-edge__lippen-licht"/><stop offset="1" class="ds-edge__lippen-diep"/></linearGradient></defs>' +
      '<g fill="url(#' + id + ')">' + LIPPEN + '</g></svg>';
  }

  function svg(pad) {
    return '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + pad + '</svg>';
  }
  function el(tag, klasse, attrs) {
    var e = d.createElement(tag);
    if (klasse) e.className = klasse;
    for (var k in attrs || {}) if (Object.prototype.hasOwnProperty.call(attrs, k)) e.setAttribute(k, attrs[k]);
    return e;
  }
  function token() {
    try { return w.localStorage.getItem('rtg_member_token'); } catch (e) { return null; }
  }
  /* Aan wie Rahul hier antwoordt. Een zaakscherm (body data-rahul-wereld) vraagt namens de
     zaak, ook als er een lid is ingelogd: zelfde regel als shared/rahul-tab/session.js. */
  function vrager() {
    var b = d.body && d.body.getAttribute('data-rahul-wereld'), s = ['rtg_sup_token', 'rtg_pda_token'];
    if (b !== 'zaak' && b !== 'werkvloer') return { pad: '/api/fluister', token: token() };
    if (b === 'werkvloer') s.reverse();
    try { return { pad: '/api/supplier/ai', token: w.localStorage.getItem(s[0]) || w.localStorage.getItem(s[1]) }; } catch (e) { return { token: null }; }
  }

  /* De weergave (Licht, Donker, RTG Bordeaux): een voorkeur van dit toestel,
     hier in de <head> gezet zodat het scherm niet eerst licht opflitst. Zonder
     keuze blijft het attribuut weg en geldt de standaard uit tokens.css. */
  var WEERGAVEN = ['licht', 'donker', 'rtg'], voorkeur = 'rtg.ds.weergave', oud = 'rtg_ds_weergave';
  function stand(v) { return v === 'bordeaux' ? 'rtg' : WEERGAVEN.indexOf(v) >= 0 ? v : null; }
  var gekozen = stand(!gast && d.documentElement.getAttribute('data-ds-weergave')) || 'licht';
  try {
    var bewaard = stand(w.localStorage.getItem(voorkeur)), eerder = stand(w.localStorage.getItem(oud));
    gekozen = bewaard || eerder || gekozen;
    if (!bewaard && eerder) w.localStorage.setItem(voorkeur, eerder === 'rtg' ? 'bordeaux' : eerder);
    if (bewaard || eerder) w.localStorage.removeItem(oud);
  } catch (e) { /* Bij geweigerde opslag blijven oude voorkeur en sessiekeuze behouden. */ }
  function weergave(kies) {
    var v = stand(kies);
    if (v) {
      gekozen = v;
      try { w.localStorage.setItem(voorkeur, v === 'rtg' ? 'bordeaux' : v); }
      catch (e) { /* De actuele keuze blijft bruikbaar zonder blijvende opslag. */ }
    }
    /* Een gast kleurt alleen zijn eigen DS-vlakken, nooit de legacyhost. */
    (gast ? gast.vlakken() : [d.documentElement]).forEach(function (n) { n.setAttribute('data-ds-weergave', gekozen); });
    Array.prototype.forEach.call(d.querySelectorAll('[data-ds-weergave-kies]'), function (knop) {
      knop.setAttribute('aria-pressed', String(stand(knop.getAttribute('data-ds-weergave-kies')) === gekozen));
    });
    return gekozen;
  }
  weergave.zet = weergave;
  weergave();
  /* Ook open werkbladen en andere tabs volgen dezelfde voorkeur, zonder terugschrijven. */
  w.addEventListener('storage', function (ev) {
    if (ev.storageArea !== w.localStorage || (ev.key !== voorkeur && ev.key !== null)) return;
    var v = ev.newValue === null ? 'licht' : stand(ev.newValue);
    if (v) { gekozen = v; weergave(); }
  });
  /* Waar het lid mee bezig was: alleen pad en titel van de schermen in dit
     tabblad, zodat de Edge ernaar terug kan vegen. Geen inhoud, geen query. */
  function bezig() {
    try { return JSON.parse(w.sessionStorage.getItem('rtg_ds_bezig') || '[]'); } catch (e) { return []; }
  }
  if (!gast) d.addEventListener('DOMContentLoaded', function () {
    if (d.documentElement.classList.contains('ds-ingebed')) return;
    var pad = w.location.pathname, lijst = bezig().filter(function (x) { return x && x.pad !== pad; });
    lijst.unshift({ pad: pad, titel: String(d.title || pad).slice(0, 80) });
    try { w.sessionStorage.setItem('rtg_ds_bezig', JSON.stringify(lijst.slice(0, 6))); } catch (e) {}
  }, { once: true });

  /* RTGDs.hulp is voor de Edge-scripts hieronder, niet voor schermen. */
  w.RTGDs = { versie: 1, token: token, vrager: vrager, weergave: weergave, weergaven: WEERGAVEN, bezig: bezig, gast: gast,
    hulp: { ICONEN: ICONEN, lippen: lippen, svg: svg, el: el } };

  /* De zoekknop in de kop opent de sprong (shared/sprong.js, door de server
     op elke pagina gezet): twee tikken naar elke functie (TIKKEN.md). */
  d.addEventListener('click', function (ev) {
    var z = ev.target.closest && ev.target.closest('[data-ds-zoek]');
    if (z && w.RTGSprong) { ev.preventDefault(); w.RTGSprong.open(); }
  });

  /* De DS-Edge is een andere presentatie van dezelfde context, geen tweede
     contextmotor. Laad daarom eerst de bestaande, alleen-lezende
     blikveldcontracten en daarna de twee DS-presentatiescripts. */
  function laadScript(pad) {
    var script = document.createElement('script');
    script.src = pad; script.async = false;
    document.head.appendChild(script);
  }
  /* Het blikveld ontleent de vaste wereld eerst aan het centrale
     routecontract. Basis laadt dit contract ook, maar pas als deferred script;
     dan kon een vroeg Edge-oordeel tijdelijk op het pagina-attribuut vallen. */
  laadScript('/shared/edge/brand.js');
  laadScript('/shared/rtg-world-identity.js');
  laadScript('/shared/edge/actiestaat.js');
  laadScript('/shared/edge/blikveld-hoofdactie.js');
  laadScript('/shared/edge/blikveld.js');
  laadScript('/shared/edge/rahulzicht.js');
  laadScript('/shared/edge/conceptwerk.js');
  laadScript('/shared/rahul-tab/reisbewaren.js');
  laadScript('/shared/edge/concepthost.js');
  laadScript('/ds/edge.js');
  laadScript('/ds/edge-modi.js');
  laadScript('/shared/rahul-tab/brengen.js');
  /* De Edge als tweede scherm (EDGE.md par. 15), op elk DS-scherm
     (eigenaarsbesluit 22 december 2026). Ingebed is er geen Edge. */
  if (!d.documentElement.classList.contains('ds-ingebed')) {
    laadScript('/ds/edge-context.js');
    laadScript('/ds/edge-voet.js');
    laadScript('/ds/edge-scherm.js');
    laadScript('/ds/edge-nu.js');
    /* In de leden-app bezit app-main de gesprekken al. */
    if (!gast) { laadScript('/shared/stroom.js'); laadScript('/ds/edge-gesprek.js'); }
    laadScript('/ds/edge-app.js');
  }
}(window, document));
