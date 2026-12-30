/* RTG Office, het bord (deelmodule): het bewerkpaneel van een open kaart.
   Titel, notitie, wie en wanneer, het label in de huiskleuren, klaar,
   verplaatsen en weghalen. Pure opmaak; de kliklogica woont in bord.js.
   Levert window.RTGOfficeBordPaneel. */
(function () {
  'use strict';
  var esc = function (t) {
    return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  function html(k, LABELS) {
    return '<div data-bpaneel="1" class="office-kaartpaneel">' +
      '<input data-bv="titel" value="' + esc(k.titel) + '" placeholder="Titel" aria-label="Kaarttitel">' +
      '<textarea data-bv="notitie" placeholder="Notitie" aria-label="Kaartnotitie">' + esc(k.notitie) + '</textarea>' +
      '<div class="office-kaartrij"><input data-bv="wie" value="' + esc(k.wie) + '" placeholder="Wie" aria-label="Actiehouder">' +
      '<input data-bv="voor" type="date" value="' + esc(k.voor) + '" aria-label="Deadline"></div>' +
      '<div class="office-kaartrij">' + LABELS.map(function (x) {
        return '<button data-blabel="' + x[0] + '" title="' + x[0] + '" aria-label="Label ' + x[0] + '" aria-pressed="' + (k.label === x[0]) + '"></button>';
      }).join('') + '<button data-bklaar="1">' + (k.klaar ? 'Heropen' : '✓ Klaar') + '</button></div>' +
      '<div class="office-kaartrij"><button data-bschuif="-1">← lijst</button><button data-bschuif="1">lijst →</button>' +
      '<button data-bop="-1" aria-label="Kaart omhoog">↑</button><button data-bop="1" aria-label="Kaart omlaag">↓</button>' +
      '<button data-bweg="1" data-contextactie>Weg</button></div></div>';
  }

  window.RTGOfficeBordPaneel = { html: html };
})();
