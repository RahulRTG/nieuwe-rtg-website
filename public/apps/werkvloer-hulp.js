/* Afgebakende feiten en vrije werkvragen delen hun antwoordbediening, niet
   hun betekenis. Alleen luchthaven en brigade laden deze werkhulp na werkvloer.js. */
(function (w) {
  'use strict';
  var R = w.RTGWerk, $ = R.$, esc = R.esc;
  R.vraagBlok = function (hint, uitleg) {
    return '<section class="ds-kaart"><div class="ds-kaart__inhoud">' +
      '<button class="ds-knop ds-knop--stil ds-knop--klein" id="aiFeiten" type="button">Registratieoverzicht zonder AI</button>' +
      '<p class="ds-meta">Vaste tellingen uit de eigen cockpit, geen persoonlijk oordeel of operationeel besluit.</p>' +
      '<div class="ds-vraagrij"><input class="ds-invoer" id="aiV" aria-label="' + esc(hint) + '" placeholder="' + esc(hint) + '">' +
      '<button class="ds-knop ds-knop--stil ds-knop--klein" id="aiK" type="button">Vraag</button></div>' +
      '<p class="ds-meta" id="aiA" aria-live="polite">' + esc(uitleg) + '</p></div></section>';
  };
  R.koppelVraag = function (api, pad, sessie) {
    var veld = $('#aiV'), uit = $('#aiA'), vraag = $('#aiK'), feiten = $('#aiFeiten'), generatie = 0;
    function lees(body, invoer) {
      var versie = ++generatie, token = sessie();
      function actueel() { return versie === generatie && uit.isConnected && token && token === sessie(); }
      uit.textContent = 'Een ogenblik…';
      return api(pad, body).then(function (r) {
        if (!actueel()) return;
        var label = r.ai === false ? (r.handmatig === false ? 'Automatisch zonder AI' : 'AI-vrije werkkaart') + ' · bron: ' + r.bron + '. ' : '';
        uit.textContent = label + (r.antwoord || 'Er is geen antwoord ontvangen.');
        if (invoer !== undefined && veld.value === invoer) veld.value = '';
      }).catch(function (e) { if (actueel()) uit.textContent = e.message; });
    }
    vraag.addEventListener('click', function () { if (veld.value.trim()) lees({ vraag: veld.value.trim() }, veld.value); });
    feiten.addEventListener('click', function () { lees({ opdracht: 'cockpitoverzicht' }); });
    veld.addEventListener('keydown', function (e) { if (e.key === 'Enter') vraag.click(); });
  };
}(window));
