/* RTG Dispatch: WAT TE LAAT ANNULEREN OF NIET KOMEN OPDAGEN KOST. De leiding stelt het in,
   de reiziger ziet het voor hij boekt, en hier staat bij welke ritten er een bedrag geldt.
   Wat er mag beslist de server (server/kern/mobiliteit/ritkosten.js). */
(function (w) {
  'use strict';
  var STAND = { open: 'de reiziger moet nog betalen', betaald: 'betaald', rekening: 'komt op de maandfactuur', terug: 'terugbetaald', vervallen: 'vervallen', verlopen: 'niet betaald; RTG vraagt er niet meer om' };
  w.RTGDispatchKosten = function (h) {
    var c = h.c, bekend = false;
    var euro = function (centen) { return centen ? (centen / 100).toFixed(2).replace('.', ',') : ''; };
    function vul(b) {
      c.$('#kostenLeest').textContent = b.aan ? 'Zo leest de reiziger het: ' + b.leest : 'U rekent nu niets voor te laat annuleren of niet komen opdagen.';
      c.$('#kostenLet').textContent = b.let;
      if (bekend) return;   // niet over wat u net typt
      bekend = true;
      c.$('#kostenAnnuleer').value = euro(b.instelling.annuleerCenten); c.$('#kostenNoshow').value = euro(b.instelling.noshowCenten); c.$('#kostenTermijn').value = b.instelling.termijnMin;
    }
    c.$('#kostenForm').addEventListener('submit', function (e) {
      e.preventDefault();
      h.doe(c.$('#kostenBewaar'), function () { return c.api('ritkosten', { zet: true, annuleren: c.$('#kostenAnnuleer').value, noshow: c.$('#kostenNoshow').value, termijnMin: Number(c.$('#kostenTermijn').value) || 0 }); },
        function (b) { c.$('#kostenBewaar').disabled = false; bekend = false; vul(b); return 'Bewaard. Dit geldt voor ritten die hierna worden geboekt.'; });
    });
    return async function (lopend, ritten) {
      /* Staat de chauffeur voor en komt er niemand? De server zegt tot hoe laat u wacht. */
      (lopend || []).filter(function (o) { return o.status === 'aangekomen' && !(o.betaling || {}).viaRitten; }).forEach(function (o) {
        var li = c.maak('li', 'ds-paneel'), k = h.knop('Reiziger kwam niet', true); k.dataset.noshow = o.ref;
        k.addEventListener('click', function () { h.doe(k, function () { return c.api('/api/staff/mob/status', { ref: o.ref, status: 'no-show' }); }, function () { return 'Vastgelegd. De reiziger heeft bericht.'; }); });
        li.appendChild(k); c.$('#lijstLopend').appendChild(li);
      });
      var r = await c.api('ritkosten'), vak = c.$('#vakKosten');
      vak.hidden = r.status !== 200; if (vak.hidden) return;
      vul(r.body);
      var lijst = c.$('#lijstKosten'); c.leeg(lijst);
      ritten.map(function (o) { return { ref: o.ref, van: o.van.label, naar: o.naar.label, soort: o.ritkosten.soort, centen: o.ritkosten.centen, stand: o.ritkosten.stand }; })
        .concat(r.body.ingehouden || []).forEach(function (o) {
          var d = c.rij('rit', o.van + ' → ' + o.naar, o.ref + ' · ' + (o.soort === 'noshow' ? 'niet gekomen' : 'te laat geannuleerd') + ' · ' + STAND[o.stand], c.maak('span', 'ds-lijst__tijd', c.eur(o.centen)));
          d.dataset.kosten = o.ref; lijst.appendChild(d);
          if (o.stand !== 'open' && o.stand !== 'betaald') return;
          lijst.appendChild(h.metReden(o.stand === 'betaald' ? 'Geef dit bedrag terug' : 'Laat dit bedrag vallen', 'Waarom? De reiziger leest dit.', 'ritkosten/vervalt', o.ref,
            function (b) { return b.centen ? c.eur(b.centen) + ' is terugbetaald.' : 'Vervallen. De reiziger heeft bericht.'; }));
        });
    };
  };
})(window);
