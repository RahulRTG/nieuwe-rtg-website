/* RTG Design System: wat de Edge van DIT scherm ziet, op DEZE scrollpositie.

   Een scherm verdeelt zichzelf in delen met data-ds-edge-context="titel". Het
   deel dat in beeld is bepaalt wat de Edge toont: zijn titel, wat er nog
   nodig is (data-ds-edge-nodig), zijn hoofdactie (data-hoofdactie, het
   bestaande contract van shared/edge/blikveld-hoofdactie.js) en zijn overige
   handelingen (data-ds-actie). Zonder zulke delen is het hele scherm een deel.

   De Edge bezit hier niets (EDGE.md): elke regel wijst naar een element van
   het scherm, en uitvoeren is dat element aanklikken. Het scherm houdt dus
   zijn eigen listeners, bevestiging en rechten, en de server beslist. */
(function (w, d) {
  'use strict';
  var R = w.RTGDs;
  if (!R || !R.edge || R.edgeContext) return;
  var luisteraars = [], laatste = '', wacht = 0;

  function zichtbaar(x) {
    return !x.closest('.ds-edge') && !x.closest('[hidden], [inert], dialog:not([open])') && x.getClientRects().length > 0;
  }
  function bruikbaar(x) { return zichtbaar(x) && !x.disabled && x.getAttribute('aria-disabled') !== 'true'; }
  function tekst(x, attr) {
    return String((attr && x.getAttribute(attr)) || x.getAttribute('aria-label') || x.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 80);
  }
  /* Het deel waar de leeslijn (40% van het venster) doorheen loopt; anders het
     laatste deel dat erboven begon, anders het eerste. */
  function deel() {
    var delen = Array.prototype.filter.call(d.querySelectorAll('[data-ds-edge-context]'), zichtbaar);
    if (!delen.length) return null;
    var lijn = w.innerHeight * 0.4, kies = delen[0];
    delen.forEach(function (x) { if (x.getBoundingClientRect().top <= lijn) kies = x; });
    return kies;
  }
  function open(x) {
    if (x.hasAttribute('data-ds-edge-klaar')) return false;
    return !('value' in x) || !/^(?:INPUT|SELECT|TEXTAREA)$/.test(x.tagName) || !String(x.value).trim();
  }
  function lees() {
    var x = deel(), bron = x || d, kop = d.querySelector('main h1, .ds-scherm h1, h1');
    var hoofd = Array.prototype.filter.call(bron.querySelectorAll('[data-hoofdactie]'), bruikbaar)[0] || null;
    var status = x && x.querySelector('[data-ds-edge-status]');
    return {
      deel: x,
      titel: x ? x.getAttribute('data-ds-edge-context') : tekst(kop || d.body).slice(0, 60) || d.title,
      sub: x ? x.getAttribute('data-ds-edge-sub') || '' : '',
      nodig: x ? Array.prototype.filter.call(x.querySelectorAll('[data-ds-edge-nodig]'), zichtbaar).map(function (n) {
        return { el: n, label: tekst(n, 'data-ds-edge-nodig'), open: open(n) };
      }) : [],
      hoofd: hoofd ? { el: hoofd, label: tekst(hoofd, 'data-ds-actie') } : null,
      status: status ? tekst(status) : '',
      acties: Array.prototype.filter.call(bron.querySelectorAll('[data-ds-actie]'), bruikbaar).filter(function (a) { return a !== hoofd; })
        .map(function (a) { return { el: a, label: tekst(a, 'data-ds-actie') }; })
    };
  }
  /* Naar een element van het scherm gaan: in beeld brengen en de focus geven.
     De Edge vult niets in; het veld is van het scherm. */
  function toon(el) {
    var rustig = w.matchMedia && w.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView({ block: 'center', behavior: rustig ? 'auto' : 'smooth' });
    if (typeof el.focus === 'function') el.focus({ preventScroll: true });
  }
  function meld() {
    wacht = 0;
    var c = lees();
    var sleutel = [c.titel, c.sub, c.status, c.hoofd && c.hoofd.label].concat(c.nodig.map(function (n) { return n.label + n.open; }),
      c.acties.map(function (a) { return a.label; })).join('|');
    slim(c);
    if (sleutel === laatste) return;
    laatste = sleutel;
    luisteraars.forEach(function (fn) { fn(c); });
  }
  function plan() { if (!wacht) wacht = w.requestAnimationFrame(meld); }

  /* De slimme knop (HERITAGE.md par. 6, de Continue Key): de plaats van
     "Acties" blijft, het label wordt de hoofdactie van het deel in beeld. Een
     tik klikt de knop van het scherm zelf aan. Zonder hoofdactie is het weer
     gewoon de lijst met handelingen. */
  var hoofdNu = null;
  function slim(c) {
    var balk = R.edge.delen.balk(), knop = balk && balk.querySelector('[data-ds-edge="acties"]');
    hoofdNu = c.hoofd;
    if (!knop) return;
    var span = knop.querySelector('span');
    if (c.hoofd) { knop.setAttribute('data-ds-edge-slim', '1'); span.textContent = c.hoofd.label; knop.setAttribute('aria-label', c.hoofd.label); }
    else if (knop.hasAttribute('data-ds-edge-slim')) { knop.removeAttribute('data-ds-edge-slim'); knop.removeAttribute('aria-label'); span.textContent = 'Acties'; }
  }
  d.addEventListener('click', function (ev) {
    var knop = ev.target.closest && ev.target.closest('.ds-edge__balk [data-ds-edge-slim]');
    if (!knop || !hoofdNu || !hoofdNu.el.isConnected) return;
    ev.stopImmediatePropagation(); ev.preventDefault();
    hoofdNu.el.click();
    plan();
  }, true);

  w.addEventListener('scroll', plan, { passive: true, capture: true });
  w.addEventListener('resize', plan, { passive: true });
  d.addEventListener('input', plan, true);
  d.addEventListener('change', plan, true);
  d.addEventListener('click', function () { w.setTimeout(plan, 60); }, true);

  R.edgeContext = {
    lees: lees, toon: toon, ververs: plan,
    bij: function (fn) { luisteraars.push(fn); fn(lees()); }
  };
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', plan, { once: true }); else plan();
}(window, document));
