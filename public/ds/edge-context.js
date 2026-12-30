/* RTG Design System: wat de Edge van DIT scherm ziet, op DEZE scrollpositie.

   Een scherm verdeelt zichzelf in delen met data-ds-edge-context="titel". Het
   deel dat in beeld is bepaalt wat de Edge toont: zijn titel, wat er nog
   nodig is (data-ds-edge-nodig), zijn hoofdactie (data-hoofdactie, het
   bestaande contract van shared/edge/blikveld-hoofdactie.js) en zijn overige
   handelingen (data-ds-actie). Een scherm zonder die aanwijzing wordt
   verdeeld langs zijn eigen <section>s met een kop; "nog nodig" zijn dan de
   verplichte velden. Zonder secties is het hele scherm een deel.

   De Edge bezit hier niets (EDGE.md): elke regel wijst naar een element van
   het scherm, en uitvoeren is dat element aanklikken. Het scherm houdt dus
   zijn eigen listeners, bevestiging en rechten, en de server beslist. */
(function (w, d) {
  'use strict';
  var R = w.RTGDs;
  if (!R || !R.edge || R.edgeContext) return;
  var luisteraars = [], laatste = '', wacht = 0;
  /* Het document dat het lid leest: dit scherm, of in de leden-app het blad
     dat op het grote scherm staat (/ds/edge-gast.js). */
  function bron() { return R.gast ? R.gast.doc() : d; }

  function zichtbaar(x) {
    return !x.closest('.ds-edge') && !x.closest('[hidden], [inert], dialog:not([open])') && x.getClientRects().length > 0;
  }
  function bruikbaar(x) { return zichtbaar(x) && !x.disabled && x.getAttribute('aria-disabled') !== 'true'; }
  function tekst(x, attr) {
    return String((attr && x.getAttribute(attr)) || x.getAttribute('aria-label') || x.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 80);
  }
  /* Het deel waar de leeslijn (40% van het venster) doorheen loopt; anders het
     laatste deel dat erboven begon, anders het eerste. */
  function kopVan(x) {
    var id = (x.getAttribute('aria-labelledby') || '').split(/\s+/)[0];
    return (id && x.ownerDocument.getElementById(id)) || x.querySelector('h1, h2, h3');
  }
  /* Een <br> in een kop is een spatie; textContent plakt de woorden aaneen. */
  function kopTekst(k) {
    if (!k) return '';
    var kopie = k.cloneNode(true);
    Array.prototype.forEach.call(kopie.querySelectorAll('br'), function (b) { b.replaceWith(' '); });
    return tekst(kopie);
  }
  function deel() {
    var delen = Array.prototype.filter.call(bron().querySelectorAll('[data-ds-edge-context]'), zichtbaar);
    if (!delen.length) delen = Array.prototype.filter.call(bron().querySelectorAll('section'), function (x) {
      var k = kopVan(x);
      return zichtbaar(x) && k && k.getClientRects().length > 0 && !!tekst(k);
    });
    if (!delen.length) return null;
    var lijn = bron().defaultView.innerHeight * 0.4, kies = delen[0];
    delen.forEach(function (x) { if (x.getBoundingClientRect().top <= lijn) kies = x; });
    return kies;
  }
  var VERPLICHT = ['input', 'select', 'textarea'].map(function (t) { return t + '[required]:not([type="checkbox"]):not([type="radio"])'; }).join(',');
  function naamVan(n) {
    var l = n.labels && n.labels[0], kopie = l && l.cloneNode(true);
    if (kopie) Array.prototype.forEach.call(kopie.querySelectorAll('input,select,textarea,button'), function (y) { y.remove(); });
    return kopie ? tekst(kopie) : n.getAttribute('placeholder') || '';
  }
  function open(x) {
    if (x.hasAttribute('data-ds-edge-klaar')) return false;
    return !('value' in x) || !/^(?:INPUT|SELECT|TEXTAREA)$/.test(x.tagName) || !String(x.value).trim();
  }
  /* Waar Rahul u net bracht (rahul-tab/brengen.js). Geldt tot u iets anders doet. */
  var hier = null;
  function lees() {
    var begin = R.gast && R.gast.begin(), doc = bron();
    if (begin) return begin;
    var x = deel(), kop = doc.querySelector('main h1, .ds-scherm h1, h1');
    var eigen = x && x.hasAttribute('data-ds-edge-context');
    var hoofd = Array.prototype.filter.call((eigen ? x : doc).querySelectorAll('[data-hoofdactie]'), bruikbaar)[0] || null;
    var status = x && x.querySelector('[data-ds-edge-status]');
    return {
      deel: x,
      titel: eigen ? x.getAttribute('data-ds-edge-context') : kopTekst(kopVan(x || doc.body)) || tekst(kop || doc.head).slice(0, 60) || doc.title,
      sub: x ? x.getAttribute('data-ds-edge-sub') || '' : '',
      nodig: x ? Array.prototype.filter.call(x.querySelectorAll(eigen ? '[data-ds-edge-nodig]' : VERPLICHT), zichtbaar).map(function (n) {
        return { el: n, label: tekst(n, 'data-ds-edge-nodig') || naamVan(n), open: open(n) };
      }).filter(function (n) { return n.label; }) : [],
      hoofd: hoofd ? { el: hoofd, label: tekst(hoofd, 'data-ds-actie') } : null,
      status: hier ? hier.zin : (status ? tekst(status) : ''),
      /* Pas opvragen als het paneel ze toont: de lijst is van het appmenu. */
      acties: !(R.edgeScherm && R.edgeScherm.stand() === 'open') ? [] : eigen ? Array.prototype.filter.call(x.querySelectorAll('[data-ds-actie]'), bruikbaar).filter(function (a) { return a !== hoofd; })
        .map(function (a) { return { label: tekst(a, 'data-ds-actie'), doe: function () { a.click(); } }; })
        : (R.gast ? R.gast.acties() : R.edge.delen.schermActies()).filter(function (a) { return !hoofd || a.label !== tekst(hoofd, 'data-ds-actie'); })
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
    volg(bron());
    var c = lees();
    var sleutel = [c.titel, c.sub, c.status, c.hoofd && c.hoofd.label].concat(c.nodig.map(function (n) { return n.label + n.open; }),
      c.acties.map(function (a) { return a.label; })).join('|');
    slim(c);
    if (sleutel === laatste) return;
    laatste = sleutel;
    luisteraars.forEach(function (fn) { fn(c); });
  }
  function plan() { if (!wacht) wacht = w.requestAnimationFrame(meld); }

  /* Continue Key: de schermhoofdactie zolang haar bronknop buiten beeld staat.
     De vaste balkknoppen behouden hun plaats en betekenis. */
  var verder = null, hoofdNu = null;
  function inBeeld(x) {
    var b = x.getBoundingClientRect(), balk = R.edge.delen.balk();
    if (x.ownerDocument !== d) return b.top >= 0 && b.bottom <= x.ownerDocument.defaultView.innerHeight;
    return b.top >= 0 && b.bottom <= (balk && balk.getClientRects().length ? balk.getBoundingClientRect().top : w.innerHeight);
  }
  function slim(c) {
    var balk = R.edge.delen.balk();
    if (!balk) return;
    if (!verder) {
      verder = R.hulp.el('button', 'ds-edge__verder', { type: 'button' });
      verder.addEventListener('click', function () { if (hoofdNu && hoofdNu.el.isConnected && bruikbaar(hoofdNu.el)) hoofdNu.el.click(); plan(); });
      balk.parentNode.insertBefore(verder, balk);
    }
    hoofdNu = c.hoofd;
    var toonHem = !!c.hoofd && !inBeeld(c.hoofd.el) && !d.querySelector('dialog[open]');
    verder.hidden = !toonHem;
    if (toonHem && verder.textContent !== c.hoofd.label) verder.textContent = c.hoofd.label;
  }

  /* Alleen een scroll van de mens verandert de Edge (HERITAGE.md par. 6); een
     scroll van de software laat hem staan. */
  var mens = -1e6, gevolgd = new w.WeakSet(), leesklok = 0;
  /* Zolang de mens scrolt, wijken de lippen; staat het stil, dan zijn ze er weer. */
  function leest() {
    var e = d.querySelector('.ds-edge');
    if (!e) return;
    e.setAttribute('data-ds-edge-leest', '1');
    w.clearTimeout(leesklok);
    leesklok = w.setTimeout(function () { leesklok = 0; e.removeAttribute('data-ds-edge-leest'); }, 350);
  }
  function volg(doc) {
    if (gevolgd.has(doc)) return;
    gevolgd.add(doc);
    var venster = doc.defaultView;
    ['wheel', 'touchmove', 'keydown', 'pointerdown'].forEach(function (n) {
      doc.addEventListener(n, function () { mens = w.performance.now(); }, { passive: true, capture: true });
    });
    venster.addEventListener('scroll', function () {
      var vers = w.performance.now() - mens < 1500;
      if (vers || leesklok) leest();
      if (vers) plan();
    }, { passive: true, capture: true });
    venster.addEventListener('resize', plan, { passive: true });
    doc.addEventListener('input', plan, true);
    doc.addEventListener('change', plan, true);
    doc.addEventListener('click', function () { w.setTimeout(plan, 60); }, true);
    /* Een scherm dat zijn inhoud ophaalt, verandert zonder klik of scroll.
       Hoogstens vier keer per seconde, en nooit op wat de Edge zelf tekent. */
    var straks = 0;
    new w.MutationObserver(function (lijst) {
      if (straks || lijst.every(function (m) { var t = m.target; return t.closest && t.closest('.ds-edge'); })) return;
      straks = w.setTimeout(function () { straks = 0; plan(); }, 250);
    }).observe(doc.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'disabled', 'aria-disabled', 'open'] });
  }
  volg(d);
  if (R.gast) w.addEventListener('rtg-command-surfacechange', plan);

  /* Eén presentatiecontract voor contextacties en schermwerkbladen.
     Het register bezit de actuele binding, rechten en bevestiging. */
  function contextActies(acties) {
    var A = w.RTGAdaptief;
    if (!A || typeof A.voorNu !== 'function') return acties;
    var contextueel = A.voorNu().filter(function (item) { return !item.verhinderd; }).map(function (item) {
      return { id: item.id, label: item.naam, doe: function () {
        if (!item.binding || !item.binding.geldig()) return false;
        return A.doe(item.id);
      } };
    });
    var labels = contextueel.map(function (item) { return item.label; });
    return contextueel.concat(acties.filter(function (item) { return labels.indexOf(item.label) < 0; }));
  }
  R.edgeContext = Object.assign(contextActies, {
    lees: lees, toon: toon, ververs: plan,
    gebracht: function (x) { hier = x; plan(); if (x.el) x.el.addEventListener('blur', function () { hier = null; plan(); }, { once: true }); },
    bij: function (fn) { luisteraars.push(fn); fn(lees()); }
  });
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', plan, { once: true }); else plan();
}(window, document));
