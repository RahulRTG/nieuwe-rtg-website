/* Public display controls use the existing Edge action sheet. No second dock. */
(function (w, d) {
  'use strict';
  var P = w.RTGPublicPlatform, panel, returnTo;
  var words = {
    desktopSettings: ['Uw weergave', 'Your display'], desktopClose: ['Sluiten', 'Close'],
    desktopSearch: ['Zoek op deze pagina', 'Search this page'], desktopLanguage: ['Taal kiezen', 'Choose language'],
    desktopFull: ['Volledig scherm', 'Full screen'], desktopExit: ['Verlaat volledig scherm', 'Exit full screen'],
    desktopFailed: ['De browser staat volledig scherm nu niet toe.', 'The browser cannot enter full screen right now.'],
    desktopKeys: ['Ctrl / ⌘ K om te zoeken. Escape om te sluiten. Tab om verder te gaan.', 'Ctrl / ⌘ K to search. Escape to close. Tab to move forward.']
  };
  Object.keys(words).forEach(function (key) {
    w.RTGPublicContent.words[key] = words[key];
    if (w.I18N && w.I18N.en) w.I18N.en['public.' + key] = words[key][1];
  });
  function restore() {
    var target = returnTo && returnTo.isConnected && returnTo.getClientRects().length ? returnTo : d.querySelector('.ds-public-edge-toggle,[data-public-menu],[data-magazine-menu]');
    if (target) target.focus({ preventScroll: true });
  }
  function handoff(run) { panel.close(); restore(); run(); }
  function create() {
    panel = P.node('dialog', null, 'ds-reisinstellingen'); panel.id = 'rtgDesktopSettings';
    panel.setAttribute('aria-labelledby', 'rtgDesktopSettingsTitle');
    var head = P.node('div', null, 'ds-reisinstellingen__kop'), title = P.node('h2', 'desktopSettings'); title.id = 'rtgDesktopSettingsTitle';
    var close = P.button('desktopClose', function () { panel.close(); }, 'ds-reisinstellingen__actie');
    head.append(title, close); panel.append(head);
    if (w.RTGCommand) panel.append(P.button('desktopSearch', function () { handoff(function () { w.RTGCommand.open(); }); }, 'ds-reisinstellingen__actie'));
    panel.append(P.button('desktopLanguage', function () { handoff(function () { w.RTGi18n.openModal(); }); }, 'ds-reisinstellingen__actie'));
    if (d.fullscreenEnabled && d.documentElement.requestFullscreen) {
      var status = P.node('p', null, 'ds-reisinstellingen__status'); status.setAttribute('role', 'status');
      var fullscreen = P.button(null, async function () {
        try { if (d.fullscreenElement) await d.exitFullscreen(); else await d.documentElement.requestFullscreen(); status.textContent = ''; }
        catch (_) { status.textContent = P.copy('desktopFailed'); }
      }, 'ds-reisinstellingen__actie'); fullscreen.dataset.publicFullscreen = '';
      function label() { fullscreen.textContent = P.copy(d.fullscreenElement ? 'desktopExit' : 'desktopFull'); }
      d.addEventListener('fullscreenchange', label); w.addEventListener('rtglang', label); label(); panel.append(fullscreen, status);
    }
    panel.append(P.node('p', 'desktopKeys', 'ds-reisinstellingen__hulp')); d.body.append(panel);
    panel.addEventListener('close', function () { if (!d.querySelector('dialog[open]')) restore(); });
    panel.addEventListener('click', function (e) {
      if (e.target !== panel) return;
      var r = panel.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) panel.close();
    });
  }
  P.appendDisplaySettings = function (container) {
    var button = P.button('desktopSettings', function () {
      returnTo = d.querySelector('.ds-public-edge-toggle') || button; if (w.RTGAdaptiveEdge) w.RTGAdaptiveEdge.setState('dock');
      if (!panel) create(); if (d.querySelector('dialog[open]')) return;
      panel.showModal(); panel.querySelector('button').focus();
    }, 'pp-menu-item');
    button.dataset.publicDisplaySettings = ''; button.setAttribute('aria-haspopup', 'dialog'); button.setAttribute('aria-controls', 'rtgDesktopSettings'); container.append(button);
  };
})(window, document);
