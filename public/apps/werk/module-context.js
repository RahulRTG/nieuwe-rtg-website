/* Levensduur van het bestaande modulepaneel: geen gegevensopslag of rechten. */
(function () {
  'use strict';
  var K = window.RTGWerk, ronde = 0;
  function wis() {
    ++ronde;
    ['mTitel', 'mLijst', 'mExtra', 'mLet', 'mActie'].forEach(function (id) {
      var el = document.getElementById(id); if (el) el.textContent = '';
    });
    var zoek = document.getElementById('mZoek'); if (zoek) zoek.value = '';
  }
  K.bijSessiewissel(wis);
  function binding() {
    var r = ronde, s = K.sessieVersie();
    return function () { return r === ronde && s === K.sessieVersie(); };
  }
  function begin() {
    // Een zoekterm mag binnen dezelfde sessie bij verversen blijven staan.
    var zoek = document.getElementById('mZoek'), waarde = zoek && zoek.value;
    wis(); if (zoek) zoek.value = waarde;
  }
  function api(pad, body) {
    var actueel = binding();
    return { then: function (ontvang) {
      return K.api(pad, body).then(function (r) {
        if (actueel()) return ontvang(r);
      }, function () {
        if (actueel()) K.meld('De module kon niet worden geladen. Probeer opnieuw.');
      });
    } };
  }
  window.RTGWerkModuleContext = { begin: begin, binding: binding, api: api };
})();
