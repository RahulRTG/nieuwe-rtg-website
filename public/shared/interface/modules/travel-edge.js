/* Travel-acties volgen de actieve host; uitvoering blijft bij de Broker. */
(function (w) {
  'use strict';
  var current = null;
  w.RTGTravelEdge = function (options) {
    var owner = {}, signature = '', disposed = false;
    function clear() {
      signature = '';
      if (current !== owner) return;
      current = null;
      if (w.RTGAdaptief) w.RTGAdaptief.wisContext('workspace.travel');
    }
    function declare(edge) {
      var generation = {}; owner.generation = generation;
      function execute(id, payload) {
        var binding = edge.binding(id), input = JSON.stringify(options.actionPayload());
        function valid() {
          return !disposed && current === owner && owner.generation === generation &&
            binding.geldig() && JSON.stringify(options.actionPayload()) === input;
        }
        if (!valid()) return false;
        return options.run(id, payload(), valid).catch(function () { return false; });
      }
      var empty = function () { return {}; };
      var rows = [
        ['travel.open', 'Reisoverzicht', empty],
        ['travel.request.review', 'Aanvraag controleren', options.actionPayload],
        ['travel.request.edit', 'Invoer aanpassen', empty],
        ['travel.request.catalog', 'Andere reis', empty],
        ['travel.request.submit', 'Aanvraag versturen', options.actionPayload],
        ['travel.request.check', 'Uitkomst controleren', function () { var s = options.state(); return { tripId: s.trip && s.trip.id || '' }; }],
        ['travel.request.status', 'Status verversen', function () { var r = options.state().request; return { ref: r && r.application && r.application.ref || '' }; }],
        ['travel.request.open-flow', 'Open volledig reisbureau', options.flowPayload]
      ];
      rows.forEach(function (row) {
        var id = row[0], submit = id === 'travel.request.submit';
        edge.declareer({ id: id, naam: row[1], label: row[1], groep: 'TravelOS', primair: submit,
          telefoon: ['balk', 'lade'], tablet: ['balk', 'lade'], bureau: ['werkbalk'],
          gewicht: submit ? 'bewust' : 'licht', effect: submit || /check|status$/.test(id) ? 'server' : 'lokaal',
          herstel: submit ? 'geen' : 'exact', doe: function () { return execute(id, row[2]); } });
      });
    }
    function sync(active, surface) {
      var edge = w.RTGAdaptief; if (!edge) return;
      if (!active || surface === 'peek') { clear(); return; }
      if (disposed) return;
      var state = options.state(), trip = state.trip, phase = state.phase, actions;
      if (!trip) actions = ['travel.open'];
      else if (phase === 'review') actions = ['travel.request.edit', 'travel.request.submit', 'travel.request.open-flow'];
      else if (phase === 'uncertain') actions = ['travel.request.check', 'travel.request.open-flow'];
      else if (phase === 'received') actions = ['travel.request.status', 'travel.open'];
      else actions = ['travel.request.review', 'travel.request.catalog', 'travel.request.open-flow'];
      var request = state.request, application = request && request.application;
      var next = JSON.stringify([trip && trip.id, phase, application && application.ref]);
      if (current !== owner || next !== signature) { current = owner; signature = next; declare(edge); }
      edge.context({ bron: 'workspace.travel', instanceId: options.instanceId, titel: trip ? 'TravelOS · ' + (trip.titel || 'Reisaanvraag') : 'TravelOS',
        acties: actions, selectie: false,
        object: application && application.ref ? { soort: 'reisaanvraag', id: application.ref,
          label: trip && trip.titel || 'Reisaanvraag' } : trip ? { soort: 'travel', id: trip.id, label: trip.titel || 'Reis' } : null,
        activiteit: application && application.status === 'bevestigd' ? 'reis-bevestigd' :
          application && application.status === 'afgewezen' ? 'aanvraag-afgewezen' :
            phase === 'received' ? 'aanvraag-ontvangen' : trip ? 'reisaanvraag' : 'reisoverzicht' });
    }
    return { sync: sync, clear: clear, destroy: function () { clear(); disposed = true; } };
  };
})(window);
