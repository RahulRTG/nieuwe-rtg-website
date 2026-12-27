/* RTG Horeca (scherm): bereidingsstappen per gerecht vastleggen.

   Het keukenbord toonde de stappen, maar vastleggen kon nergens: de route
   /keuken/stappen had geen scherm. Een eigen bestand omdat expeditie.js over
   zijn leesgrens ging; aangeroepen vanuit dat scherm met zijn eigen K, $ en
   laad, zodat er geen tweede ingang op de keuken-API ontstaat. */
(function () {
  'use strict';
  function bind(K, $, laad) {
    /* Een regel als "grill 8 aanbraden; warm 4 saus". */
    var stapTekst = function (lijst) {
      return (lijst || []).map(function (x) { return x.station + ' ' + x.minuten + (x.wat ? ' ' + x.wat : ''); }).join('; ');
    };
    var stapLees = function (tekst) {
      return String(tekst || '').split(';').map(function (deel) {
        var m = deel.trim().match(/^(\S+)\s+(\d+)\s*(.*)$/);
        return m ? { station: m[1], minuten: Number(m[2]), wat: m[3] } : null;
      }).filter(Boolean);
    };
    $('eStapToon').addEventListener('click', function () {
      var naam = $('eStapGerecht').value.trim();
      if (!naam) return K.meld('Welk gerecht?');
      K.api('/keuken/stappen', { naam: naam }).then(function (r) {
        if (r.body.error) return K.meld(r.body.error);
        $('eStapLijst').value = stapTekst(r.body.stappen);
        K.meld(r.body.stappen ? 'Dit staat er nu voor ' + naam + '.' : 'Voor ' + naam + ' staan nog geen stappen.');
      });
    });
    var stapZet = function (lijst, woord) {
      var naam = $('eStapGerecht').value.trim();
      if (!naam) return K.meld('Welk gerecht?');
      K.api('/keuken/stappen', { naam: naam, stappen: lijst }).then(function (r) {
        if (r.body.error) return K.meld(r.body.error);
        if (!lijst.length) $('eStapLijst').value = '';
        K.meld(woord(naam, r.body));
        laad();
      });
    };
    $('eStapZet').addEventListener('click', function () {
      var lijst = stapLees($('eStapLijst').value);
      if (!lijst.length) return K.meld('Schrijf per stap: station, minuten en wat. Bijvoorbeeld: grill 8 aanbraden.');
      stapZet(lijst, function (naam, b) { return naam + ': ' + (b.stappen || []).length + ' stap(pen), samen ' + (b.minuten || 0) + ' minuten.'; });
    });
    $('eStapWis').addEventListener('click', function () {
      if (!window.confirm('De stappen van dit gerecht wissen? Het bord rekent dan weer met de vaste tijd.')) return;
      stapZet([], function (naam) { return 'De stappen van ' + naam + ' zijn gewist.'; });
    });
  }
  window.RTGHorecaStappen = { bind: bind };
})();
