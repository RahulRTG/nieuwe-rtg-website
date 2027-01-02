/* RTG Horeca (schermen): de gedeelde bedrading van alle horecaschermen --
   de zaak-sessie, de API-aanroep, de meldbalk, en de deur voor wie uitgelogd
   komt.

   Hij staat hier een keer en niet zeven keer. Dat is geen netheid maar
   LAT-regel 4: zeven kopieen van dezelfde fetch-wrapper lopen gegarandeerd
   uiteen, en dan werkt de ene helft van de schermen na een wijziging nog en de
   andere niet.

   De sessie is de gewone zaak-inlog (`rtg_sup_token`, dezelfde als de kassa).
   Wie uitgelogd komt, krijgt de gedeelde deur OP de pagina zelf -- geen
   omleiding, want die raakt kwijt waar iemand heen wilde (TAKEN 5.5). */
(function () {
  'use strict';
  if (window.RTGHoreca) return;
  var TOKEN = null;
  try { TOKEN = localStorage.getItem('rtg_sup_token'); } catch (e) {}
  /* DE ZAAK VAN DEZE INLOG. Elk antwoord noemt hem in een kop; hij wordt bewaard met het
     einde van het token erbij, zodat een scherm dat zonder lijn opent hem ook kent en een
     nieuwe inlog hem nooit erft. */
  var ZAAK = null, MERK = TOKEN ? TOKEN.slice(-12) : '';
  try { var z = JSON.parse(localStorage.getItem('rtg_horeca_zaak') || 'null'); if (z && MERK && z.merk === MERK) ZAAK = z.code; } catch (e) {}
  function zaakBekend(code) {
    if (!code || code === ZAAK) return;
    ZAAK = window.RTGHoreca.zaak = code;
    try { localStorage.setItem('rtg_horeca_zaak', JSON.stringify({ merk: MERK, code: code })); } catch (e) {}
    if (window.RTGHorecaEdge) window.RTGHorecaEdge.zaak(code);
  }

  function esc(t) {
    return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  window.RTGHoreca = {
    token: TOKEN,
    zaak: ZAAK,
    esc: esc,
    euro: function (c) { return '€ ' + ((c || 0) / 100).toFixed(2); },
    minuten: function (n) { return n + ' min'; },
    meld: function (t) {
      var m = document.getElementById('melding');
      if (!m) return;
      m.textContent = t; m.classList.add('zie');
      clearTimeout(window.RTGHoreca._t);
      window.RTGHoreca._t = setTimeout(function () { m.classList.remove('zie'); }, 3000);
    },
    /* Een volledig pad. De bezorgersschermen praten met de bestaande ritlaag
       (/api/supplier/bezorg/...) en niet met /horeca; die twee lagen zijn
       expres niet samengevoegd, dus de bedrading moet allebei kunnen. */
    apiVol: function (pad, body) {
      return fetch(pad, { method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + TOKEN },
        body: JSON.stringify(body || {}) })
        .then(function (r) {
          zaakBekend(r.headers && r.headers.get('X-RTG-Zaak'));
          return r.json().catch(function () { return {}; }).then(function (b) { return { status: r.status, body: b }; });
        });
    },
    api: function (pad, body) { return window.RTGHoreca.apiVol('/api/supplier/horeca' + pad, body); },
    /* De deur, met de weg terug erin. Geeft false als er geen sessie is, zodat
       een scherm zijn eigen opbouw kan overslaan in plaats van te crashen op
       een lege lijst. */
    poort: function () {
      if (TOKEN) return true;
      var naar = '/apps/personeel.html?terug=' + encodeURIComponent(location.pathname);
      if (!window.RTGDeur) { location.replace(naar); return false; }
      // een pagina met twee deelscripts vraagt het twee keer; een deur is genoeg
      if (window.RTGHoreca._deur) return false;
      window.RTGHoreca._deur = true;
      setTimeout(function () {
        var el = document.getElementById('main') || document.body;
        RTGDeur.toon(el, { soort: 'personeel', naar: naar });
      }, 0);
      return false;
    },
    // een rij zoals alle horecaschermen hem tekenen
    /* Een rij met links de inhoud en rechts een stille kolom. Die rechterkant
       is OPTIONEEL: zonder de standaardwaarde plakte een aanroep met een
       argument het woord "undefined" achter de tekst, en dat stond in een echt
       scherm (de pols). Een helper hoort niet te lekken wat hij niet kreeg. */
    rij: function (links, rechts) {
      return '<div class="item ds-horeca-item"><span>' + links + '</span><span class="stil ds-horeca-meta">' + (rechts == null ? '' : rechts) + '</span></div>';
    },
    // een knop met gegevens eraan; het binden gebeurt per scherm
    knop: function (tekst, data, primair) {
      var attr = Object.keys(data || {}).map(function (k) { return ' data-' + k + '="' + esc(data[k]) + '"'; }).join('');
      return '<button class="knop ds-knop ds-knop--klein' + (primair ? ' p' : '') + '" type="button"' + attr + '>' + esc(tekst) + '</button>';
    },
    // alle knoppen met een bepaald data-attribuut binden
    bind: function (wortel, attr, doen) {
      Array.prototype.forEach.call(wortel.querySelectorAll('[data-' + attr + ']'), function (b) {
        b.addEventListener('click', function () { doen(b); });
      });
    },

    /* ---- DE DUWSTROOM ------------------------------------------------------
       Elke standwijziging in de keuken stuurt al jaren
       `sseToSupplier(code, 'sync', { scope: 'keuken' })`, en /api/supplier/stream
       draait. Alleen luisterde geen enkel horecascherm ernaar, dus stond het
       keukenbord stil tot iemand op "Toon" drukte -- gemeten: na twintig
       seconden met een nieuw vrijgegeven gerecht stond het er nog niet op.

       EEN STROOM PER PAGINA, niet een per module. Vier modules die elk hun eigen
       EventSource openen, zijn vier verbindingen op een tablet die de hele avond
       aanstaat (LAT-regel 4).

       EN ALTIJD EEN TERUGVAL. Een keuken die stilstaat is erger dan een keuken
       die traag is: valt de stroom weg, dan haalt de trage klok het werk op tot
       hij terug is. Daarom hangt de terugval aan de verbinding en niet aan het
       geluk dat EventSource het doet.

       LET OP BIJ SCHERMTOETSEN: een pagina die hier luistert houdt een
       verbinding open, dus `waitUntil: 'networkidle'` wordt NOOIT bereikt en
       loopt in zijn timeout. Gebruik 'load'. Zelfde reden als in
       test/clipdeler.e2e.js, waar dat al een keer is uitgezocht. */
    _luisteraars: [],
    luister: function (scope, doen) {
      var K = window.RTGHoreca;
      K._luisteraars.push({ scope: scope, doen: doen });
      K._verbind();
    },
    _roep: function (scope) {
      window.RTGHoreca._luisteraars.forEach(function (l) {
        if (!l.scope || l.scope === scope || scope === 'terugval') {
          try { l.doen(scope); } catch (e) {}
        }
      });
    },
    _verbind: function () {
      var K = window.RTGHoreca;
      if (K._verbonden || !TOKEN) return;
      K._verbonden = true;
      // de trage terugval staat er ALTIJD, ook als de stroom het straks doet
      setInterval(function () { if (!K._live) K._roep('terugval'); }, 15000);
      if (!window.EventSource) return;
      try { K._es = RTGStroom.open('/api/supplier/stream', { stroom: 'zaak', token: TOKEN }); }
      catch (e) { return; }
      K._es.addEventListener('hello', function () { K._live = true; });
      K._es.addEventListener('sync', function (e) {
        var scope = '';
        try { scope = (JSON.parse(e.data) || {}).scope || ''; } catch (x) {}
        K._live = true;
        K._roep(scope);
      });
      // EventSource verbindt zelf opnieuw; tot die tijd neemt de terugval het over
      K._es.onerror = function () { K._live = false; };
    }
  };
})();
