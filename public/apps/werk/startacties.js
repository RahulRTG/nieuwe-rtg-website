/* Snelle acties openen bestaande panelen/formulieren. Dit is navigatie,
   geen tweede uitvoerder: de bestaande formulieren blijven eigenaar. */
(function () {
  'use strict';
  var K = window.RTGWerk;
  var OVERZICHTEN = {
    '/api/bedrijf/taken': 'projecten', '/api/bedrijf/project': 'projecten',
    '/api/bedrijf/pijplijn': 'klanten', '/api/bedrijf/service/beeld': 'service',
    '/api/bedrijf/releases': 'bouw', '/api/bedrijf/apparaten': 'it',
    '/api/bedrijf/uitgaven': 'uitgaven', '/api/bedrijf/besluiten': 'besluit',
    '/api/bedrijf/contracten': 'recht', '/api/bedrijf/kennis/zoek': 'kennis'
  };
  function padVan(pad) { return pad.indexOf('/api/bedrijf/') === 0 ? pad : '/api/bedrijf' + pad; }
  function vind(pad) {
    if (Object.prototype.hasOwnProperty.call(OVERZICHTEN, pad))
      return { module: OVERZICHTEN[pad], focus: pad === '/api/bedrijf/kennis/zoek' ? 'mZoek' : 'mKeuze', overzicht: true };
    var acties = window.RTGWerkActies && window.RTGWerkActies.HANDELINGEN || {};
    var modules = Object.keys(acties);
    for (var m = 0; m < modules.length; m++) {
      var lijst = acties[modules[m]];
      for (var i = 0; i < lijst.length; i++) if (padVan(lijst[i][1]) === pad) {
        var veld = lijst[i][2].find(function (v) { return v[2].indexOf('vast:') !== 0; });
        return { module: modules[m], focus: veld ? 'a_h' + i + '_' + veld[0] : null };
      }
    }
    // Leesingangen hebben geen mutatieformulier.
    if (pad === '/api/bedrijf/indienst') return { people: true };
    return null;
  }
  function open(pad) {
    if (!K.poort()) return false;
    var doel = vind(pad);
    if (!doel) { K.meld('Deze actie heeft nog geen beschikbare schermingang.'); return false; }
    if (doel.people) {
      var knop = document.querySelector('[data-wk="people"]');
      if (!knop) return false;
      knop.click(); return true;
    }
    var keuze = document.getElementById('mKeuze');
    keuze.value = doel.module;
    if (keuze.value !== doel.module) return false;
    if (doel.overzicht) document.getElementById('mZoek').value = '';
    document.getElementById('tabModules').click();
    var veld = doel.focus && document.getElementById(doel.focus);
    if (veld && !veld.hidden && veld.getClientRects().length) veld.focus();
    return true;
  }
  window.RTGWerkStartActies = { vind: vind, open: open };
  /* Rahul en de Edge vragen een knop die pas bestaat als zijn module openstaat
     (shared/rahul-tab/brengen/02-aankomst.js). Ook dit is alleen openen. */
  window.RTGSchermDoel = function (naam) {
    var acties = window.RTGWerkActies.HANDELINGEN, id = String(naam || '').split('.')[1];
    return Object.keys(acties).some(function (m) {
      return acties[m].some(function (h) { return window.RTGWerkHandelingId(h[1]) === id && open(padVan(h[1])); });
    });
  };
})();
