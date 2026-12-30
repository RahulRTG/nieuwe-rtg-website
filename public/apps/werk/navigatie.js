/* Eén schermkeuze voor werkbank, bovenbalk en toegankelijke status.
   Dit opent bestaande schermen; rechten en uitvoering blijven bij hun eigenaar. */
(function () {
  'use strict';
  var K = window.RTGWerk, context = 'projecten';
  function $(id) { return document.getElementById(id); }
  function naam(id) {
    if (id === 'people') return 'Personeel';
    if (id === 'settings') return 'Instellingen';
    if (id === 'dossier') return 'Dossier';
    var optie = Array.from($('mKeuze').options).find(function (o) { return o.value === id; });
    return optie ? optie.textContent : 'Werkoverzicht';
  }
  function markeer(id) {
    if (id !== 'start') context = id;
    document.querySelectorAll('[data-wk]').forEach(function (b) {
      var gekozen = b.dataset.wk === id;
      b.classList.toggle('actief', gekozen);
      if (gekozen) b.setAttribute('aria-current', 'page');
      else b.removeAttribute('aria-current');
    });
    [['wkDagTab', id === 'start'], ['wkContextTab', id !== 'start']].forEach(function (paar) {
      $(paar[0]).classList.toggle('actief', paar[1]);
      $(paar[0]).setAttribute('aria-pressed', String(paar[1]));
    });
    $('wkContextTab').textContent = naam(context);
    $('tabStart').setAttribute('aria-selected', String(id === 'start'));
    $('tabModules').setAttribute('aria-selected', String(!['start', 'people', 'settings'].includes(id)));
  }
  function heropen() {
    if (!K.poort()) return;
    if (context === 'dossier' && window.RTGWerkObject) return window.RTGWerkObject.laad();
    var knop = Array.from(document.querySelectorAll('[data-wk]')).find(function (b) { return b.dataset.wk === context; });
    if (knop) return knop.click();
    $('mKeuze').value = context;
    $('tabModules').click();
  }
  K.bijSessiewissel(function () { context = 'projecten'; markeer('start'); });
  window.RTGWerkNavigatie = { markeer: markeer, heropen: heropen };
  markeer('start');
})();
