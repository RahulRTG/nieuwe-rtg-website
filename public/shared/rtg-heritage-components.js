/* Verbindt de bestaande schermen aan één componentgrammatica. De route houdt
   haar DOM, handlers, bronstatus en canvas. Alleen semantische rollen komen erbij. */
(function (w, d) {
  'use strict';
  if (w.RTGHeritageComponents) return;
  var EXCLUDE = '.rtg-edge-chrome,.rtg-rahul-page,.ds-command-workspace,[contenteditable="true"],.monaco-editor,.cm-editor,.leaflet-container,.maplibregl-map,[data-rtg-native-canvas]';
  var SCOPE = 'main,[role="main"],dialog,[role="dialog"]';
  function mark(el, name, value) { if (el && !el.hasAttribute(name)) el.setAttribute(name, value); }
  function guarded(el, guard) {
    if (guard === 'dialog') return el.matches('dialog,[role="dialog"]');
    if (guard === 'has-moment-row') return !!el.querySelector(':scope > .litem');
    if (guard === 'task-form') return !!el.querySelector('input:not([type="hidden"]):not([type="search"]),select,textarea') && !el.matches('[role="search"]');
    if (guard === 'operational-content') return Array.from(el.children).some(function (child) { return child.matches('form,fieldset,table,[role="table"],.rtg-register'); });
    return true;
  }
  function annotate() {
    var identity = w.RTGWorldIdentity, registry = w.RTGHeritageRegistry;
    if (!identity || !registry || !d.body) return;
    var path = identity.normalizePath(w.location.pathname), world = identity.classify(w.location.href);
    if (!world || world === 'redirect') return;
    var profile = registry.profiles[path] || {}, canvas = registry.canvas[path];
    mark(d.body, 'data-rtg-screen', profile.type || (canvas ? 'canvas' : 'operational'));
    if (canvas) d.querySelectorAll(canvas).forEach(function (el) {
      mark(el, 'data-rtg-native-canvas', 'true');
      if (!el.hasAttribute('data-rtg-resize-bound') && w.ResizeObserver) {
        mark(el, 'data-rtg-resize-bound', 'true'); var previous = '';
        new ResizeObserver(function (entries) {
          var rect = entries[0].contentRect, size = Math.round(rect.width) + ':' + Math.round(rect.height);
          if (size !== previous) { previous = size; w.dispatchEvent(new Event('resize')); }
        }).observe(el);
      }
    });
    /* Een route houdt zijn bestaande DOM, maar het primaire werkvlak krijgt
       voortaan wel een vaste naam. Daardoor kan één stylesheet alle 294
       schermen dezelfde buitenmaat geven zonder te gokken op historische
       klassen als .wrap, .werk, .app of .blad. Geneste mains tellen niet als
       tweede pagina en een kaart/editor/camera blijft een vrij canvas. */
    var roots = Array.from(d.querySelectorAll('main,[role="main"]')).filter(function (el) {
      if (el.closest('.rtg-edge-chrome,.rtg-rahul-page,dialog,[role="dialog"]')) return;
      var parent = el.parentElement && el.parentElement.closest('main,[role="main"]');
      if (parent) return false;
      /* De DS-host is al een hoofdvlak. De oude immersive-annotatie knipt
         zijn tweede werkblad af; zijn eigen component bezit beide vlakken. */
      if (el.closest('.ds-command-workspace')) return true;
      /* The standalone workspace is a workspace shell, not
         documents inside them. Their <main> must therefore keep the exact
         Edge bounds: applying the normal content inset here would create a
         second top gutter above every opened app. */
      var immersive = d.body.classList.contains('rtg-edge-workspace') || !!el.closest('#rtgCommand') || !!canvas || el.matches('[data-rtg-native-canvas]') || !!el.querySelector('[data-rtg-native-canvas]');
      mark(el, 'data-rtg-screen-root', immersive ? 'immersive' : 'content');
      return true;
    });
    /* Enkele voordeuren houden het ingelogde <main> bewust verborgen en tonen
       eerst een sectie of shell. Ook die zichtbare voordeur is het scherm en
       mag niet boven de Edge beginnen. Kies alleen een groot, direct kind;
       scripts, oude navigatie en de Edge zelf kunnen zo nooit pagina worden. */
    var visibleRoot = roots.some(function (el) {
      var rect = el.getBoundingClientRect(), style = getComputedStyle(el);
      return style.display !== 'none' && style.visibility !== 'hidden' && rect.width > 240 && rect.height > 160;
    });
    if (!visibleRoot) {
      var candidates = Array.from(d.body.children).filter(function (el) {
        if (el.matches('script,style,link,nav,header,footer,dialog,[role="dialog"],[role="alertdialog"],.rtg-edge-chrome,.rtg-rahul-page,.rtg-world-start,.os-switcher')) return false;
        var rect = el.getBoundingClientRect(), style = getComputedStyle(el);
        return style.display !== 'none' && style.visibility !== 'hidden' && rect.width > 240 && rect.height > 160;
      }).sort(function (a, b) {
        var ar = a.getBoundingClientRect(), br = b.getBoundingClientRect();
        return (br.width * br.height) - (ar.width * ar.height);
      });
      if (candidates[0]) {
        var fallback = candidates[0], free = !!canvas || fallback.matches('[data-rtg-native-canvas]') || !!fallback.querySelector('[data-rtg-native-canvas]');
        mark(fallback, 'data-rtg-screen-root', free ? 'immersive' : 'content');
      }
    }
    (profile.rules || []).concat(registry.common).forEach(function (rule) {
      d.querySelectorAll(rule.selector).forEach(function (el) {
        if (!el.closest(SCOPE) || el.closest(EXCLUDE) || !guarded(el, rule.guard)) return;
        mark(el, 'data-rtg-component', rule.component);
        mark(el, 'data-rtg-component-variant', rule.variant);
      });
    });
    [[profile.display,'data-rtg-type','display'],[profile.row,'data-rtg-moment-row','native'],
      [profile.time,'data-rtg-moment-time','true']].forEach(function (x) {
      if (x[0]) d.querySelectorAll(x[0]).forEach(function (el) { mark(el,x[1],x[2]); });
    });
    d.querySelectorAll('.wrooster-kaart[href]').forEach(function (el) { mark(el,'data-rtg-component','WorldPortal'); });
    d.querySelectorAll('input,select,textarea').forEach(function (el) {
      if (!el.closest(SCOPE) || el.closest(EXCLUDE) || el.type === 'hidden') return;
      var labels = Array.from(el.labels || []).filter(function (label) { return label.textContent.trim(); });
      if (labels.length || el.getAttribute('aria-label') || el.getAttribute('aria-labelledby')) {
        mark(el, 'data-rtg-form-control', el.type || el.tagName.toLowerCase());
        labels.forEach(function (label) { mark(label,'data-rtg-form-label','true'); });
      }
    });
    d.querySelectorAll('table,[role="table"]').forEach(function (el) {
      if (el.closest(SCOPE) && !el.closest(EXCLUDE) && el.getAttribute('role') !== 'presentation') mark(el,'data-rtg-operational-table','true');
    });
    d.body.setAttribute('data-rtg-grammar-ready', 'true');
  }
  function start() {
    annotate();
    var queued = false;
    new MutationObserver(function (records) {
      if (queued || !records.some(function (r) { return Array.from(r.addedNodes).some(function (n) { return n.nodeType === 1; }); })) return;
      queued = true; requestAnimationFrame(function () { queued = false; annotate(); });
    }).observe(d.body, { childList: true, subtree: true });
  }
  w.RTGHeritageComponents = { annotate: annotate };
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', start, { once: true }); else start();
}(window, document));
