/* RAHUL BRENGT U NAAR DE ACTIE, en daar houdt hij op.

   Het scherm open, het juiste deel in beeld, en de focus op het eerste lege
   veld of op de knop zelf.

   HIJ DRUKT NOOIT OP DE KNOP. De software zet klaar, de mens doet
   (GRAMMATICA.md); invullen of versturen gebeurt hier dus niet. Staat de knop in
   een dicht deel, dan opent hij alleen dat deel, langs de eigenaar ervan.

   EEN WEG VOOR HET HELE HUIS: Rahul, de Edge, de sprong en Spotlight gaan
   allemaal door naar(). EDGE.md par. 16.

   DE PLEKKEN KOMEN UIT DE BESTAANDE INDEXEN (shared/sprongindex.json en
   shared/handelingindex.json, gegenereerd uit de schermen). Op kantoor wijst de
   server de plek aan (kern/kantoorrahul.js). Hier staat geen eigen lijst.

   Past een vraag op niets of op te veel, dan is er geen plek. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else if (!root.RTGRahulBrengen) { root.RTGRahulBrengen = factory(); root.RTGRahulBrengen.start(root); }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var KEY = 'rtg_rahul_doel', VERS = 60000, WACHT = 8000, MEEST = 3, RUIM = 6;
  var WERKWOORD = /^(?:rahul\s+)?(?:open|ga naar|breng (?:me|mij|ons) naar|breng (?:me|mij|ons)|laat (?:me|mij)|toon|wijs (?:me|mij)|spring naar)\s+/;
  var STOP = ' de het een mijn uw jouw je u ik wil wilt kan kunnen hoe waar moet graag even maar naar van voor op in bij met aan en of te om zien scherm pagina ';
  var ADRES = /^\/apps\/(?!.*\.\.)[A-Za-z0-9_\/-]+\.html(?:\?[A-Za-z0-9=&_-]*)?(?:#[A-Za-z0-9=&_-]*)?$/;
  var kaal = function (t) { return String(t == null ? '' : t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim(); };
  var woorden = function (t) { return kaal(t).split(' ').filter(function (w) { return w && STOP.indexOf(' ' + w + ' ') < 0; }); };
  function veilig(href) { return typeof href === 'string' && ADRES.test(href) ? href : null; }
  function opdracht(vraag) { return WERKWOORD.test(kaal(vraag)); }

  /* "verdelen" en "verdeel", "facturen" en "factuur": dezelfde stam. */
  var stam = function (w) { var k = w.length > 4 ? w.replace(/(?:en|s|t|n)$/, '') : w; return k.replace(/([a-z])\1/g, '$1'); };
  function past(a, b) { return a === b || (Math.min(a.length, b.length) >= 4 && (a.indexOf(b) === 0 || b.indexOf(a) === 0)); }
  /* Gaat de vraag over dit onderwerp? Voor de widgets die Rahul erbij legt. */
  function raakt(vraag, onderwerp) {
    var q = woorden(vraag).map(stam);
    return woorden(onderwerp).map(stam).some(function (w) { return w.length > 2 && w !== 'rtg' && q.indexOf(w) >= 0; });
  }
  /* Een OPDRACHT ("breng me naar ...") past als elk woord ervan in het etiket, de app
     of de zoekwoorden staat; hoe meer van het etiket genoemd is, hoe beter. Een gewone
     VRAAG past alleen als het hele etiket erin staat, en dat telt twee woorden of meer. */
  function zoek(vraag, bestemmingen, handelingen) {
    var q = woorden(kaal(vraag).replace(WERKWOORD, '')).map(stam), wil = opdracht(vraag), uit = [], genoemd = kaal(vraag).replace(WERKWOORD, '').replace(/^(?:de|het|een|mijn) /, '');
    if (!q.length) return uit;
    function weeg(naam, extra, plek, soort) {
      var n = woorden(naam).map(stam), e = woorden(extra).map(stam); if (!n.length) return;
      var ja = n.filter(function (w) { return q.some(function (v) { return wil ? past(v, w) || (w.length > 2 && v.slice(-w.length) === w) : v === w; }); }).length;
      if (!wil) { if (n.length > 1 && ja === n.length) uit.push({ score: n.length, plek: plek }); return; }
      if (!q.every(function (v) { return n.concat(e).some(function (w) { return past(v, w); }); })) return;
      if (!ja && !soort) return;
      /* Meteen gaan mag alleen als het hele etiket genoemd is of het een app zelf is;
         anders blijft het een knop en kiest de mens. */
      plek.zeker = ja === n.length || (soort === 1 && ja > 0);
      /* "Notities" is de app "Notities & Taken", en niet de knop "Notitie" elders. */
      var begin = soort && (kaal(naam) + ' ').indexOf(genoemd + ' ') === 0;
      if (begin) plek.zeker = true;
      uit.push({ score: Math.max(ja / n.length, begin ? 0.95 : 0) + soort / 10, plek: plek });
    }
    (handelingen || []).forEach(function (h) {
      if (veilig(h.url)) weeg(h.label, h.app, plekVan(h), 0);
    });
    /* Een app die de sprong niet kent (Agenda, Notities) is ook een bestemming. */
    var apps = {}, kent = {}, kort = function (t) { return kaal(t).replace(/^(?:de|het|rtg) /, ''); };
    (bestemmingen || []).forEach(function (r) { kent[kort(r.naam)] = 1; if (r.url) kent[r.url] = 1; });
    (handelingen || []).forEach(function (h) {
      if (apps[h.url] || kent[h.url] || kent[kort(h.app)] || !veilig(h.url)) return;
      apps[h.url] = 1; weeg(h.app, '', { label: h.app, href: h.url }, 1);
    });
    (bestemmingen || []).forEach(function (r) {
      var href = r.url || '/apps/app.html#' + (r.soort === 'tab' ? 'tab=' : 'os=') + r.sleutel;
      if (veilig(href)) weeg(r.naam, (r.woorden || []).join(' ') + ' ' + (r.sleutel || ''), { label: r.naam, href: href }, 1);
    });
    var top = uit.reduce(function (m, x) { return Math.max(m, x.score); }, 0), gezien = {};
    var beste = uit.filter(function (x) { return x.score === top; }).map(function (x) { return x.plek; })
      .filter(function (x) { var k = x.doel ? x.href + '|' + x.label : x.href; return gezien[k] ? false : (gezien[k] = true); });
    return beste.length <= MEEST ? beste : [];
  }
  /* "Wat kan ik doen in Agenda?" of "wat kan ik hier": de handelingen van dat scherm,
     zoals ze er staan. null als er niet naar gevraagd is of de app niet herkend wordt. */
  function ontdek(vraag, handelingen, hier) {
    var m = /^(?:rahul )?wat kan ik (?:allemaal )?(?:hier(?: allemaal)?(?: doen)?|(?:doen )?(?:in|met|bij|op) (.+?)(?: doen)?)$/.exec(kaal(vraag));
    if (!m) return null;
    var app = (m[1] || '').replace(/^(?:de|het|mijn) /, ''), pad = function (h) { return h.url.split(/[?#]/)[0]; };
    var raak = (handelingen || []).filter(function (h) { return veilig(h.url) && (app ? kaal(h.app) === app : pad(h) === hier); })
      .sort(function (a, b) { return (a.later || 0) - (b.later || 0); }).slice(0, RUIM).map(plekVan);
    return raak.length ? raak : null;
  }
  function plekVan(h) { return { label: h.label, waar: h.app, href: h.url, doel: h.label, id: h.id }; }

