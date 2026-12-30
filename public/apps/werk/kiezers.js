/* RTG Werk OS (scherm): een keuzelijst met namen in plaats van een veld voor een id.

   De keuzes komen van EEN route, /api/bedrijf/keuzes, die het objectregister van de
   werkruimte leest: wie een module niet mag openen, krijgt die soort niet. Dan wordt het
   veld weer een gewoon invoerveld; de handeling zelf blijft van de server.

   "@type" is een lijst die een ander veld volgt: eerst de soort, dan welke. "raakt@besluitId"
   volgt ook, maar vraagt wat er aan DAT besluit hangt: een koppeling staat niet in het register. */
(function () {
  'use strict';
  var K = window.RTGWerk;

  function veld(id, v) {
    return '<span class="ds-werkos-kies"><select class="veld" id="' + id + '" data-kies="' + K.esc(v[2].slice(5)) + '" aria-label="' + K.esc(v[1]) + '">' +
      '<option value="">' + K.esc(v[1]) + ': laden…</option></select></span>';
  }
  function optie(waarde, tekst) { return '<option value="' + K.esc(waarde) + '">' + K.esc(tekst) + '</option>'; }

  function invoer(s) {
    var i = document.createElement('input');
    i.className = 'veld'; i.id = s.id; i.maxLength = 200;
    i.placeholder = s.getAttribute('aria-label') + ' (nummer)';
    i.setAttribute('aria-label', i.placeholder);
    s.replaceWith(i);
  }
  function teken(s, r) {
    var naam = s.getAttribute('aria-label'), rijen = r.body.keuzes;
    if (r.body.waarom) { s.innerHTML = optie('', r.body.waarom); return; }
    if (!rijen) return invoer(s);
    s.innerHTML = optie('', rijen.length ? naam : naam + ': nog niets vastgelegd') +
      rijen.map(function (x) { return optie(x.id, x.titel + (x.sub ? ' · ' + x.sub : '')); }).join('') +
      (r.body.meer ? '<option disabled>' + r.body.meer + ' oudere staan hier niet bij</option>' : '');
  }

  /* Wat niet in het register staat, zoals een les of een doorgevoerde wijziging (./leren.js). */
  var eigen = {};

  /* Per soort een vraag, ook als twee formulieren dezelfde lijst tonen. */
  function vul(wortel, actueel) {
    var bron = {};
    function koppelingen(id) {
      if (!id) return Promise.resolve({ body: { keuzes: [] } });
      return K.api('/api/bedrijf/besluit/geheugen', { besluitId: id }).then(function (r) {
        return { body: { keuzes: (r.body.raakt || []).filter(function (x) { return !x.terug; }).map(function (x) {
          return { id: x.koppelId, titel: x.titelNu || x.titelToen, sub: x.type };
        }) } };
      });
    }
    function haal(type) {
      if (type.indexOf('raakt@') === 0) return koppelingen(type.slice(6));
      if (eigen[type]) return eigen[type]();
      return bron[type] || (bron[type] = K.api('/api/bedrijf/keuzes', { type: type }));
    }
    function laad(s, type) {
      s.dataset.type = type;
      haal(type).then(function (r) {
        if (actueel() && s.isConnected && s.dataset.type === type) teken(s, r);
      }, function () { if (actueel() && s.isConnected) invoer(s); });
    }
    Array.prototype.forEach.call(wortel.querySelectorAll('[data-kies]'), function (s) {
      var type = s.dataset.kies;
      var deel = type.split('@'), voor = deel[0] ? deel[0] + '@' : '';
      if (deel.length < 2) return laad(s, type);
      // "@type": deze lijst volgt het veld ernaast.
      var baas = document.getElementById(s.id.replace(/_[^_]+$/, '_' + deel[1]));
      baas.addEventListener('change', function () { laad(s, voor + baas.value); });
      laad(s, voor + baas.value);
    });
  }
  window.RTGWerkKiezers = { veld: veld, vul: vul, eigen: eigen };
})();
