/* RTG Werk OS (scherm): het antwoord op een vraag die niets wijzigt. De server telt en
   zegt wat hij NIET kan zien; dat laatste staat er altijd bij. */
(function () {
  'use strict';
  var K = window.RTGWerk, esc = K.esc;
  function rijen(lijst, fn) { return (lijst || []).map(fn).join(''); }
  function zin(t) { return t ? '<p class="stil">' + esc(t) + '</p>' : ''; }
  function nietGemeten(lijst) {
    return lijst && lijst.length ? '<details><summary>Wat hier niet uit blijkt</summary>' +
      rijen(lijst, function (n) { return K.rij(esc(n.wat || n), esc(n.reden || '')); }) + '</details>' : '';
  }

  window.RTGWerkAntwoorden = {
    waarom: function (d) {
      return rijen(d.bevindingen, function (b) {
        return K.rij('<b>' + esc(b.wat) + '</b>', esc(b.aantal) + esc(b.eenheid || '') + ' · ' + esc(b.patroon || '')) +
          rijen(b.rijen, function (x) { return K.rij(esc(x.titel || x.naam), esc(x.deadline || x.datum || '')); });
      }) + rijen(d.genoteerdeRisicos, function (r) {
        return K.rij('Risico: ' + esc(r.wat), 'kans ' + esc(r.kans) + ' · ' + esc(r.eigenaar));
      }) + zin(d.bevindingen.length ? '' : 'Er is niets gevonden dat dit project ophoudt.') + nietGemeten(d.nietGemeten);
    },
    uitval: function (d) {
      function deel(naam, lijst, titel) {
        return lijst && lijst.length ? K.rij('<b>' + naam + '</b>', lijst.map(function (x) { return esc(x[titel]); }).join(', ')) : '';
      }
      return deel('Contracten', d.contracten, 'titel') + deel('Klanten', d.klanten, 'naam') + deel('Open tickets', d.tickets, 'onderwerp') +
        deel('Open kansen', d.kansen, 'titel') + deel('Besluiten', d.besluiten, 'titel') +
        (d.waardeCenten ? K.rij('<b>Waarde van de contracten</b>', K.euro(d.waardeCenten)) : '') + zin(d.let) + nietGemeten(d.nietGemeten);
    },
    zonderkoppeling: function (d) {
      return rijen(d.besluiten, function (b) { return K.rij(esc(b.titel), esc(b.soort) + ' · ' + esc(b.status)); }) +
        zin(d.aantal ? 'Van deze besluiten is niet vastgelegd waar ze over gaan. Koppel ze hierboven, maar alleen als u het zeker weet.'
          : 'Elk besluit is aan minstens een onderwerp gekoppeld.');
    }
  };
})();
