/* RTG Werk OS (scherm): hoe hangt deze organisatie samen. De kaart is GEMETEN uit de gegevens
   en alleen van soorten waar dit lid bij mag; "te weinig om te meten" is geen "los". */
(function () {
  'use strict';
  var K = window.RTGWerk, C = window.RTGWerkModuleContext, M = window.RTGWerkModules, esc = K.esc;
  function $(id) { return document.getElementById(id); }
  function laad() {
    C.api('/api/bedrijf/samenhang', {}).then(function (r) {
      var d = r.body || {};
      if (!d.vorm) { $('mLijst').textContent = d.error || 'De samenhang kon niet worden geladen.'; return; }
      var naam = {}, klein = d.nietGemeten || [];
      d.vorm.knopen.forEach(function (k) { naam[k.type] = k.meervoud; });
      K.lijst($('mLijst'), d.vorm.knopen.filter(function (k) { return k.aantal; }).map(function (k) {
        var naar = d.vorm.randen.filter(function (x) { return x.van === k.type; }).map(function (x) { return naam[x.naar] || x.naar; });
        naar = naar.filter(function (x, i) { return naar.indexOf(x) === i; });
        return K.rij('<b>' + esc(k.meervoud) + '</b> <span class="tag">' + esc(k.aantal) + '</span>',
          naar.length ? 'verwijst naar ' + esc(naar.join(', ')) : klein.indexOf(k.type) >= 0 ? 'te weinig om te meten' : 'geen verwijzingen gevonden');
      }), 'Er is nog niets vastgelegd dat u mag zien.');
      K.lijst($('mExtra'), ((d.kwaliteit || {}).bevindingen || []).slice(0, 12).map(function (b) {
        return K.rij('<b>' + esc(b.label) + '</b> ' + esc(b.wat) + ' <span class="tag laat">' + esc(b.aantal) + '</span>', esc(b.uitleg));
      }), 'Geen gebroken verwijzingen gevonden.');
      $('mLet').textContent = d.let || '';
    });
  }
  M.MODULES.samenhang = { titel: 'Samenhang en geschiedenis', laad: laad };
})();
