/* Desktop guest tools project existing navigation and app destinations only. */
(function (w, d) {
  'use strict';
  d.addEventListener('DOMContentLoaded', function () {
    var P = w.RTGPublicPlatform;
    if (!P || !w.RTGCommand || !d.querySelector('.ds-beleving-bediening')) return;
    var words = { deskFind: ['Vind uw volgende stap', 'Find your next step'], deskSearch: ['Zoek of veeg omhoog', 'Search or swipe up'], deskApp: ['Verder in de app', 'Continue in the app'], deskGuest: ['Uw eigen omgeving', 'Your own space'], deskSettings: ['Uw desktop', 'Your desktop'], deskSettingsLabel: ['Instellingen', 'Settings'], deskClose: ['Sluiten', 'Close'], deskLanguage: ['Taal', 'Language'], deskFullscreen: ['Volledig scherm', 'Full screen'], deskExitFullscreen: ['Verlaat volledig scherm', 'Exit full screen'], deskFullscreenFailed: ['De browser staat volledig scherm nu niet toe.', 'The browser cannot enter full screen right now.'], deskSections: ['Alle onderdelen', 'All sections'], deskKeys: ['Bediening binnen handbereik', 'Controls within reach'], deskKeysBody: ['Ctrl / ⌘ K om te zoeken. Escape om te sluiten. Tab om verder te gaan. Veeg omhoog op de Edge om te typen.', 'Ctrl / ⌘ K to search. Escape to close. Tab to move forward. Swipe up on Edge to type.'] };
    Object.keys(words).forEach(function (key) { w.RTGPublicContent.words[key] = words[key]; w.I18N.en['public.' + key] = words[key][1]; });
    var desk = P.node('aside', null, 'ds-reisdesk'); desk.dataset.publicWorld = 'living'; desk.setAttribute('aria-label', 'RTG');
    var search = P.button(null, function () { w.RTGCommand.open(); }, 'ds-reisdesk__zoeken');
    var label = P.node('span'), shortcut = P.node('kbd'); shortcut.textContent = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘ K' : 'Ctrl K';
    label.append(P.node('strong', 'deskFind'), P.node('small', 'deskSearch'));
    search.append(P.icon('search'), label, shortcut); search.setAttribute('aria-haspopup', 'dialog'); search.setAttribute('aria-controls', 'commandDialog');
    var app = P.appLink('ds-reisdesk__app', 'deskApp'), context = P.node('small', 'deskGuest');
    var controls = P.node('div', null, 'ds-reisdesk__rechts');
    var settings = P.button(null, showSettings, 'ds-reisdesk__instellingen'); settings.append(P.icon('settings')); settings.setAttribute('aria-label', P.copy('deskSettingsLabel')); settings.dataset.i18nAria = 'public.deskSettingsLabel'; settings.setAttribute('aria-haspopup', 'dialog'); settings.setAttribute('aria-controls', 'rtgDesktopSettings');
    app.prepend(context); controls.append(settings, app); desk.append(search, controls); d.body.append(desk);
    d.body.classList.add('ds-beleving-onderrand');
    var wide = w.matchMedia('(min-width: 1200px) and (min-height: 600px)'), language = d.querySelector('.pp-header .pp-language'), marker = d.createComment('desktop-language');
    var panel = P.node('dialog', null, 'ds-reisinstellingen'), panelHead = P.node('div', null, 'ds-reisinstellingen__kop'), title = P.node('h2', 'deskSettings'), closePanel = P.button('deskClose', function () { panel.close(); }, 'ds-reisinstellingen__actie'), languageRow = P.node('div', null, 'ds-reisinstellingen__taal'), restoreSettings = true;
    panel.id = 'rtgDesktopSettings'; title.id = 'rtgDesktopSettingsTitle'; panel.setAttribute('aria-labelledby', title.id); panel.dataset.publicWorld = 'living';
    panelHead.append(title, closePanel); languageRow.append(P.node('span', 'deskLanguage')); panel.append(panelHead, languageRow);
    panel.append(P.button('deskFind', function () { handoff(); w.RTGCommand.open(); }, 'ds-reisinstellingen__actie'));
    if (d.fullscreenEnabled && d.documentElement.requestFullscreen) {
      var fullscreen = P.button(null, async function () {
        try { if (d.fullscreenElement) await d.exitFullscreen(); else await d.documentElement.requestFullscreen(); fullscreenStatus.textContent = ''; }
        catch (error) { fullscreenStatus.textContent = P.copy('deskFullscreenFailed'); }
      }, 'ds-reisinstellingen__actie'), fullscreenStatus = P.node('p', null, 'ds-reisinstellingen__status'); fullscreenStatus.setAttribute('role', 'status');
      function fullscreenLabel() { fullscreen.textContent = P.copy(d.fullscreenElement ? 'deskExitFullscreen' : 'deskFullscreen'); }
      fullscreenLabel(); d.addEventListener('fullscreenchange', fullscreenLabel); w.addEventListener('rtglang', fullscreenLabel); panel.append(fullscreen, fullscreenStatus);
    }
    panel.append(P.button('deskSections', function () { handoff(); var menu = d.querySelector('.ds-beleving-edgebar [data-rtg-adaptive-action="menu"]'); if (menu) menu.click(); }, 'ds-reisinstellingen__actie'));
    var help = P.node('section', null, 'ds-reisinstellingen__hulp'); help.append(P.node('h3', 'deskKeys'), P.node('p', 'deskKeysBody')); panel.append(help); d.body.append(panel);
    function showSettings() { if (d.querySelector('dialog[open]')) return; restoreSettings = true; panel.showModal(); closePanel.focus(); }
    function handoff() { restoreSettings = false; panel.close(); settings.focus({ preventScroll: true }); }
    panel.addEventListener('close', function () { if (restoreSettings && wide.matches) settings.focus({ preventScroll: true }); });
    panel.addEventListener('click', function (e) { if (e.target === panel) { var r = panel.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) panel.close(); } });
    d.addEventListener('keydown', function (e) { if (e.key === 'Escape' && panel.open) { e.preventDefault(); e.stopImmediatePropagation(); panel.close(); } }, true);
    if (language) language.before(marker);
    if (language) language.addEventListener('click', function () { if (panel.open) handoff(); }, true);
    function layout() { var closed=d.body.dataset.publicEdgeClosed==='true';desk.inert=closed;if ((!wide.matches||closed) && panel.open) panel.close(); if (!language) return; if (wide.matches&&!closed) languageRow.append(language); else marker.after(language); }
    new MutationObserver(layout).observe(d.body,{attributes:true,attributeFilter:['data-public-edge-closed']});
    wide.addEventListener('change', layout); layout();
    function typing() { if (w.RTGAdaptiveEdge) w.RTGAdaptiveEdge.setState('dock','activate'); search.focus({ preventScroll: true }); w.RTGCommand.open(); }
    var start, suppress = false;
    function surface(target) { return wide.matches && target.closest('.ds-reisdesk,.ds-beleving-edgebar'); }
    d.addEventListener('dragstart', function (e) { if (surface(e.target)) e.preventDefault(); });
    d.addEventListener('pointerdown', function (e) { suppress = false; start = surface(e.target) && e.button === 0 ? { x: e.clientX, y: e.clientY } : null; }, true);
    d.addEventListener('pointercancel', function () { start = null; });
    d.addEventListener('pointerup', function (e) {
      var threshold = w.RTGGrammatica && w.RTGGrammatica.DREMPELS, point = start; start = null;
      if (wide.matches && threshold && point && point.y - e.clientY >= threshold.omhoog && point.y - e.clientY > Math.abs(e.clientX - point.x)) { suppress = true; typing(); }
    });
    d.addEventListener('click', function (e) { if (suppress) { suppress = false; if (surface(e.target)) { e.preventDefault(); e.stopImmediatePropagation(); } } }, true);
    d.addEventListener('wheel', function (e) { var threshold = w.RTGGrammatica && w.RTGGrammatica.DREMPELS; if (surface(e.target) && threshold && !e.ctrlKey && e.deltaY >= threshold.omhoog && e.deltaY > Math.abs(e.deltaX)) { e.preventDefault(); typing(); } }, { passive: false });
    function refresh() {
      var publicApp = w.RTGPublicApp, room;
      if (publicApp) {
        var world = publicApp.shell.current() === 'werelden' ? w.RTGExperience.currentWorld() : 'travel';
        room = d.querySelector('[data-room="' + world + '"] [data-app-truth-link]');
      } else room = d.querySelector('[data-public-cover] .world-actions a[href*="/apps/"], .world-actions a[href*="/apps/"]');
      if (room) {
        app.href = room.href;
        var title = room.closest('[data-room]');
        context.removeAttribute('data-i18n'); context.removeAttribute('data-i18n-source');
        context.textContent = title ? title.querySelector('[data-app-truth-name]').textContent : (d.querySelector('.world-label') || room).textContent.trim();
      }
    }
    new MutationObserver(refresh).observe(d.body, { attributes: true, attributeFilter: ['data-rtg-world'] });
    w.addEventListener('rtg-website-truth', refresh); w.addEventListener('rtglang', refresh); d.addEventListener('rtg-public-state', refresh); refresh();
  });
})(window, document);
