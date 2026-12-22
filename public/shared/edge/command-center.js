/* De balk van de leden-app: de Edge van het Design System als gast
   (EDGE.md par. 15.2). Dit bestand bezit alleen de plek en het moment: de
   Edge staat er zodra de werktafel mag bestaan en gaat weg bij uitloggen.
   Daarboven staat de rij van het tweede vlak van de werktafel. */
(function (w, d) {
  'use strict';
  if (w.RTGPersonalCommand) return;
  var root, toolbar, geladen = false, wacht = null;
  function el(tag, cls, text) { var n = d.createElement(tag); n.className = cls || ''; if (text) n.textContent = text; return n; }
  function button(text, action) { var b = el('button', 'ds-edge-command__button', text); b.type = 'button'; b.onclick = action; return b; }
  function command() { return w.RTGCommand && w.RTGCommand.actief && w.RTGCommand.actief() ? w.RTGCommand : null; }
  function open(query) {
    if (!command()) { if (w.RTGSprong) w.RTGSprong.open(); return; }
    mount();
    if (w.RTGDs && w.RTGDs.edgeApp) w.RTGDs.edgeApp.zoek(query || ''); else wacht = query || '';
  }
  function surfaces() {
    var C = command(), s = C && C.getSurfaceState(), sluit = toolbar.querySelector('[data-edge-sluit]');
    toolbar.hidden = !s || !s.edge;
    root.dataset.edgeOpen = String(!!(s && s.edge));
    sluit.textContent = 'Sluiten'; delete sluit.dataset.zeker;
    if (!s || !s.edge) return;
    toolbar.querySelector('strong').textContent = s.edge.title;
    var groter = toolbar.querySelector('[data-edge-expand]');
    groter.textContent = s.expanded ? 'Verkleinen' : 'Vergroten';
    groter.setAttribute('aria-expanded', String(s.expanded));
    toolbar.querySelector('[data-edge-swap]').disabled = !s.main;
  }
  function retireNavigation() {
    // Alleen de oude knoppenrij verdwijnt. De echte gesprek- en actielagen blijven leven.
    d.querySelectorAll('.rtg-adaptive-bar').forEach(function (n) {
      n.classList.remove('rtg-adaptive-bar'); n.classList.add('ds-edge-retired'); n.hidden = true;
      var host = n.closest('.rtg-adaptive-edge'); if (host) host.classList.add('ds-edge-retired-host');
    });
  }
  function bouw() {
    root = el('section', 'ds-edge-command'); root.setAttribute('aria-label', 'RTG Edge');
    toolbar = el('div', 'ds-edge-command__toolbar'); toolbar.hidden = true;
    var wissel = button('Wisselen', function () { command().swapSurfaces(); surfaces(); }); wissel.dataset.edgeSwap = '';
    var groter = button('Vergroten', function () { var C = command(); C.setEdgeExpanded(!C.getSurfaceState().expanded); }); groter.dataset.edgeExpand = '';
    /* Sluiten kan niet-opgeslagen werk kosten, dus vraagt het een tweede tik. */
    var sluit = button('Sluiten', function () {
      if (sluit.dataset.zeker) return command().closeEdge();
      sluit.dataset.zeker = '1'; sluit.textContent = 'Echt sluiten?';
    }); sluit.dataset.edgeSluit = '';
    toolbar.append(el('strong'), wissel, groter, sluit);
    root.append(toolbar);
  }
  function mount() {
    if (root && root.isConnected) return;
    if (!root) bouw();
    d.body.append(root); d.body.classList.add('ds-edge-gastheer'); retireNavigation(); surfaces();
    if (!geladen) {
      geladen = true;
      w.addEventListener('rtg-ds-edge-klaar', function () {
        w.dispatchEvent(new w.CustomEvent('rtg-edge-command-ready'));
        if (wacht !== null) { w.RTGDs.edgeApp.zoek(wacht); wacht = null; }
      }, { once: true });
      var s = el('script'); s.src = '/ds/shell.js'; d.head.append(s);
    } else w.dispatchEvent(new w.CustomEvent('rtg-edge-command-ready'));
  }
  function sync() {
    if (command()) { mount(); surfaces(); return; }
    if (!root || !root.isConnected) return;
    /* Uitgelogd: niets van dit lid blijft in de Edge staan. */
    if (w.RTGDs && w.RTGDs.edgeScherm) w.RTGDs.edgeScherm.wis();
    root.remove(); d.body.classList.remove('ds-edge-gastheer');
    d.querySelectorAll('.ds-edge-retired-host').forEach(function (n) { n.classList.remove('ds-edge-retired-host'); });
    d.querySelectorAll('.ds-edge-retired').forEach(function (n) { n.classList.remove('ds-edge-retired'); n.classList.add('rtg-adaptive-bar'); n.hidden = false; });
  }
  function start() {
    var app = d.getElementById('app'); if (!app) return;
    new MutationObserver(sync).observe(app, { attributes: true, attributeFilter: ['class'] });
    w.addEventListener('rtg-command-surfacechange', sync);
    w.addEventListener('rtg-adaptive-ready', function () { if (root && root.isConnected) retireNavigation(); });
    d.addEventListener('keydown', function (e) { if (command() && (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); e.stopImmediatePropagation(); open(); } }, true);
    sync();
  }
  w.RTGPersonalCommand = Object.freeze({ open: open });
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', start); else start();
})(window, document);
