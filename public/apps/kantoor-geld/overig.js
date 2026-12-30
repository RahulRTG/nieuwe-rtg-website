/* RTG GELDHERSTEL, de vier kleinere handelingen: een reis terugboeken, de
   servicekosten innen, een mislukte bankbetaling melden en de terugstortstand.
   Daaronder een telling zonder knop: oude terugbetalingen zonder creditnota. */
(function (w, d) {
  'use strict';
  var K = w.RTGKantoorScherm, $ = K.$, stand = '', gezien = false;

  K.formulier('reisForm', 'reisUit', function (v, f) {
    return K.api('/api/office/reisbureau/terugboeking', { ref: v.ref, reden: v.reden }).then(function (r) {
      f.reset();
      return 'Teruggave ' + r.recht + ' van ' + K.euro(r.centen) + ' staat klaar. Voer hem uit in de kamer Reisbureau.';
    });
  });

  K.formulier('kostenForm', 'kostenUit', function (v, f) {
    return K.metVinger('asset/fees', {}, 'asset/fees/opties', {}).then(function (r) {
      f.reset();
      if (!r.geind && !r.mislukt) return 'Er viel niets te innen: elk ticket heeft dit jaar al betaald.';
      return 'Geïnd bij ' + r.geind + (r.geind === 1 ? ' ticket' : ' tickets') + ', samen ' + K.euro(r.totaal * 100) + '.' +
        (r.mislukt ? ' Bij ' + r.mislukt + ' lukte het niet' + (r.reden ? ': ' + r.reden : '.') + ' Probeer het later opnieuw.' : '');
    });
  });

  K.formulier('misForm', 'misUit', function (v, f) {
    return K.api('/api/office/bank/mislukking', { sleutel: v.sleutel, reden: v.reden }).then(function (r) {
      f.reset();
      return (r.herhaald ? 'Deze betaling was al gemeld en telt niet nog eens. ' : 'Gemeld. ') +
        (r.nood ? 'RTG Rekening staat in de noodstand; betalingen lopen via de kaart. Herstellen doet u in de kamer RTG Rekening.'
          : 'De teller staat op ' + r.mislukt + ' van 3.');
    });
  });

  /* De stand volgt uit het geldmodel (server/kern/bankregie/geldmodel.js): dicht is
     model C, open is model A. Model B kiest de boardroom in de kamer RTG Rekening. */
  function toonStand(s) {
    stand = s; gezien = false;
    var open = s === 'open';
    $('stortStand').textContent = open ? 'Leden kunnen hun saldo nu terugstorten.' : 'Leden kunnen hun saldo nu niet terugstorten.';
    $('stortVraag').textContent = open ? 'Ik wil terugstorten voor alle leden dichtzetten' : 'Ik wil terugstorten voor alle leden openzetten; een partner met vergunning bewaart het geld';
    var k = $('stortKnop'), t = open ? 'Zet terugstorten dicht' : 'Zet terugstorten open';
    k.textContent = t + ' met passkey'; k.setAttribute('data-ds-actie', t);
  }
  K.formulier('stortForm', 'stortUit', function (v, f) {
    return K.metVinger('bank/terugstorting', { model: stand === 'open' ? 'gesloten' : 'partner', tegoedGezien: gezien }, 'boardroom/bevestig/opties').then(function (r) {
      f.reset(); toonStand(r.terugstorting); return r.uitleg;
    }, function (fout) {
      /* Leden hebben nog saldo: eerst het bedrag laten zien, dan pas opnieuw laten tekenen. */
      if (fout.code === 'tegoed-open' && fout.tegoed) {
        f.reset(); gezien = true;
        $('stortVraag').textContent = 'Ik zet terugstorten dicht en weet dat leden hun ' + K.euro(fout.tegoed.centen) + ' dan niet meer kunnen terugvragen';
      }
      throw fout;
    });
  });
  d.addEventListener('kantoorscherm:open', function () {
    K.api('/api/office/bank/bevoegdheid', {}).then(function (r) {
      var s = r.terugstorting && r.terugstorting.stand || r.terugstorting;
      if (s !== 'open' && s !== 'gesloten') throw new Error('De stand is nu niet te lezen.');
      toonStand(s); $('stortForm').hidden = false;
    }).catch(function (fout) { $('stortStand').textContent = fout.message; });
    K.api('/api/office/commercie/openstaand', {}).then(function (r) {
      var c = r.zonderCreditnota;
      if (!c || typeof c.aantal !== 'number') throw new Error('De telling is nu niet te lezen.');
      $('creditStand').textContent = !c.aantal ? 'Er zijn geen oude terugbetalingen zonder creditnota.'
        : (c.aantal === 1 ? 'Er is 1 oude terugbetaling' : 'Er zijn ' + c.aantal + ' oude terugbetalingen') + ' zonder creditnota, bij ' +
          c.zaken + (c.zaken === 1 ? ' zaak' : ' zaken') + ', samen ' + K.euro(c.centen) + '.';
    }).catch(function (fout) { $('creditStand').textContent = fout.message; });
  });
})(window, document);
