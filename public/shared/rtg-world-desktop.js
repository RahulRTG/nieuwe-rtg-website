/* Every screen uses the desktop standard. Embedded apps share the outer frame. */
(function (w, d) {
  'use strict';
  var started = false;
  /* EEN TIK GELDT VOOR WAT JE INDRUKTE. De schil, de V4-kop en late stijlbladen
     komen pas na de inhoud en verhuizen dan de pagina. Valt dat tussen indrukken
     en loslaten, dan ligt onder je vinger iets anders en krijgt de knop geen klik.
     Bleef de vinger liggen en verschoof de knop, dan gaat de tik alsnog naar
     de knop en telt de verdwaalde klik niet. Bij de muis komt er na zo'n verhuizing
     soms geen klik, dus dan meteen bij loslaten. Bij aanraken meldt pointerup altijd
     het element van het indrukken en kiest de browser het doel pas bij de klik, dus
     dan daar. Wegslepen blijft annuleren. */
  var druk = null, gemist = null, BEDIENING = 'button,a[href],summary,label,input,[role="button"]';
  function plek(el) { var r = el.getBoundingClientRect(); return { x: r.left, y: r.top, er: r.width > 0 && r.height > 0 }; }
  /* De klik landt op het onderdeel dat je aanraakte en niet op de hele knop of link: in een regel die
     zelf een link is, zit ook een lade met eigen acties (shared/gebaar.js). */
  function klik(was) {
    if (was.doel.matches(':disabled')) return;
    var op = was.op.isConnected ? was.op : was.doel;
    op.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, composed: true, view: w, detail: 1 }));
  }
  w.addEventListener('pointerdown', function (e) {
    var doel = e.isPrimary && !e.button && e.target.closest && e.target.closest(BEDIENING);
    gemist = null;
    druk = doel ? { doel: doel, op: e.target, x: e.clientX, y: e.clientY, plek: plek(doel) } : null;
  }, true);
  w.addEventListener('pointercancel', function () { druk = null; }, true);
  w.addEventListener('pointerup', function (e) {
    var was = druk; druk = null;
    if (!was || !e.isPrimary || !was.doel.isConnected || was.doel.closest('[inert]')) return;
    if (Math.hypot(e.clientX - was.x, e.clientY - was.y) > 8) return;
    var nu = plek(was.doel);
    if (!nu.er || Math.hypot(nu.x - was.plek.x, nu.y - was.plek.y) < 2) return;
    var muis = e.pointerType === 'mouse';
    if (muis && was.doel.contains(e.target)) return;
    gemist = { doel: was.doel, op: was.op, tot: e.timeStamp + 600, klaar: muis };
    if (muis) klik(was);
  }, true);
  w.addEventListener('click', function (e) {
    var was = gemist;
    if (!was || !e.isTrusted || !e.detail) return;
    gemist = null;
    if (e.timeStamp > was.tot || (!was.klaar && (was.doel.contains(e.target) || !was.doel.isConnected))) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (!was.klaar) klik(was);
  }, true);
  function laadScript(path) {
    return new Promise(function (resolve, reject) {
      var worldDesktopScriptNode = document.createElement('script');
      worldDesktopScriptNode.src = path; worldDesktopScriptNode.async = false;
      worldDesktopScriptNode.onload = resolve; worldDesktopScriptNode.onerror = reject;
      document.head.appendChild(worldDesktopScriptNode);
    });
  }
  function start() {
    /* De bestaande Workspace Runtime ondersteunt het DS zelf: hij verhuist de
       live inhoud naar één wd-shell en laat de DS-Edge eigenaar van de globale
       bediening. Een data-ds-scherm hier uitsluiten verwijdert dus Spatial,
       panelen en sessiecontinuïteit in plaats van legacy-presentatie. */
    if (started || w.self !== w.top || new URLSearchParams(w.location.search).get('embed') === '1' ||
      d.body.dataset.publicPlatform) return;
    if (!d.body.dataset.rtgWorld || d.body.dataset.rtgWorld === 'redirect') return;
    started = true;
    var projection = d.body.hasAttribute('data-rtg-projectie');
    /* De projectie heeft uitsluitend openbare bediening. De DS-tak laadt
       geen persoonlijke Edge-context en geen oude vormlagen; de bestaande
       projectie-owner bewaart de gedeelde schermsessie. */
    var projectieDs = projection && d.documentElement.hasAttribute('data-ds');
    var taken = projectieDs ? [
      laadScript('/shared/rtg-edge-icons.js'),
      laadScript('/shared/edge/brand.js'),
      laadScript('/shared/interface/world-desktop-copy.js'),
      laadScript('/shared/interface/world-desktop-surface.js'),
      laadScript('/shared/interface/world-presentation.js'),
      laadScript('/shared/interface/world-desktop-projection.js')
    ] : projection ? [
      laadScript('/shared/rtg-edge-icons.js'),
      laadScript('/shared/rtg-adaptive-edge-core.js'),
      laadScript('/shared/rtg-adaptive-edge-input.js'),
      laadScript('/shared/rtg-adaptive-edge-surface.js'),
      laadScript('/shared/rtg-adaptive-edge-controls.js'),
      laadScript('/shared/rtg-adaptive-edge.js'),
      laadScript('/shared/interface/world-desktop-copy.js'),
      laadScript('/shared/interface/world-desktop-surface.js'),
      laadScript('/shared/interface/world-presentation.js'),
      laadScript('/shared/interface/world-desktop-projection.js')
    ] : [
      laadScript('/shared/rtg-heritage-registry.js'),
      laadScript('/shared/rtg-edge-icons.js'),
      laadScript('/shared/bestand-upload.js'),
      laadScript('/shared/experience-intent.js'),
      laadScript('/shared/interface/module-sdk.js'),
      laadScript('/shared/interface/workspace-world-catalog.js'),
      laadScript('/shared/interface/workspace-registries.js'),
      laadScript('/shared/interface/workspace-session.js'),
      laadScript('/shared/interface/workspace-intents.js'),
      laadScript('/shared/interface/workspace-policy.js'),
      laadScript('/shared/interface/workspace-assistant-manifest.js'),
      laadScript('/shared/interface/workspace-context.js'),
      laadScript('/shared/interface/workspace-navigation.js'),
      laadScript('/shared/interface/workspace-state.js'),
      laadScript('/shared/interface/workspace-orchestrator.js'),
      laadScript('/shared/interface/workspace-blueprints.js'),
      laadScript('/shared/interface/workspace-broker.js'),
      laadScript('/shared/interface/workspace-module-host.js'),
      laadScript('/shared/interface/workspace-runtime.js'),
      laadScript('/shared/interface/world-desktop-copy.js'),
      laadScript('/shared/interface/world-desktop-people.js'),
      laadScript('/shared/interface/world-desktop-frame.js'),
      laadScript('/shared/interface/world-widget-copy.js'),
      laadScript('/shared/interface/world-widget-data.js'),
      laadScript('/shared/interface/world-widget-geld.js'),
      laadScript('/shared/interface/world-widget-surfaces.js'),
      laadScript('/shared/interface/world-widget-tripbook.js'),
      laadScript('/shared/interface/world-widget-live.js'),
      laadScript('/shared/interface/world-widget-nodig.js'),
      laadScript('/shared/interface/world-desktop-cards.js'),
      laadScript('/shared/interface/world-desktop-surface.js'),
      laadScript('/shared/interface/world-presentation.js'),
      laadScript('/shared/interface/personal-images.js'),
      laadScript('/shared/interface/personal-image-editor.js'),
      laadScript('/shared/interface/world-desktop-home.js')
    ];
    Promise.all(taken).then(function () { if (projection) w.RTGDesktopProjection.start(); else w.RTGDesktopHome.start(); }).catch(function (error) {
      d.body.dataset.rtgDesktopState = 'error';
      console.error('RTG desktop could not start', error);
      started = false;
    });
  }
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', start); else start();
})(window, document);
