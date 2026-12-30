/* BETALEN, ANNULEREN EN OPNIEUW AANVRAGEN: onder de chauffeurskaart (rit-momenten.js).

   Een gereden rit betaalt u hier met RTG Pay; het bedrag staat op de knop en gaat
   mee naar de server (server/kern/mobiliteit/ritgeld.js), die weigert als het niet
   klopt. Is er buiten RTG om betaald, dan staat dat er zo. Een rit die niet doorging
   zegt waarom, en waar u verder gaat. */
(function (w) {
  'use strict';
  var STOPBAAR = ['aangevraagd', 'geprijsd', 'aangeboden', 'geaccepteerd', 'onderweg', 'aangekomen', 'incident', 'vervangend-voertuig'];
  var NAAM = {aangevraagd: 'Aangevraagd', geprijsd: 'Aangevraagd', aangeboden: 'Aangevraagd', 'vervangend-voertuig': 'Vervangend voertuig volgt', 'no-show': 'U was er niet', geaccepteerd: 'Bevestigd', onderweg: 'Onderweg naar u', aangekomen: 'Aangekomen', ingestapt: 'Ingestapt', rijdt: 'Samen onderweg', voltooid: 'Aangekomen', afgerekend: 'Afgerond', geannuleerd: 'Geannuleerd'};
  var eur = function (c) { return new Intl.NumberFormat(document.documentElement.lang || 'nl', { style: 'currency', currency: 'EUR' }).format((Number(c) || 0) / 100); };

  // wat er over het geld te zeggen is, in een zin
  function stand(r) {
    var b = r.betaling || {};
    if (b.terug) return eur(b.terug.centen) + ' is terugbetaald op uw RTG-saldo.';
    if (b.weg === 'rtg-pay') return 'Betaald met RTG Pay. Uw factuur staat bij RTG Pay.';
    if (b.weg === 'buiten-rtg') return 'De vervoerder meldt dat u buiten RTG om heeft betaald.';
    if (b.weg === 'no-show') return 'De rit is gesloten. Er is niets afgeschreven.';
    if (b.opRekening) return 'Uw werkgever betaalt deze rit.';
    if (b.viaRitten) return 'U betaalt deze rit bij uw ritten in de app.';
    return b.openCenten ? 'Uw rit kost ' + eur(b.openCenten) + '.' : '';
  }

  function voegToe(c, r) {
    var kaart = c.$('[data-ritinhoud]'); if (!kaart || !r) return;
    var b = r.betaling || {}, weg = r.status === 'geannuleerd' || !!r.verlopen;
    var regels = [], knoppen = '';
    if (weg) {
      regels.push(r.verlopen === 'geen-akkoord' ? 'Uw rit is niet op tijd goedgekeurd.'
        : r.verlopen ? 'Wij vonden geen chauffeur. U betaalt niets.' : 'Deze rit is geannuleerd.');
      knoppen = '<button class="ds-knop ds-knop--primair" type="button" data-opnieuw-vragen data-ds-actie="Vraag opnieuw aan">Vraag opnieuw aan</button>';
    } else {
      if (stand(r)) regels.push(stand(r));
      if (b.openCenten) knoppen += '<button class="ds-knop ds-knop--primair" type="button" data-betaal data-ds-actie="Betaal de rit">Betaal ' + c.esc(eur(b.openCenten)) + ' met RTG Pay</button>';
      if (STOPBAAR.indexOf(r.status) >= 0) knoppen += '<button class="ds-knop ds-knop--stil" type="button" data-annuleer>Rit annuleren</button>';
    }
    if (!regels.length && !knoppen) return;
    kaart.insertAdjacentHTML('beforeend', '<section class="ds-taak__kop" data-ritgeld aria-label="Betalen en annuleren">' +
      regels.map(function (t) { return '<p class="ds-detail__status">' + c.esc(t) + '</p>'; }).join('') +
      '<div class="ds-velden">' + knoppen + '</div><div data-zeker hidden><p class="ds-meta">' +
      (r.chauffeur || r.voertuig ? 'De chauffeur krijgt bericht. RTG schrijft u niets af; de vervoerder kan kosten zelf met u verrekenen.' : 'U betaalt niets.') +
      '</p><div class="ds-velden"><button class="ds-knop ds-knop--primair" type="button" data-annuleer-ja>Ja, annuleer deze rit</button><button class="ds-knop ds-knop--stil" type="button" data-annuleer-nee>Nee, laat staan</button></div></div></section>');
    var blok = kaart.querySelector('[data-ritgeld]'), op = function (s, f) { var k = blok.querySelector(s); if (k) k.addEventListener('click', function () { f(k); }); };
    var doe = function (k, pad, body, klaar) {
      k.disabled = true;
      c.api(pad, body).then(function (d) { c.meld(klaar(d)); return c.ververs(); }).catch(function (e) { k.disabled = false; c.meld(e.message); });
    };
    op('[data-opnieuw-vragen]', function () { c.zetTab('aanvragen', true); });
    op('[data-betaal]', function (k) { doe(k, '/api/mob/betaal', { ref: r.ref, centen: b.openCenten }, function () { return 'Betaald. Dank u.'; }); });
    op('[data-annuleer]', function () { blok.querySelector('[data-zeker]').hidden = false; blok.querySelector('[data-annuleer-ja]').focus(); });
    op('[data-annuleer-nee]', function () { blok.querySelector('[data-zeker]').hidden = true; });
    op('[data-annuleer-ja]', function (k) { doe(k, '/api/mob/annuleer', { ref: r.ref }, function (d) { return d.kostenUitleg || 'Uw rit is geannuleerd.'; }); });
  }
  w.RTGRitGeld = { voegToe: voegToe, stand: stand, naam: function (s) { return NAAM[s] || s || 'Onbekend'; } };
})(window);
