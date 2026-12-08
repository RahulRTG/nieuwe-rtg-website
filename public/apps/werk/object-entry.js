/* Een domeinverwijzing is navigatie, geen toegang. De bestaande dossierroute
   leest bij ieder openen opnieuw het werkregister met de actuele rechten. */
(function () {
  'use strict';
  var K = window.RTGWerk, C = window.RTGWerkModuleContext;
  var inhoud = document.getElementById('inhoud'), geopend = '', binding = null;
  function $(id) { return document.getElementById(id); }
  function doel() {
    var match = /^#dossier=(taak|project|kans|kennis):(.+)$/.exec(location.hash);
    if (!match) return null;
    try {
      var id = decodeURIComponent(match[2]);
      if (!id || id.length > 64 || /[\x00-\x1f\x7f]/.test(id)) return null;
      return { type: match[1], id: id };
    } catch (_) { return null; }
  }
  function actief() { return !!(binding && binding() && !$('vModules').hidden && doel()); }
  function laad(force) {
    var d = doel();
    if (!d || !K.sessie() || K.wisselNodig() || (inhoud && inhoud.hidden)) return;
    var sleutel = K.sessieVersie() + '|' + location.hash;
    if (!force && sleutel === geopend) return;
    geopend = sleutel;
    C.begin(); binding = C.binding();
    var geldig = binding, hash = location.hash;
    ['vStart', 'vPeople', 'vStatus'].forEach(function (id) { if ($(id)) $(id).hidden = true; });
    $('vModules').hidden = false;
    $('tabStart').setAttribute('aria-selected', 'false');
    $('tabModules').setAttribute('aria-selected', 'true');
    $('mZoekRij').hidden = true;
    $('mTitel').textContent = 'Dossier laden…';
    var ververs = document.createElement('button');
    ververs.type = 'button'; ververs.className = 'knop'; ververs.textContent = 'Dossier verversen';
    ververs.addEventListener('click', function () { if (geldig()) laad(true); });
    $('mActie').appendChild(ververs);
    K.api('/dossier', d).then(function (r) {
      if (!geldig() || hash !== location.hash || !r.isActueel()) return;
      var b = r.body || {};
      if (r.status !== 200 || !b.object) {
        $('mTitel').textContent = 'Dossier niet beschikbaar';
        $('mLet').textContent = b.error || 'Dit dossier kon niet worden geopend.';
        return;
      }
      $('mTitel').textContent = b.object.titel || 'Dossier';
      K.lijst($('mLijst'), (b.feiten || []).map(function (f) {
        return K.rij(K.esc(f.veld), K.esc(f.waarde));
      }), 'Geen aanvullende feiten.');
      K.lijst($('mExtra'), (b.tijdlijn || []).map(function (t) {
        return K.rij(K.esc(t.wat), K.esc(t.at) + (t.door ? ' · ' + K.esc(t.door) : ''));
      }), 'Geen tijdlijn vastgelegd.');
      $('mLet').textContent = b.let || '';
      $('mTitel').setAttribute('tabindex', '-1'); $('mTitel').focus();
    }).catch(function () {
      if (!geldig() || hash !== location.hash) return;
      $('mTitel').textContent = 'Dossier niet beschikbaar';
      $('mLet').textContent = 'Het dossier kon niet worden geladen. Probeer opnieuw.';
    });
  }
  K.bijSessiewissel(function () { geopend = ''; binding = null; });
  window.addEventListener('hashchange', function () {
    if (binding && binding()) C.begin();
    binding = null; geopend = ''; laad(false);
  });
  if (inhoud && window.MutationObserver) new MutationObserver(function () { laad(false); })
    .observe(inhoud, { attributes: true, attributeFilter: ['hidden'] });
  window.RTGWerkObject = { actief: actief, laad: function () { laad(true); } };
  laad(false);
}());
