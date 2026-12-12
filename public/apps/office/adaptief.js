/* Office projecteert zijn bestaande werkbalk via het adaptieve register.
   De domeinknoppen blijven de enige uitvoerders; de framebrug verplaatst alleen
   context en opdrachten. Een bewaard bereik herstelt de selectie nadat een
   klik in de bovenschil het werkblad de focus heeft ontnomen. */
(function (w, d) {
  'use strict';
  var A = w.RTGAdaptief;
  if (!A) return;

  function $(s) { return d.querySelector(s); }
  function zichtbaar(el) { return !!(el && el.offsetParent !== null); }

  /* Welke handelingen vooraan staan, per soort en per stand. De rest volgt in
     dezelfde volgorde als de werkbalk -- niets valt weg, er wordt alleen
     gesorteerd. Wat niet in de balk past staat achter ⋯ in de lade. */
  var VOORAAN = {
    'office.tekst': {
      selectie: ['bold', 'italic', 'formatBlock<h2>', 'link', 'hiliteColor', 'underline'],
      rust: ['delen', 'fase', 'undo', 'redo', 'insertUnorderedList', 'formatBlock<h1>', 'tabel']
    },
    'office.blad': { selectie: [], rust: ['delen', 'fase'] },
    'office.pres': { selectie: [], rust: ['presenteren', 'delen'] }
  };

  /* De sleutel van een werkbalkknop. data-cmd plus data-waarde, want vier
     knoppen delen `formatBlock` en verschillen alleen in het blok. */
  function sleutel(b) {
    if (b.dataset.doe) return b.dataset.doe;
    if (b.dataset.op !== undefined) return 'op:' + (b.dataset.op || 'geen');
    if (b.dataset.groei) return 'groei:' + b.dataset.groei;
    return (b.dataset.cmd || '') + (b.dataset.waarde || '');
  }
  function naamVan(b) {
    return b.getAttribute('title') || b.getAttribute('aria-label') || (b.textContent || '').trim() || 'Handeling';
  }
  function labelVan(b) {
    var t = (b.textContent || '').trim();
    return t.length && t.length <= 6 ? t : naamVan(b).slice(0, 2);
  }

  /* ------------------------------------------------------- de selectie --
     Bewaren bij elke wijziging, terugzetten vlak voor de handeling. Alleen
     bereiken BINNEN het vel: een cursor in het titelveld is geen documentbereik,
     en die terugzetten zou vet op de titel plakken. */
  var bewaard = null, hadSelectie = false;
  function velTekst() { return $('#tekst'); }
  d.addEventListener('selectionchange', function () {
    var vel = velTekst();
    if (!vel || !vel.isConnected) return;
    var s = d.getSelection();
    if (!s || !s.rangeCount) return;
    var r = s.getRangeAt(0);
    if (!vel.contains(r.commonAncestorContainer)) return;
    bewaard = r.cloneRange();
    hadSelectie = !r.collapsed;
    meld();
  });
  function herstel() {
    var vel = velTekst();
    if (!vel || !bewaard) return;
    try {
      vel.focus({ preventScroll: true });
      var s = d.getSelection();
      s.removeAllRanges();
      s.addRange(bewaard);
    } catch (e) {}
  }

  /* Een knop indrukken zoals een mens dat doet. tekst.js luistert op mousedown
     (anders is de selectie al weg), blad.js op click. Allebei sturen is veilig:
     geen enkele knop luistert op allebei, en een echte muisklik levert ze ook
     allebei. */
  function tik(b) {
    if (!b) return;
    ['mousedown', 'mouseup', 'click'].forEach(function (soort) {
      b.dispatchEvent(new w.MouseEvent(soort, { bubbles: true, cancelable: true, view: w }));
    });
  }

  /* --------------------------------------------------- declareren en melden --
     De vormen zijn voor élke werkbalkknop dezelfde, en dat is geen luiheid: een
     werkbalkknop IS per definitie iets wat op bureau in de werkbalk staat, met
     een contextmenu erachter, en op een klein scherm in de selectiebalk met de
     lade als uitgebreide vorm. Wijkt een handeling daarvan af, dan declareert
     hij zichzelf apart -- zoals presenteren hieronder. */
  var gedeclareerd = new WeakMap();
  /* Een waarneming van dezelfde DOM-knop is geen nieuwe uitvoerder. Alleen
     vervanging van de knop of zijn declaratie maakt een oude binding ongeldig. */
  function declareer(spec, knop) {
    var vorige = gedeclareerd.get(knop), sleutel = JSON.stringify(spec);
    if (vorige && vorige.sleutel === sleutel && A.capability(spec.id) === vorige.cap) return;
    gedeclareerd.set(knop, { sleutel: sleutel, cap: A.declareer(spec) });
  }
  function declareerBalk(bron, host) {
    var uit = [];
    Array.prototype.forEach.call(host.querySelectorAll('.tb'), function (b) {
      var id = bron + '.' + sleutel(b);
      declareer({ id: id, naam: naamVan(b), label: labelVan(b), groep: 'Opmaak',
        telefoon: ['selectiebalk', 'lade'], tablet: ['selectiepopover', 'werkbalk'],
        bureau: ['werkbalk', 'contextmenu'],
        doe: function () { herstel(); tik(b); } }, b);
      uit.push({ id: id, knop: b, sleutel: sleutel(b) });
    });
    return uit;
  }

  /* De volgorde: eerst wat vooraan hoort, dan de rest zoals hij in de werkbalk
     stond. Een handeling twee keer in de rij zetten is geen nadruk maar een
     dubbele knop, vandaar de `gehad`-set. */
  function ordenen(bron, knoppen, stand) {
    var wens = (VOORAAN[bron] || {})[stand] || [], gehad = {}, uit = [];
    wens.forEach(function (s) {
      knoppen.forEach(function (k) {
        if (k.sleutel !== s || gehad[k.id]) return;
        gehad[k.id] = 1; uit.push(k.id);
      });
    });
    knoppen.forEach(function (k) { if (!gehad[k.id]) { gehad[k.id] = 1; uit.push(k.id); } });
    return uit;
  }

  /* De STAND van een knop komt van de knop zelf: tekst.js zet daar `aan` op
     zodra de cursor in vette tekst staat (standBij). Die niet overnemen zou
     betekenen dat de balk grijs blijft terwijl vet aanstaat -- en dan zegt de
     balk iets anders dan het document. */
  function standen(knoppen) {
    var uit = {};
    knoppen.forEach(function (k) {
      var s = { aan: k.knop.classList.contains('aan') };
      /* De inhoud van de bevestiging hoort bij dit MOMENT en niet bij de
         declaratie: welke classificatie er aan dit stuk hangt kan straks anders
         zijn. Hij rijdt dus mee met de context. */
      if (k.bevestiging) s.bevestiging = k.bevestiging;
      uit[k.id] = s;
    });
    return uit;
  }

  function titel() {
    var t = $('.balk input.titel');
    return (t && t.value) || 'Document';
  }
  function erIsSelectie() {
    var s = d.getSelection(), vel = velTekst();
    if (s && vel && s.rangeCount && !s.isCollapsed && vel.contains(s.getRangeAt(0).commonAncestorContainer)) return true;
    return !!(hadSelectie && bewaard && !bewaard.collapsed && vel);
  }

  /* De presentatie heeft geen werkbalk om uit te lezen: zijn bediening staat in
     de dia-kolom, en presenteren is een taakmodus. Eigen onderwerp, eigen
     bestand (office/adaptief-pres.js). */
  var pres = w.RTGOfficeAdaptiefPres ? w.RTGOfficeAdaptiefPres({ tik: tik, declareer: declareer }) : null;
  /* De toestand van het document zelf -- opslag, classificatie, meelezers -- en de
     twee handelingen die zwaarder wegen dan een werkbalkknop. Eigen bestand, want
     dat is een ander onderwerp dan een werkbalk uitlezen. */
  var staat = w.RTGOfficeAdaptiefStaat ? w.RTGOfficeAdaptiefStaat({ tik: tik, declareer: declareer }) : null;

  /* ------------------------------------------------------------- melden --
     Eén functie die kijkt wat er op het scherm staat en dat doorgeeft. Het
     register slikt een gelijke melding stil (dezelfde sleutel), dus dit mag zo
     vaak aangeroepen worden als er iets kán zijn veranderd. */
  function meld() {
    var tools = null, bron = '', knoppen = [], stand = 'rust';
    if (zichtbaar($('#tekstTools'))) { tools = $('#tekstTools'); bron = 'office.tekst'; }
    else if (zichtbaar($('#bladTools'))) { tools = $('#bladTools'); bron = 'office.blad'; }
    if (tools) {
      knoppen = declareerBalk(bron, tools);
      if (bron === 'office.tekst' && erIsSelectie()) stand = 'selectie';
    } else if (zichtbaar($('#presWrap'))) {
      bron = 'office.pres';
      knoppen = pres ? pres.caps() : [];
    }
    /* De documenthandelingen komen erbij zodra er een document open is -- maar
       NIET tijdens een selectie: wie tekst heeft aangewezen is aan het opmaken,
       en "Delen" tussen vet en cursief is een handeling uit een andere laag die
       precies op de verkeerde plek staat. */
    if (bron && staat && stand !== 'selectie') knoppen = knoppen.concat(staat.caps());
    if (!bron || !knoppen.length) {
      var eigen = A.context().bron;
      if (/^office\./.test(eigen)) A.wisContext(eigen);
      return;
    }
    A.context({ bron: bron, titel: titel(), acties: ordenen(bron, knoppen, stand),
      selectie: stand === 'selectie', staat: standen(knoppen),
      rail: staat ? staat.rail() : [], object: staat ? staat.object() : null });
  }

  /* WANNEER MELDEN. Niet op een tijdklok maar op wat er echt gebeurt: een ander
     document open (het scherm wisselt), typen, en de selectie die verschuift
     (die haakt hierboven al aan selectionchange).

     De waarnemer kijkt naar het WERKVLAK en niet naar één element: welk soort
     document open is, is te zien aan welk vak zichtbaar wordt gemaakt, en dat
     gebeurt met een stijlwijziging vanuit app.js. */
  function start() {
    var vak = $('#docWrap') || $('main') || d.body;
    if (w.MutationObserver) {
      new w.MutationObserver(function () { meld(); })
        .observe(vak, { attributes: true, childList: true, subtree: true, attributeFilter: ['style', 'class'] });
    }
    d.addEventListener('input', meld, true);
    d.addEventListener('click', function () { w.setTimeout(meld, 0); }, true);
    meld();
  }
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', start);
  else start();
})(window, document);
