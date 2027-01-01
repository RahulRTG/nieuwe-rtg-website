/* RTG Design System: de Edge, de vorm en het wisselen.

   Een modus is een functie die de balk vult (/ds/edge-modi.js). Een scherm
   wisselt met RTGDs.edge.modus(naam, opties) en gaat terug met .terug(). Zo
   houdt een lid zijn plek: Rahul openen op een hotelpagina en weer sluiten
   laat de pagina, het formulier en de scrollpositie staan. De Edge
   presenteert bevoegdheid en verleent haar nooit (EDGE.md): een handeling is
   altijd een functie van het scherm, en de server beslist. */
(function (w, d) {
  'use strict';
  var R = w.RTGDs;
  if (!R || R.edge) return;
  var h = R.hulp, el = h.el, svg = h.svg;
  var MODI = {};
  var edge = null, balk = null, blad = null, modusNaam = null, vorige = [], terugFocus = null;
  var standSessie;
  /* Alleen een wisgrens voor vluchtige UI, nooit een bevoegdheidsoordeel.
     De sessiesleutels zijn die van shared/accounts-os.js. */
  function sessieGrens() {
    try {
      return JSON.stringify(['rtg_member_token', 'rtg_sup_token', 'rtg_office_token',
        'rtg_pda_token', 'rtf_sessie'].map(function (k) { return w.localStorage.getItem(k); }));
    } catch (e) { return null; }
  }
  function zelfdeSessie() {
    var nu = sessieGrens(), gelijk = nu !== null && nu === standSessie;
    standSessie = nu;
    if (!gelijk) vorige = [];
    return gelijk;
  }

  /* Eén gereedsignaal voor de DS-presentatie. Tijdens de migratie wachten nog
     consumenten op het bestaande rtgDesktopState-contract. Dat attribuut zegt
     hier uitsluitend dat de ene DS-Edge bedienbaar is; er wordt geen oude
     World Desktop-shell of tweede controller opgebouwd. */
  function gereed() {
    if (!d.body || R.gast) return;
    d.body.dataset.dsReady = 'true';
    /* Het scriptlabel voor de oude World Desktop-runtime kan tijdens de
       migratie nog in een DS-document staan. Die runtime slaat DS-schermen
       bewust over; de ene DS-Edge levert daarom zelf het gereedsignaal. */
    d.body.dataset.rtgDesktopState = 'ready';
  }

  function knop(naam, label, icoon, extra) {
    var b = el('button', 'ds-edge__knop' + (extra ? ' ' + extra : ''), { type: 'button', 'data-ds-edge': naam });
    b.innerHTML = (icoon || '') + '<span' + (icoon ? ' class="ds-verborgen"' : '') + '></span>';
    b.querySelector('span').textContent = label;
    b.setAttribute('title', label);
    return b;
  }
  function linkKnop(href, label, icoon) {
    var a = el('a', 'ds-edge__knop', { href: href });
    a.innerHTML = icoon + '<span class="ds-verborgen"></span>';
    a.querySelector('span').textContent = label;
    a.setAttribute('title', label);
    return a;
  }
  function rahulKnop() {
    var b = el('button', 'ds-edge__knop ds-edge__knop--rahul', { type: 'button', 'data-ds-edge': 'rahul', 'aria-label': 'Persoonlijk commandocentrum' });
    b.innerHTML = h.lippen();
    b.addEventListener('click', function () {
      openBlad('Uw commandocentrum', b, lijst([
        { label: 'Zoek alle functies', doe: function () { if (w.RTGSprong) w.RTGSprong.open(); } },
        { label: 'Vraag Rahul', doe: function () { api.modus('rahul'); } },
        { label: 'Berichten en gesprekken', href: '/apps/comm.html' },
        { label: 'Media', href: '/apps/media.html' }
      ]));
    });
    return b;
  }
  function bladKnop(naam, label, icoon, titel, vul) {
    var b = knop(naam, label, icoon);
    b.setAttribute('aria-controls', 'dsEdgeBlad');
    b.setAttribute('aria-expanded', 'false');
    b.addEventListener('click', function () {
      if (!blad.hidden) return sluitBlad();
      var inhoud = vul();
      openBlad(titel, b, inhoud);
      volg(inhoud, vul);
    });
    return b;
  }
  /* Een open blad volgt het scherm, maar alleen bij echt verschil: een knop
     mag niet onder een tik verdwijnen. */
  function volg(inhoud, vul) {
    if (!w.RTGAdaptief) return;
    var begonnen = false, stop = w.RTGAdaptief.opContext(function () {
      if (!begonnen) return;
      if (inhoud.parentNode !== blad) return stop();
      var vers = vul();
      if (vers.innerHTML === inhoud.innerHTML) return;
      var had = inhoud.contains(d.activeElement);
      blad.replaceChild(vers, inhoud);
      inhoud = vers;
      var eerste = had && inhoud.querySelector('a,button,input,textarea');
      if (eerste) eerste.focus({ preventScroll: true });
    });
    begonnen = true;
  }

  function openBlad(titel, bron, inhoud) {
    terugFocus = bron || d.activeElement;
    blad.textContent = '';
    var kop = el('h2', 'ds-edge__bladtitel', { id: 'dsEdgeBladTitel' });
    kop.textContent = titel;
    blad.appendChild(kop);
    blad.appendChild(inhoud);
    blad.hidden = false;
    if (bron) bron.setAttribute('aria-expanded', 'true');
    var eerste = blad.querySelector('a,button,input,textarea');
    if (eerste) eerste.focus();
  }
  function sluitBlad() {
    if (!blad || blad.hidden) return;
    blad.hidden = true;
    blad.textContent = '';
    var open = balk.querySelector('[aria-expanded="true"]');
    if (open) open.setAttribute('aria-expanded', 'false');
    if (terugFocus && terugFocus.isConnected) {
      // Ontvouwen verbergt de lippenknop. Sluiten moet dan naar een
      // zichtbare bediening terugkeren, niet naar die verborgen opener.
      var bestemming = terugFocus.hidden
        ? balk.querySelector('[data-ds-edge="rahul"]') || balk.querySelector('button,a,input')
        : terugFocus;
      if (bestemming) bestemming.focus({ preventScroll: true });
    }
    terugFocus = null;
  }
  function lijst(regels) {
    var ul = el('ul', 'ds-edge__lijst');
    regels.forEach(function (r) {
      var li = el('li');
      var x = r.href ? el('a', 'ds-edge__regel', { href: r.href }) : el('button', 'ds-edge__regel', { type: 'button' });
      x.innerHTML = (r.icoon ? svg(r.icoon) : '') + '<span></span>';
      x.querySelector('span').textContent = r.label;
      x.setAttribute('aria-label', r.label);
      if (r.id) x.setAttribute('data-ds-action-id', r.id);
      if (r.doe) x.addEventListener('click', function () { sluitBlad(); r.doe(); });
      li.appendChild(x);
      ul.appendChild(li);
    });
    return ul;
  }

  /* Ingebed (een kader, ?embed=1 of een Command-blad) heeft het scherm de
     bediening van zijn ouder: "geen tweede Edge, en de lokale vaste chrome
     van het kind wordt onderdrukt" (ONTWERP.md). Dus ook geen tweede kop met
     zoeken, merk en account; die draagt de ouder al. De handelingen van het
     scherm zelf blijven gewoon op het scherm staan. */
  function ingebed() {
    try { if (w.self !== w.top) return true; } catch (e) { return true; }
    return /(?:^|[?&])embed=1(?:&|$)/.test(w.location.search || '');
  }
  function maak() {
    if (edge) return;
    /* shell.js zet .ds-ingebed al in <head> (de kop verdwijnt dan zonder flits,
       kop.css); hier volgt het attribuut waar de werkruimte op wacht. De kop
       blijft in de DOM: de ouderwerkruimte presenteert haar expliciet
       gedeclareerde acties via dezelfde Edge. Verwijderen maakte die acties
       onbereikbaar en brak bovendien hun bestaande listeners. */
    if (d.documentElement.classList.contains('ds-ingebed') || ingebed()) {
      d.documentElement.setAttribute('data-ds-ingebed', '1');
      gereed();
      return;
    }
    if (d.body.hasAttribute('data-ds-geen-edge')) { gereed(); return; }
    edge = el('div', 'ds-edge');
    blad = el('section', 'ds-edge__blad', { id: 'dsEdgeBlad', role: 'dialog', 'aria-modal': 'false', 'aria-labelledby': 'dsEdgeBladTitel' });
    blad.hidden = true;
    balk = el('nav', 'ds-edge__balk', { 'aria-label': 'RTG Edge' });
    edge.appendChild(blad);
    edge.appendChild(balk);
    if (R.gast) { edge.classList.add('ds-edge--gast'); R.gast.host().appendChild(edge); R.weergave(); }
    else { d.body.appendChild(edge); d.documentElement.classList.add('ds-edge-aan'); }
    d.addEventListener('keydown', function (ev) {
      if (ev.key !== 'Escape') return;
      if (!blad.hidden) sluitBlad();
      else if (vorige.length) api.terug();
    });
    zet(MODI.navigatie ? 'navigatie' : null);
  }
  function zet(naam, opties) {
    if (!balk || !naam) return;
    if (!MODI[naam]) throw new Error('RTGDs.edge: onbekende modus ' + naam);
    sluitBlad();
    balk.textContent = '';
    balk.setAttribute('data-ds-modus', naam);
    modusNaam = naam;
    standSessie = sessieGrens();
    MODI[naam](opties);
    gereed();
  }

  /* Alleen de levende bediening tijdelijk parkeren: geen opslag, kopie van
     domeingegevens of opnieuw uitgevoerde listeners bij terugkeer. */
  function bewaarStand() {
    return { naam: modusNaam, nodes: Array.prototype.slice.call(balk.childNodes),
      focus: balk.contains(d.activeElement) ? d.activeElement : null };
  }

  var api = {
    modus: function (naam, opties) {
      if (!MODI[naam]) throw new Error('RTGDs.edge: onbekende modus ' + naam);
      if (!edge) maak();
      if (zelfdeSessie() && balk && modusNaam && modusNaam !== naam) {
        vorige.push(bewaarStand());
        if (vorige.length > 8) vorige.shift();
      }
      zet(naam, opties);
    },
    terug: function () {
      if (!zelfdeSessie()) return zet('navigatie');
      var stand = vorige.pop();
      if (!stand) return zet('navigatie');
      sluitBlad();
      balk.textContent = '';
      stand.nodes.forEach(function (node) { balk.appendChild(node); });
      modusNaam = stand.naam;
      balk.setAttribute('data-ds-modus', modusNaam);
      if (stand.focus && stand.focus.isConnected) stand.focus.focus();
      gereed();
    },
    huidig: function () { return modusNaam; },
    modi: function () { return Object.keys(MODI); },
    /* Voor /ds/edge-modi.js: een modus registreren en de bouwstenen lenen. */
    registreer: function (naam, vul) {
      MODI[naam] = (R.gast && R.gast.modi[naam]) || vul;
      if (balk && !modusNaam && naam === 'navigatie') zet('navigatie');
    },
    delen: {
      balk: function () { return balk; }, knop: knop, linkKnop: linkKnop, rahulKnop: rahulKnop,
      bladKnop: bladKnop, openBlad: openBlad, sluitBlad: sluitBlad, lijst: lijst
    }
  };
  R.edge = api;
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', maak, { once: true });
  else maak();
}(window, document));
