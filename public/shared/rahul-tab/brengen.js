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

  /* AANKOMEN: de knop vinden, een dicht deel openen, de focus zetten en zeggen waar u staat. */

  function zichtbaar(el) { return !!(el && el.getClientRects().length && !el.closest('[hidden],[aria-hidden="true"],.rtg-rahul-page,.ds-edge,.ds-nodig,.wd-doen')); }
  function etiket(el) { return kaal(el.getAttribute('aria-label') || el.textContent || el.value); }
  /* De knop met zijn vaste id ("pay.gZet"), anders op zijn etiket. */
  function knopVan(d, doel) {
    var punt = String(doel.id || '').indexOf('.'), vast = punt > 0 ? d.getElementById(doel.id.slice(punt + 1)) : null;
    if (vast) return vast;
    var wil = kaal(doel.doel), raak = Array.prototype.filter.call(d.querySelectorAll('button,a[href],[role="tab"],[role="button"],summary,input[type="submit"]'),
      function (el) { return !el.closest('.rtg-rahul-page,.ds-edge,.ds-nodig,.wd-doen') && etiket(el) === wil; });
    return raak.filter(zichtbaar)[0] || raak[0] || null;
  }
  /* De tab die volgens het scherm bij een dicht vlak hoort. */
  function tabVan(d, n) {
    var tab = n.id ? d.querySelector('[aria-controls="' + n.id + '"]') : null;
    if (!tab && /^p-[a-z]+$/.test(n.id)) tab = d.querySelector('button[data-t="' + n.id.slice(2) + '"]');
    if (!tab && n.hasAttribute('data-inhoud')) tab = d.querySelector('button[data-paneel="' + n.getAttribute('data-inhoud') + '"]');
    return zichtbaar(tab) ? tab : null;
  }
  /* Kan Rahul u er nu brengen? Een knop die pas na een keuze verschijnt of achter een
     slot zit, wordt niet aangeboden: dan staat er geen belofte die niet uitkomt. */
  function bereikbaar(w, doel) {
    var d = w.document, el = knopVan(d, doel), x = el;
    if (!el || zichtbaar(el)) return !!el;
    for (; x && x !== d.body; x = x.parentElement) {
      if (w.getComputedStyle(x).display !== 'none') continue;
      if (x === el || !(tabVan(d, x) || x.classList.contains('rtgdeel-weg') || x.closest('.fx-dicht'))) return false;
    }
    return true;
  }
  /* Een dicht deel openen, van buiten naar binnen en alleen langs zijn eigenaar:
     het deelmenu, een inklapkaart, <details> of de tab die er volgens het scherm bij hoort. Een slot, een
     dialoog of een inlogvak blijft dicht; daar gaat het scherm zelf over. Zegt of er echt iets openging. */
  function ontsluit(w, el) {
    var d = w.document, keten = [], x = el.parentElement, tab, ging = false;
    while (x && x !== d.body) { keten.unshift(x); x = x.parentElement; }
    keten.forEach(function (n) {
      if (n.tagName === 'DETAILS') { ging = ging || !n.open; n.open = true; }
      else if (n.classList.contains('rtgdeel-weg')) { if (w.RTGDeel && w.RTGDeel.toon) w.RTGDeel.toon(el); ging = ging || !n.classList.contains('rtgdeel-weg'); }
      else if (n.classList.contains('fx-dicht')) { tab = n.querySelector('.fx-kop'); if (tab && !tab.contains(el)) { tab.click(); ging = true; } }
      else if (!n.getClientRects().length) { tab = tabVan(d, n); if (tab) { tab.click(); ging = true; } }
    });
    return ging;
  }
  /* Het element waar het werk begint; null zolang het er niet staat. */
  function vind(d, doel) {
    if (doel.doel || doel.id) { var knop = knopVan(d, doel); return zichtbaar(knop) ? knop : null; }
    var id = (doel.href.split('#')[1] || ''), deel = /^[a-z][a-z0-9-]*$/i.test(id) ? d.getElementById(id) : null;
    if (!zichtbaar(deel)) return null;
    var velden = Array.prototype.filter.call(deel.querySelectorAll('input:not([type="hidden"]),select,textarea'),
      function (el) { return zichtbaar(el) && !el.disabled; });
    return velden.find(function (el) { return el.type !== 'checkbox' && !el.value; }) || velden[0] ||
      Array.prototype.find.call(deel.querySelectorAll('[data-hoofdactie]'), zichtbaar) || deel;
  }
  /* Aangekomen, of eerlijk dat het deel nog dicht is. In beeld en voorgelezen boven
     de Edge, op elk scherm; een DS-Edge toont dezelfde zin bij "Dit scherm". */
  function meldAankomst(w, doel, el) {
    var d = w.document, naam = doel.label || doel.doel, C = w.RTGDs && w.RTGDs.edgeContext, p, zin;
    if (!naam) return;
    zin = el ? 'U staat bij: ' + naam + '. De handeling zelf doet u.'
      : naam + ' is hier nu niet te openen. Kijk of u ingelogd bent of eerst iets moet kiezen.';
    if (C && C.gebracht) C.gebracht({ el: el, zin: zin });
    p = d.getElementById('rtgAankomst');
    if (!p) { p = d.createElement('p'); p.id = 'rtgAankomst'; p.className = 'ds-melding'; p.setAttribute('role', 'status'); d.body.appendChild(p); }
    p.textContent = zin; p.classList.add('toon');
    w.setTimeout(function () { p.classList.remove('toon'); p.textContent = ''; }, WACHT);
  }
  /* `boven` is het venster dat de mens ziet, als het scherm in een kader staat.
     Een traag scherm kan zijn eigen begintabblad pas openen als u er al bent; dan staat
     de knop weer dicht. Daarom blijft dit kijken tot WACHT om is of u zelf iets doet.
     Alleen een poging die iets opende telt mee: een scherm dat nog laadt, mag ze niet opmaken. */
  function kom(w, doel, boven) {
    var d = w.document, staat = null, gemeld = false, oog = null, open = 0;
    function stop() { if (oog) oog.disconnect(); oog = null; ['pointerdown', 'keydown'].forEach(function (n) { d.removeEventListener(n, stop, true); }); }
    function probeer() {
      if (staat && staat.isConnected && zichtbaar(staat)) return;
      var el = vind(d, doel);
      if (!el && (doel.doel || doel.id) && open < 3) { var dicht = knopVan(d, doel); if (dicht) { if (ontsluit(w, dicht)) open++; el = vind(d, doel); } else if (w.RTGSchermDoel && w.RTGSchermDoel(doel.id)) { open++; el = vind(d, doel); } }
      if (!el) return;
      staat = el;
      if (el.tabIndex < 0) el.tabIndex = -1;
      el.scrollIntoView({ block: 'center' }); el.focus({ preventScroll: true });
      el.classList.add('ds-aangewezen');
      el.addEventListener('blur', function () { el.classList.remove('ds-aangewezen'); }, { once: true });
      if (!gemeld) { gemeld = true; meldAankomst(boven || w, doel, el); }
    }
    probeer();
    if (!w.MutationObserver) return;
    oog = new w.MutationObserver(probeer);
    oog.observe(d.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'class', 'style'] });
    ['pointerdown', 'keydown'].forEach(function (n) { d.addEventListener(n, stop, true); });
    w.setTimeout(function () { stop(); if (!gemeld) meldAankomst(boven || w, doel, null); }, WACHT);
  }
  /* Een app in een kader (een widgetvlak, een blad van de leden-app) laadt deze module
     niet altijd zelf. Dan wijst het scherm eromheen aan; haalt het kader het doel zelf
     op, dan is de sleutel weg en gebeurt er hier niets. */
  function komInKader(w, doel, pad) {
    var tot = Date.now() + WACHT;
    (function kijk() {
      var staat = null, raak = null;
      try { staat = w.sessionStorage.getItem(KEY); } catch (e) { return; }
      if (!staat || JSON.parse(staat).op !== doel.op) return;
      Array.prototype.some.call(w.document.querySelectorAll('iframe'), function (f) {
        try { if (f.getClientRects().length && f.contentWindow.location.pathname === pad && f.contentDocument.readyState === 'complete') raak = f; } catch (e) { /* vreemd kader */ }
        return raak;
      });
      if (raak) { w.sessionStorage.removeItem(KEY); kom(raak.contentWindow, doel, w); }
      else if (Date.now() < tot) w.setTimeout(kijk, 200);
    }());
  }
  /* Ernaartoe. Staat u er al, dan alleen in beeld; anders reist het doel mee in
     deze tab, hooguit een minuut en alleen voor dat ene scherm. */
  /* Wat u hier zelf hebt getypt en nog niet bewaard hebt. Een vlak of blad houdt zijn
     eigen scherm open; alleen wie de hele pagina verlaat, zou het kwijtraken. */
  var getypt = null;
  function volg(w) {
    w.document.addEventListener('input', function (e) {
      var el = e.target;
      if (e.isTrusted && el && el.matches && el.matches('textarea,input:not([type="search"]):not([type="password"])') && !el.closest('.rtg-rahul-page,.ds-edge,#gate')) getypt = el;
    }, true);
  }
  function onbewaard() { return !!(getypt && getypt.isConnected && zichtbaar(getypt) && getypt.type !== 'checkbox' && getypt.type !== 'radio' && getypt.value && getypt.value !== getypt.defaultValue); }
  function naar(w, plek, opener) {
    var href = veilig(plek && plek.href); if (!href) return false;
    var pad = href.split(/[?#]/)[0], kort = function (t) { return t ? String(t).slice(0, 80) : ''; };
    var doel = { href: href, doel: kort(plek.doel), id: kort(plek.id), label: kort(plek.label), op: Date.now() };
    var hier = w.location.pathname === pad && (href.indexOf('?') < 0 || href.split('#')[0].slice(pad.length) === w.location.search);
    if (hier) {
      if (href.indexOf('#') > 0 && w.location.hash !== '#' + href.split('#')[1]) w.location.hash = href.split('#')[1];
      kom(w, doel); return true;
    }
    var blad = !opener && w.RTGCommand && w.RTGCommand.actief && w.RTGCommand.actief();
    if (!opener && !blad && onbewaard() && !w.confirm('U hebt hier iets ingevuld dat nog niet bewaard is. Toch naar ' + (doel.label || 'dat scherm') + '?')) return false;
    try { w.sessionStorage.setItem(KEY, JSON.stringify(doel)); } catch (e) { /* - */ }
    /* Een widget opent zijn app in zijn eigen vlak; het doel reist gewoon mee. */
    if (opener) { opener(href); komInKader(w, doel, pad); }
    else if (blad) { w.RTGCommand.open(href, plek.label); if (doel.doel || doel.id) komInKader(w, doel, pad); }
    else w.location.assign('/apps/' + href.slice('/apps/'.length));
    return true;
  }
  /* Een handeling van het kantoor of van een zaak tonen we alleen aan wie daar in deze
     browser is ingelogd. Dat scheelt ruis; het recht zelf beslist de server. */
  var SLEUTELS = { kantoor: ['rtg_office_token'], zaak: ['rtg_sup_token', 'rtg_pda_token'] };
  function mag(w, h) {
    if (!h.voor) return true;
    try { return (SLEUTELS[h.voor] || []).some(function (k) { return !!w.localStorage.getItem(k); }); } catch (e) { return false; }
  }
  /* Elke index een keer, en pas als hij nodig is: een widget heeft alleen de handelingen. */
  var geladen = {};
  function pak(w, naam) {
    if (!geladen[naam]) geladen[naam] = w.fetch('/shared/' + naam + '.json', { credentials: 'same-origin' })
      .then(function (r) { return r.ok ? r.json() : {}; }).catch(function () { geladen[naam] = null; return {}; });
    return geladen[naam];
  }
  function haal(w) {
    return pak(w, 'handelingindex').then(function (x) {
      return { aliassen: x.aliassen, items: (x.items || []).filter(function (h) { return mag(w, h); }) };
    });
  }
  function plekken(w, vraag) {
    return Promise.all([pak(w, 'sprongindex'), haal(w)]).then(function (x) { return ontdek(vraag, x[1].items, w.location.pathname) || zoek(vraag, x[0].items, x[1].items); });
  }
  /* Een handeling op haar vaste naam. Heet ze intussen anders, dan wijst de index de
     weg; bestaat ze niet meer, dan is het antwoord null en nooit iets dat erop lijkt. */
  function opNaam(index, id) {
    var nu = index && index.aliassen && Object.prototype.hasOwnProperty.call(index.aliassen, id) ? index.aliassen[id] : id;
    return (index && index.items || []).filter(function (h) { return h.id === nu; })[0] || null;
  }
  /* Een link met een vaste naam (/apps/pay.html#doe=pay.gZet) brengt u bij de knop.
     Zo'n link kan van iedereen komen; hij wijst dus alleen aan. */
  function start(w) {
    if (w.document && w.document.addEventListener) { volg(w); if (w.CustomEvent) w.document.dispatchEvent(new w.CustomEvent('rtg-rahul-brengen')); }
    var rij = null, link = /^#doe=([\w\/.:-]{3,120})$/.exec(w.location.hash || '');
    if (link) return haal(w).then(function (x) { var h = opNaam(x, link[1]); if (h) handeling(w, h); });
    try { rij = JSON.parse(w.sessionStorage.getItem(KEY)); w.sessionStorage.removeItem(KEY); } catch (e) { return; }
    if (!rij || !veilig(rij.href) || !(Date.now() - rij.op < VERS) || rij.href.split(/[?#]/)[0] !== w.location.pathname) return;
    if (rij.doel || rij.id || rij.href.indexOf('#') > 0) kom(w, rij);
  }
  function naam(p) { return 'Breng me naar ' + p.label + (p.waar ? ' · ' + p.waar : ''); }
  function knoppen(w, log, lijst, sluit, klasse) {
    klasse = klasse || 'rtg-rahul-plek';
    Array.prototype.forEach.call(log.parentNode.querySelectorAll('.' + klasse), function (b) { b.remove(); });
    (lijst || []).filter(function (p) { return p && veilig(p.href); }).slice(0, RUIM).reverse().forEach(function (p) {
      var a = w.document.createElement('button');
      a.type = 'button'; a.className = 'ds-knop ' + klasse;
      a.textContent = naam(p);
      a.addEventListener('click', function () {
        Promise.resolve(sluit()).then(function () { naar(w, p); });
      });
      log.after(a);
    });
  }
  /* Wie op Rahul drukt, hoeft niet te typen: de handelingen van het scherm waar u bent
     staan er meteen, elk als knop die u ernaartoe brengt. */
  function hier(w, onder, sluit) {
    return vanScherm(w, w.location.pathname, 40).then(function (l) {
      knoppen(w, onder, l.filter(function (h) { return bereikbaar(w, plekVan(h)); }).slice(0, MEEST).map(function (h) { var p = plekVan(h); p.waar = ''; return p; }), sluit, 'rtg-rahul-hier');
    }).catch(function () { /* zonder index blijft vragen gewoon werken */ });
  }
  /* Voor een DS-scherm zonder Rahul-tab (ds/edge-modi.js): `true` als u al onderweg
     bent, anders staan de plekken onder het antwoord en gaat de vraag door. */
  function bij(w, vraag, onder, lijst) {
    return plekken(w, vraag).then(function (p) {
      if (p.length === 1 && p[0].zeker && opdracht(vraag)) return naar(w, p[0]);
      if (p.length) onder.after(lijst(p.map(function (x) { return { label: naam(x), doe: function () { naar(w, x); } }; })));
      return false;
    }).catch(function () { return false; });
  }
  /* Een regel uit de handelingindex, voor de Edge, de sprong, Spotlight en de widgets. */
  function handeling(w, h, opener) { return naar(w, plekVan(h), opener); }
  /* Wat u op een scherm meteen kunt doen: eerst wat een vaste naam heeft en iets zegt. */
  function vanScherm(w, url, meest) {
    var pad = String(url).split(/[?#]/)[0], punt = function (h) { return (h.id.indexOf('.') > 0 ? 2 : 0) + (h.label.indexOf(' ') > 0 ? 1 : 0); };
    return haal(w).then(function (x) {
      return x.items.filter(function (h) { return !h.later && veilig(h.url) && h.url.split(/[?#]/)[0] === pad; })
        .sort(function (a, b) { return punt(b) - punt(a); }).slice(0, meest || MEEST);
    });
  }
  return Object.freeze({ raakt: raakt, bij: bij, hier: hier, mag: mag, ontdek: ontdek, handeling: handeling, ontsluit: ontsluit, opNaam: opNaam, vanScherm: vanScherm, zoek: zoek, opdracht: opdracht, veilig: veilig, vind: vind, naar: naar, start: start, plekken: plekken, knoppen: knoppen });
});
