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
