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
