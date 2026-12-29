/* Keep the original nodes, listeners and screen state inside the common frame.
   Embedded apps use their parent's frame; only the outer document owns Edge. */
(function (w, d) {
  'use strict';
  var overlays = 'script,style,link,template,dialog,[role="dialog"],.scrim,.palet,.melding,.toast,.ds-edge-command,.skip,.skip-link,.vis-verborgen,.rtg-rahul-page,.rtg-edge-chrome,.rtg-adaptive-shell,.rtg-adaptive-bar,.rnd-toets,.rnd-hint,.ios-thuis,.rtg-spring,#rtfOnb';
  function prepare() {
    if (d.body.dataset.worldHome) return d.querySelector('main');
    var surface = d.createElement('div');
    surface.className = 'wd-page';
    surface.dataset.rtgScreenSurface = '';
    surface.setAttribute('role', 'region');
    surface.setAttribute('aria-label', d.title || 'RTG');
    var ds = d.documentElement.hasAttribute('data-ds');
    var shared = '.ds-edge,.ds-melding,.ds-rahul,.ds-samen-venster,.ds-samen-banner,.ds-samen-ingang,.ds-handenvrij__balk,.ds-handenvrij__chat';
    var nodes = Array.from(d.body.children).filter(function (el) {
      return !(ds && el.matches(shared)) && !el.matches(overlays) && !el.className.toString().startsWith('rtg-edge-') && !el.className.toString().startsWith('rtg-adaptive-');
    });
    d.body.insertBefore(surface, nodes[0] || null);
    nodes.forEach(function (el) { move(surface, el); });
    var canvas = w.RTGHeritageRegistry && w.RTGHeritageRegistry.canvas[w.location.pathname];
    /* De registerselector wijst vaak naar het canvas BINNEN de bestaande
       schermwortel (bord, schrift, camera). Alleen matches() op de directe
       body-kinderen miste die routes, waardoor hun werkvlak op inhoudshoogte
       inklapte zodra een zijpaneel sloot. */
    if (canvas && nodes.some(function (el) { return el.matches(canvas) || !!el.querySelector(canvas); })) surface.dataset.rtgCanvasSurface = 'true';
    return surface;
  }
  /* Verhuizen zonder herladen. Een gewone appendChild haalt een element los en
     zet het terug, en een <iframe> laadt dan opnieuw: de surfaces van de
     werkruimte laadden daardoor twee keer en verloren hun stand. moveBefore()
     verhuist atomisch; waar hij ontbreekt blijft het de gewone verhuizing. */
  function move(parent, node, before) {
    if (parent.moveBefore && node.isConnected && parent.isConnected) {
      try { parent.moveBefore(node, before || null); return node; } catch (e) {}
    }
    return parent.insertBefore(node, before || null);
  }
  function guard(root, home) {
    var locked = false, oldHidden = false, ds = d.documentElement.hasAttribute('data-ds');
    // The new people column precedes the original main. Keep bypass navigation
    // first in document order, including routes whose main appears after login.
    var skip = d.querySelector('.rtg-spring,a[href^="#"][class*="skip"]') || d.createElement('a');
    skip.classList.add('wd-skip'); skip.classList.add('ds-basis__spring');
    skip.textContent = skip.textContent || 'Naar de inhoud';
    if (!home.id) home.id = 'rtgWorldContent';
    function bestemming() {
      // De DS-wrapper is mobiel display:contents en kan geen focus dragen.
      var target = locked ? d.getElementById('rtf-toegang-slot') :
        ds && home.classList.contains('wd-page') ? home.querySelector('main,[role="main"]') || home : home;
      if (target) {
        if (!target.id) target.id = home.id + 'Main';
        /* Fragmentnavigatie via het bestaande begrensde springlinkcontract;
           setAttribute houdt dit aantoonbaar navigatie en nooit een loader. */
        target.setAttribute('tabindex', '-1'); skip.setAttribute('href', '#' + target.id);
      }
      return target;
    }
    bestemming();
    d.body.prepend(skip);
    skip.addEventListener('click', function (e) {
      e.preventDefault();
      var target = bestemming();
      if (target) { target.focus(); target.scrollIntoView({block:'start'}); }
    });
    function sync() {
      // De bestaande netwerkowner deelt de inhoudsvloer, ook als zijn rail
      // vóór de werkruimte ontstond of deze een wereld-main als home gebruikt.
      var net = ds && d.querySelector('.ds-net');
      if (net && (net.parentNode !== home || home.firstChild !== net)) move(home, net, home.firstChild);
      var command = d.getElementById('rtgCommand');
      if (command && home.classList.contains('wd-page') && command.parentNode !== home) home.appendChild(command);
      var gate = d.getElementById('rtf-toegang-slot');
      if (gate && d.documentElement.classList.contains('rtf-toegang-dicht')) {
        if (gate.tagName === 'DIALOG') {
          if (gate.open) gate.close();
          var panel = d.createElement('section'); panel.id = gate.id;
          panel.className = gate.className;
          panel.setAttribute('role', 'main');
          panel.setAttribute('aria-live', 'polite');
          while (gate.firstChild) panel.appendChild(gate.firstChild);
          gate.replaceWith(panel); gate = panel;
        }
        if (!locked) { oldHidden = home.hidden; locked = true; }
        home.hidden = true; home.inert = true;
        d.body.dataset.rtgDesktopAccess = 'locked';
        if (gate.parentNode !== root) {
          // The permission gate remains the only usable content. Navigation
          // may leave the room; it never unlocks the protected page.
          /* De poort is tijdens een gesloten sessie de hoofdtaak, dus zij staat
             vóór de ondersteunende rails en binnen de eerste mobiele zichtzone. */
          root.insertBefore(gate, root.firstChild);
          gate.classList.add('wd-access'); gate.style.cssText = '';
        }
      } else if (locked) {
        home.hidden = oldHidden; home.inert = false; locked = false;
        delete d.body.dataset.rtgDesktopAccess;
      }
      bestemming();
    }
    var watch = new MutationObserver(sync);
    watch.observe(d.documentElement, { attributes:true, attributeFilter:['class'] });
    watch.observe(d.body, { childList:true });
    sync(); w.addEventListener('pagehide', function () { watch.disconnect(); });
  }
  w.RTGDesktopSurface = { prepare: prepare, guard: guard, move: move };
})(window, document);
