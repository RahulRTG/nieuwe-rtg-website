/* RTG Werk OS (scherm): de antwoorden bij ./handelingen-samenhang.js. Wat de server niet zeker
   weet, staat er als onzeker; een rij waar een dossier van bestaat, opent dat dossier. */
(function () {
  'use strict';
  var K = window.RTGWerk, esc = K.esc, A = window.RTGWerkAntwoorden;
  var DOSSIER = ['taak', 'project', 'kans', 'kennis'];
  function zin(t) { return t ? '<p class="stil">' + esc(t) + '</p>' : ''; }
  function naam(x) {
    return DOSSIER.indexOf(x.type) < 0 ? esc(x.titel)
      : '<a href="#dossier=' + esc(x.type) + ':' + esc(encodeURIComponent(x.id)) + '">' + esc(x.titel) + '</a>';
  }
  A.wandel = function (d) {
    return (d.lagen || []).slice(1).map(function (laag) {
      return laag.objecten.map(function (x) { return K.rij(naam(x), esc(x.type) + ' · stap ' + esc(laag.stap)); }).join('');
    }).join('') + zin(d.knopen > 1 ? d.grens : 'Hier hangt in de gegevens niets aan vast dat u mag zien.') + zin(d.let);
  };
  A.toen = function (d) {
    if (!d.bestond) return zin('Dit bestond op die dag nog niet.') + zin(d.let);
    var nu = d.nu || {};
    return K.rij('<b>' + esc(d.titel) + '</b>', d.zeker ? 'zeker' : 'niet te bewijzen') +
      Object.keys(d.toestand || {}).filter(function (v) { return v !== 'id'; }).map(function (v) {
        var toen = d.toestand[v], anders = v in nu && String(nu[v]) !== String(toen);
        return K.rij(esc(v), esc(toen == null ? 'niet ingevuld' : toen) + (anders ? ' · nu ' + esc(nu[v] == null ? 'niet ingevuld' : nu[v]) : ''));
      }).join('') + zin(d.let);
  };
  A.herkomst = function (d) {
    var h = d.herkomst || {};
    return K.rij('<b>' + esc(d.opgelost ? d.opgelost.titel : h.soort || 'Verwijzing') + '</b>',
      esc(d.opgelost && d.opgelost.sub || h.ref || '')) +
      (h.opent && /^\/apps\//.test(h.opent.app) ? '<a class="knop" href="' + esc(h.opent.app) + '">Open ' + esc(h.opent.titel) + '</a>' : '') +
      zin(d.reden) + zin(d.let);
  };
})();
