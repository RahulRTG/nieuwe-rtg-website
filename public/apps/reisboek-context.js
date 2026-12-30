/* Het aangewezen werkstuk reist als verwijzing naar Edge en Rahul. De server
   leest het eigen Reisboek opnieuw; deze laag kopieert geen reisgegevens. */
(function (w, d) {
  'use strict';
  var id = null, titel = d.title;
  function zeg() {
    if (!w.RTGAdaptief || !w.RTGAdaptief.context) return;
    w.RTGAdaptief.context({ bron: 'reisboek-werkstuk', titel: d.title,
      object: id ? { soort: 'reisboek', id: id, label: 'Eigen reisvoorbereiding' } : null });
  }
  w.RTGReisboekContext = { zet: function (reis) {
    id = reis && reis.id || null; d.title = id ? reis.naam : titel; zeg();
  } };
  d.addEventListener('DOMContentLoaded', zeg, { once: true });
  d.getElementById('rbBeheer').addEventListener('close', function () { id = null; d.title = titel; zeg(); });
})(window, document);
