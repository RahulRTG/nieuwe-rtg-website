/* DE WIDGETS DIE U NU NODIG HEEFT, vanzelf erbij.
   Vraagt u Rahul iets, dan verschijnen de widgets waar de vraag of zijn voorstel over
   gaat: op een breed scherm rechts, op een telefoon als veegbare kaarten onder het
   antwoord. Sluit u Rahul, dan reizen ze mee: rechts in beeld, of als greep boven de Edge.
   Dit zijn de bestaande levende widgets (world-widget-live.js) met hun eigen bron,
   rechten en knoppen; hier staat alleen welke en waar. Niets wordt bewaard. EDGE.md 16.6. */
(function (w, d) {
  'use strict';
  /* Gewone woorden voor een onderwerp, naast de naam van de app zelf. */
  var OVER = { calendar: 'agenda afspraak afspraken planning gepland inplannen', note: 'notitie notities taak taken boodschappen lijstje',
    money: 'geld saldo betalen betaling budget uitgaven', travel: 'reis reizen vlucht vakantie', social: 'bericht berichten gesprek',
    files: 'document documenten bestand bestanden', health: 'training trainen sporten bewegen' };
  var ZAAK = { onderneming: 'onderneming bedrijf zaak omzet factuur facturen debiteuren klanten personeel personeelsbudget personeelskosten loonkosten rooster bezetting voorraad inkoop' };
  var MEEST = 3, BREED = '(min-width: 1000px)';
  w.RTGWidgetNodig = function (o) {
    var U = w.RTGDesktopUI, T = w.RTGWidgetCopy, breed = w.matchMedia(BREED), levend = [], nu = '', views = Object.create(null), rahul = {}, y0 = null;
    var vak = U.el('aside', 'ds-nodig ds-wereldwerkruimte'), kop = U.el('div', 'ds-nodig__kop'), greep = U.el('button', 'ds-nodig__greep');
    var weg = U.key(U.el('button', 'ds-knop ds-knop--klein', T('weg')), 'widget.weg'), rij = U.el('div', 'ds-nodig__rij');
    greep.type = weg.type = 'button'; vak.hidden = true; vak.lang = U.taal(); vak.setAttribute('aria-label', T('nodig')); rij.tabIndex = 0;
    rij.setAttribute('role', 'group'); rij.setAttribute('aria-label', T('nodig'));
    kop.append(greep, weg); vak.append(kop, rij); d.body.appendChild(vak);
    function zetOpen(ja) { vak.dataset.open = String(ja); greep.setAttribute('aria-expanded', String(ja)); }
    function leeg() { levend.forEach(function (s) { s.destroy(); }); levend = []; nu = ''; rij.textContent = ''; vak.hidden = true; }
    function plaats() {
      var bij = rahul.open ? d.querySelector(breed.matches ? '.rtg-command-decisions' : '.rtg-command-log') : null;
      vak.dataset.plek = bij ? 'rahul' : 'scherm';
      if (!bij) { if (vak.parentNode !== d.body) d.body.appendChild(vak); zetOpen(breed.matches); }
      else { if (breed.matches) bij.prepend(vak); else bij.after(vak); zetOpen(true); }
    }
    function toon(apps) {
      var sleutel = apps.map(function (a) { return a.id; }).join();
      if (sleutel === nu) return; leeg(); if (!apps.length) return; nu = sleutel;
      greep.textContent = T('nodig') + ' · ' + apps.map(function (a) { return a.name; }).join(', ');
      apps.forEach(function (app) {
        var kaart = U.el('article', 'wd-widget ds-nodig__kaart'), naam = U.el('h3', 'ds-nodig__naam', app.name), inhoud = U.el('div', 'wd-widget-content');
        kaart.dataset.widget = app.id; U.key(naam, 'desktopApp.' + app.id + '.name', app.name); kaart.append(naam, inhoud); rij.appendChild(kaart);
        levend.push(w.RTGWidgetLive(app, inhoud, { compact: true, state: views[app.id] || (views[app.id] = {}),
          open: function (action) { Promise.resolve(rahul.sluit && rahul.sluit()).then(function () { o.open(app, action); if (!breed.matches) zetOpen(false); }); },
          run: function (action, data) { return o.runtime.execute(action, data); } }));
      });
      vak.hidden = false;
    }
    /* Alleen een app met een echte bron, nooit het scherm waar u al bent, en niets uit de
       Foundation: gezinsgegevens blijven achter hun eigen sessie. */
    function kies(past) {
      return o.apps.filter(function (a) { return a.world !== 'foundation' && w.RTGWidgetData.supports(a.id) && w.RTGWidgetData.previewAvailable(a.id) &&
        a.url.split(/[?#]/)[0] !== w.location.pathname && past(a); }).slice(0, MEEST);
    }
    d.addEventListener('rtg-rahul-onderwerp', function (e) {
      var x = e.detail || {}, B = w.RTGRahulBrengen; rahul = x;
      if (o.world === 'foundation' || !w.RTGIdentityRuntime().authenticated()) { leeg(); return; }
      if (x.vraag && B) toon(kies(function (a) { return B.raakt(x.vraag, a.name + ' ' + (ZAAK[a.id] || OVER[a.type] || '')); }));
      else if (x.paden) { var erbij = kies(function (a) { return x.paden.some(function (p) { return w.RTGWidgetData.bijPad(a.id, p); }); }); if (erbij.length) toon(erbij); }
      plaats();
    });
    weg.onclick = leeg;
    greep.onclick = function () { zetOpen(vak.dataset.open !== 'true'); };
    /* Vegen mag, tikken kan altijd. */
    greep.onpointerdown = function (e) { y0 = e.clientY; greep.setPointerCapture(e.pointerId); };
    greep.onpointerup = function (e) { var dy = y0 === null ? 0 : e.clientY - y0; y0 = null;
      if (Math.abs(dy) > 24) { var ja = dy < 0; w.setTimeout(function () { zetOpen(ja); }); } };
    breed.addEventListener('change', plaats);
    w.addEventListener('pagehide', leeg);
  };
})(window, document);
