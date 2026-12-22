/* RTG Design System: de Edge als tweede scherm (EDGE.md par. 15).

   Drie standen op de ene Edge: dicht (alleen de lippen), balk (de bestaande
   modi) en open (het paneel). De lippen zijn de trap: dicht -> balk -> open
   -> balk. Escape en lezen (scrollen door de mens) gaan een trede terug.

   Open heeft drie pagina's naast elkaar, te vegen of te kiezen met de tabs:
   Hele app | Dit scherm | Bezig (waar u vandaan kwam). "Dit scherm" volgt het
   deel dat in beeld is (/ds/edge-context.js); de andere twee vult
   /ds/edge-app.js. Vegen is gewoon horizontaal scrollen met snap: geen eigen
   gebaarherkenner, dus ook geen eigen drempels (grammatica.js bezit die). */
(function (w, d) {
  'use strict';
  var R = w.RTGDs;
  if (!R || !R.edge || !R.edgeContext || R.edgeScherm) return;
  var h = R.hulp, el = h.el, svg = h.svg, C = R.edgeContext;
  var PAGINAS = [['app', 'Hele app'], ['scherm', 'Dit scherm'], ['bezig', 'Bezig']];
  var NAMEN = { licht: 'Licht', donker: 'Donker', rtg: 'RTG' };
  var edge, balk, scherm, strook, mond, tabs = {}, paginas = {}, vullers = {}, stand = '';

  function zet(naar, focus) {
    if (naar === stand) return;
    stand = naar;
    edge.setAttribute('data-ds-edge-stand', naar);
    scherm.hidden = naar !== 'open';
    mond.setAttribute('aria-expanded', String(naar !== 'dicht'));
    d.body.classList.toggle('ds-edge-open-breed', naar === 'open');
    if (naar === 'open') { tekenScherm(C.lees()); naarPagina('scherm', true); }
    C.ververs();
    if (focus) (naar === 'dicht' ? mond : naar === 'open' ? tabs.scherm : balk.querySelector('[data-ds-edge="rahul"]') || balk).focus();
  }
  function naarPagina(naam, direct) {
    var p = paginas[naam];
    if (vullers[naam]) vullers[naam](p);
    strook.scrollTo({ left: p.offsetLeft - strook.offsetLeft, behavior: direct ? 'instant' : 'auto' });
    kies(naam);
  }
  function kies(naam) {
    PAGINAS.forEach(function (x) { tabs[x[0]].setAttribute('aria-selected', String(x[0] === naam)); tabs[x[0]].tabIndex = x[0] === naam ? 0 : -1; });
  }

  function rij(label, klein, doe) {
    var li = el('li'), b = el('button', 'ds-edge__rij', { type: 'button' });
    b.appendChild(d.createTextNode(label));
    if (klein) { var s = el('small'); s.textContent = klein; b.appendChild(s); }
    b.addEventListener('click', doe);
    li.appendChild(b);
    return li;
  }
  function groep(naar, titel) { var p = el('p', 'ds-edge__groep'); p.textContent = titel; naar.appendChild(p); }
  /* "Dit scherm": alles hier wijst naar een element van het scherm zelf. */
  function tekenScherm(c) {
    var p = paginas.scherm, vraagHad = p.querySelector('.ds-edge__vraag input'), tekst = vraagHad ? vraagHad.value : '', had = vraagHad === d.activeElement;
    p.textContent = '';
    var t = el('h2', 'ds-edge__titel', { id: 'dsEdgeSchermTitel' }); t.textContent = c.titel; p.appendChild(t);
    if (c.sub) { var s = el('p', 'ds-edge__sub'); s.textContent = c.sub; p.appendChild(s); }
    if (c.nodig.length) {
      groep(p, 'Nog nodig');
      var ul = el('ul', 'ds-edge__rijen');
      c.nodig.forEach(function (n) {
        var li = rij(n.label, n.open ? 'Invullen' : 'Ingevuld', function () { zet('balk'); C.toon(n.el); });
        if (!n.open) li.firstChild.setAttribute('data-ds-edge-klaar', '1');
        ul.appendChild(li);
      });
      p.appendChild(ul);
    }
    if (c.hoofd) {
      var k = el('button', 'ds-knop ds-knop--primair ds-knop--breed ds-edge__hoofd', { type: 'button' });
      k.textContent = c.hoofd.label;
      k.addEventListener('click', function () { c.hoofd.el.click(); C.ververs(); });
      p.appendChild(k);
    }
    if (c.status) { var n = el('p', 'ds-edge__noot', { role: 'status' }); n.textContent = c.status; p.appendChild(n); }
    if (c.acties.length) {
      groep(p, 'Ook op dit deel');
      var al = el('ul', 'ds-edge__rijen');
      c.acties.forEach(function (a) { al.appendChild(rij(a.label, '', function () { a.el.click(); C.ververs(); })); });
      p.appendChild(al);
    }
    /* Rahul: dezelfde modus als de balk, met de vraag al ingevuld. */
    var vorm = el('form', 'ds-edge__vraag'), veld = el('input', '', { type: 'text', maxlength: '300', autocomplete: 'off', 'aria-label': 'Vraag het Rahul', placeholder: 'Vraag het Rahul…' });
    veld.value = tekst;
    vorm.appendChild(veld);
    vorm.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var q = veld.value.trim();
      if (!q) return;
      zet('balk');
      R.edge.modus('rahul', { vraag: q });
    });
    p.appendChild(vorm);
    if (had) veld.focus();
  }

  function weergaveRij() {
    var r = el('div', 'ds-edge__weergave', { role: 'group', 'aria-label': 'Weergave' }), l = el('span');
    l.textContent = 'Weergave'; r.appendChild(l);
    R.weergaven.forEach(function (v) {
      var b = el('button', 'ds-edge__keuze', { type: 'button', 'data-ds-weergave-kies': v, 'aria-pressed': String(R.weergave() === v) });
      b.textContent = NAMEN[v];
      b.addEventListener('click', function () {
        R.weergave(v);
        Array.prototype.forEach.call(r.querySelectorAll('button'), function (x) { x.setAttribute('aria-pressed', String(x === b)); });
      });
      r.appendChild(b);
    });
    return r;
  }

  function bouw() {
    balk = R.edge.delen.balk();
    if (!balk) return;
    edge = balk.parentNode;
    scherm = el('section', 'ds-edge__scherm', { id: 'dsEdgeScherm', 'aria-labelledby': 'dsEdgeSchermTitel' });
    var kop = el('div', 'ds-edge__schermkop'), label = el('span', 'ds-edge__label'), sluit = el('button', 'ds-edge__sluit', { type: 'button', 'aria-label': 'Klap de Edge in' });
    label.textContent = 'Edge'; sluit.innerHTML = svg('<path d="m6 9 6 6 6-6"/>');
    sluit.addEventListener('click', function () { zet('balk', true); });
    kop.appendChild(label); kop.appendChild(sluit); scherm.appendChild(kop);
    var tablijst = el('div', 'ds-edge__tabs', { role: 'tablist', 'aria-label': 'Edge' });
    strook = el('div', 'ds-edge__paginas');
    PAGINAS.forEach(function (x, i) {
      var t = el('button', 'ds-edge__tab', { type: 'button', role: 'tab', id: 'dsEdgeTab' + x[0], 'aria-controls': 'dsEdgePagina' + x[0] });
      t.textContent = x[1];
      t.addEventListener('click', function () { naarPagina(x[0]); });
      t.addEventListener('keydown', function (ev) {
        var stap = ev.key === 'ArrowRight' ? 1 : ev.key === 'ArrowLeft' ? -1 : 0;
        if (!stap) return;
        if (d.documentElement.dir === 'rtl') stap = -stap;
        var naar = PAGINAS[(i + stap + PAGINAS.length) % PAGINAS.length][0];
        naarPagina(naar); tabs[naar].focus();
      });
      tabs[x[0]] = t; tablijst.appendChild(t);
      paginas[x[0]] = el('div', 'ds-edge__pagina', { id: 'dsEdgePagina' + x[0], role: 'tabpanel', 'aria-labelledby': t.id, 'data-ds-edge-pagina': x[0] });
      strook.appendChild(paginas[x[0]]);
    });
    /* Na een veeg: de tab volgt de pagina die in beeld staat. */
    strook.addEventListener('scroll', function () {
      var i = Math.round(Math.abs(strook.scrollLeft) / (strook.clientWidth || 1)), naam = (PAGINAS[i] || PAGINAS[1])[0];
      if (tabs[naam].getAttribute('aria-selected') === 'true') return;
      kies(naam);
      if (vullers[naam]) vullers[naam](paginas[naam]);
    }, { passive: true });
    scherm.appendChild(tablijst); scherm.appendChild(strook); scherm.appendChild(weergaveRij());
    scherm.hidden = true;
    edge.insertBefore(scherm, edge.firstChild);
    mond = el('button', 'ds-edge__mond', { type: 'button', 'aria-controls': 'dsEdgeScherm' });
    mond.innerHTML = h.lippen();
    mond.addEventListener('click', function () { zet('balk', true); });
    edge.appendChild(mond);

    /* De lippen in de balk klappen uit en weer in; Rahul zit in het paneel. */
    edge.addEventListener('click', function (ev) {
      if (!ev.target.closest || !ev.target.closest('.ds-edge__balk[data-ds-modus="navigatie"] [data-ds-edge="rahul"]')) return;
      ev.stopImmediatePropagation(); ev.preventDefault();
      zet(stand === 'open' ? 'balk' : 'open', true);
    }, true);
    d.addEventListener('keydown', function (ev) {
      if (ev.key !== 'Escape' || ev.defaultPrevented || stand === 'dicht') return;
      if (stand === 'balk' && (!d.getElementById('dsEdgeBlad').hidden || R.edge.huidig() !== 'navigatie')) return;
      zet(stand === 'open' ? 'balk' : 'dicht', true);
    });
    /* Lezen sluit de balk: alleen een scroll van de mens (wiel of vinger), en
       nooit terwijl er in de Edge gewerkt wordt. */
    function lezen(ev) {
      if (stand !== 'balk' || edge.contains(ev.target) || edge.contains(d.activeElement)) return;
      if (R.edge.huidig() !== 'navigatie' || !d.getElementById('dsEdgeBlad').hidden) return;
      zet('dicht');
    }
    w.addEventListener('wheel', lezen, { passive: true });
    w.addEventListener('touchmove', lezen, { passive: true });

    C.bij(function (c) {
      var open = c.nodig.filter(function (n) { return n.open; }).length;
      if (open) mond.setAttribute('data-ds-edge-nodig', String(open)); else mond.removeAttribute('data-ds-edge-nodig');
      mond.setAttribute('aria-label', 'Open de Edge: ' + c.titel + (open ? ', nog ' + open + ' nodig' : ''));
      if (stand === 'open') tekenScherm(c);
    });
    d.body.classList.add('ds-edge-tweede');
    zet('dicht');
  }

  R.edgeScherm = {
    stand: function () { return stand; },
    zet: function (naar) { if (edge && /^(?:dicht|balk|open)$/.test(naar)) zet(naar); },
    /* Voor /ds/edge-app.js: een pagina vullen op het moment dat hij in beeld komt. */
    vul: function (naam, fn) { vullers[naam] = fn; },
    sluit: function () { if (edge) zet('balk'); }
  };
  if (R.edge.delen.balk()) bouw();
  else d.addEventListener('DOMContentLoaded', function () { w.setTimeout(bouw, 0); }, { once: true });
}(window, document));
