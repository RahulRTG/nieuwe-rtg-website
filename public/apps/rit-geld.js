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
    var b = r.betaling || {}, k = r.ritkosten || {};
    if (b.terug) return eur(b.terug.centen) + ' is terugbetaald op uw RTG-saldo.';
    if (b.weg === 'rtg-pay') return 'Betaald met RTG Pay. Uw factuur staat bij RTG Pay.';
    if (b.weg === 'buiten-rtg') return 'De vervoerder meldt dat u buiten RTG om heeft betaald.';
    if (b.weg === 'no-show') return k.centen ? 'De rit is gesloten.' : 'De rit is gesloten. Er is niets afgeschreven.';
    if (b.opRekening) return 'Uw werkgever betaalt deze rit.';
    if (b.viaRitten) return 'U betaalt deze rit bij uw ritten in de app.';
    return b.openCenten ? 'Uw rit kost ' + eur(b.openCenten) + '.' : '';
  }

  /* Kosten van te laat annuleren of niet komen opdagen: wat is er afgesproken, en hoe
     staat het ervoor. Bedrag en zin komen van de server (kern/mobiliteit/ritkosten.js). */
  function kosten(k, weg) {
    if (!k) return '';
    var wat = eur(k.centen) + (k.soort === 'noshow' ? ' omdat u er niet was' : ' voor te laat annuleren');
    return !k.stand ? (weg ? '' : k.voorwaarden || '') : { open: 'U betaalt nog ' + wat + '.', betaald: 'U betaalde ' + wat + '.', rekening: wat + '; dit staat op rekening van uw werkgever.',
      terug: wat + ' is terugbetaald op uw RTG-saldo.', vervallen: 'De vervoerder rekent u de kosten niet aan.', verlopen: 'RTG vraagt niet meer om ' + wat + '.' }[k.stand] || '';
  }

  function voegToe(c, r) {
    var kaart = c.$('[data-ritinhoud]'); if (!kaart || !r) return;
    var b = r.betaling || {}, weg = r.status === 'geannuleerd' || !!r.verlopen, k = r.ritkosten || null, nu = (k && k.annulerenNu) || 0;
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
    if (kosten(k, weg)) regels.push(kosten(k, weg));
    if (k && k.openCenten) knoppen = '<button class="ds-knop ds-knop--primair" type="button" data-betaal-kosten data-ds-actie="Betaal de kosten">Betaal ' + c.esc(eur(k.openCenten)) + ' met RTG Pay</button>' + knoppen.replace('ds-knop--primair', 'ds-knop--stil');
    if (k && k.klacht && k.centen) knoppen += '<a class="ds-knop ds-knop--stil" data-kosten-klacht href="' + c.esc(k.klacht) + '">Klopt dit niet? Dien een klacht in</a>';
    if (!regels.length && !knoppen) return;
    kaart.insertAdjacentHTML('beforeend', '<section class="ds-taak__kop" data-ritgeld aria-label="Betalen en annuleren">' +
      regels.map(function (t) { return '<p class="ds-detail__status">' + c.esc(t) + '</p>'; }).join('') +
      '<div class="ds-velden">' + knoppen + '</div><div data-zeker hidden><p class="ds-meta" data-zeker-tekst>' +
      c.esc(nu ? 'De gratis tijd is voorbij. Annuleren kost nu ' + eur(nu) + (b.opRekening ? '; dat komt op de rekening van uw werkgever.' : '. U betaalt met RTG Pay.') : b.viaRitten ? 'De chauffeur krijgt bericht.' : 'U betaalt niets.') +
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
    op('[data-betaal-kosten]', function (kn) { doe(kn, '/api/mob/ritkosten/betaal', { ref: r.ref, centen: k.openCenten }, function () { return 'Betaald. Dank u.'; }); });
    op('[data-annuleer-ja]', function (kn) {
      kn.disabled = true;
      c.api('/api/mob/annuleer', { ref: r.ref, centen: nu }).then(function (d) { c.meld(d.kostenUitleg || 'Uw rit is geannuleerd.'); return c.ververs(); }).catch(function (e) {
        var d = e.data || {}; kn.disabled = false;
        // de gratis tijd ging net voorbij: eerst het bedrag, en dan nog een keer vragen
        if (d.code === 'BEVESTIG_RITKOSTEN') { nu = d.centen; blok.querySelector('[data-zeker-tekst]').textContent = e.message; } else c.meld(e.message);
      });
    });
  }
  w.RTGRitGeld = { voegToe: voegToe, stand: stand, naam: function (s) { return NAAM[s] || s || 'Onbekend'; } };
})(window);
