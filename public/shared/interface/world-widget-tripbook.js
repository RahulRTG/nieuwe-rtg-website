/* Reisboek projecteert eigen bronrecords. Hervatten draagt alleen het id;
   het oorspronkelijke scherm en de server lezen en autoriseren opnieuw. */
(function (w) {
  'use strict';
  w.RTGWidgetTripbook = function (trips, ui, o, root) {
    if (!trips.length) ui.empty('tripEmpty');
    trips.slice(0, 3).forEach(function (reis) {
      var r = ui.row(reis.naam || reis.bestemming, reis.van ? ui.date(reis.van) : w.RTGWidgetCopy('tripPreparation'), 'plane');
      if (!/^[a-f0-9]{8}$/.test(reis.id || '')) return;
      var b = ui.button('resumeTrip', function () { o.open({ reisId: reis.id }); }, 'wd-text-button');
      b.dataset.resumeTrip = reis.id;
      b.setAttribute('aria-label', w.RTGWidgetCopy('resumeTrip') + ': ' + (reis.naam || reis.bestemming));
      r.appendChild(b);
    });
    root.appendChild(ui.open('trip'));
  };
})(window);
