(function () {
  'use strict';
  var K = window.RTGWerk, root = document.getElementById('wCommandos');
  if (!K || !root) return;
  var ronde = 0;
  var bediening = Object.freeze({ 'taak.maak': 'maak taak ', 'ticket.maak': 'open ticket ', 'regel.zet': null });
  K.bijSessiewissel(function () { ++ronde; root.replaceChildren(); });
  window.RTGWerkCommandCatalogus = { toon: function (acties, actueel) {
    var n = ++ronde, sessie = K.sessieVersie();
    root.replaceChildren();
    if (typeof actueel !== 'function' || !actueel()) return;
    var gezien = new Set();
    (Array.isArray(acties) ? acties : []).forEach(function (actie) {
      if (!actie || !Object.prototype.hasOwnProperty.call(bediening, actie.id) ||
          gezien.has(actie.id) || typeof actie.wat !== 'string') return;
      gezien.add(actie.id);
      var knop = document.createElement('button');
      knop.type = 'button'; knop.className = 'knop'; knop.textContent = actie.wat;
      knop.dataset.werkcommando = actie.id;
      knop.addEventListener('click', function () {
        if (n !== ronde || sessie !== K.sessieVersie() || !actueel() || !knop.isConnected) return;
        if (actie.id === 'regel.zet') {
          var tab = document.querySelector('[data-wk="settings"]');
          var open = document.querySelector('#wkRegels [data-regels-open]');
          if (tab && open) { tab.click(); open.focus(); }
        } else if (window.RTGWerkCommandVoorbereiden) {
          window.RTGWerkCommandVoorbereiden(bediening[actie.id]);
        }
      });
      root.appendChild(knop);
    });
    if (!gezien.size) root.textContent = 'Geen uitvoerbare commando’s binnen uw huidige toegang.';
  } };
})();
