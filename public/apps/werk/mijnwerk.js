/* RTG Werk OS (scherm): waar was ik gebleven. Alleen het eigen werk van wie er kijkt; de route
   kent geen veld voor een ander. Met de beheersleutel is er geen "ik", en blijft de kaart weg. */
(function () {
  'use strict';
  var K = window.RTGWerk;
  function $(id) { return document.getElementById(id); }
  function rij(type, x, sub) {
    var t = K.esc(x.titel || x.naam || x.onderwerp);
    return K.rij(type === 'ticket' ? t : '<a href="#dossier=' + type + ':' + K.esc(encodeURIComponent(x.id)) + '">' + t + '</a>', K.esc(sub));
  }
  K.bijSessiewissel(function () { $('wMijnKaart').hidden = true; $('wMijn').textContent = ''; });
  function laad(actueel) {
    if ((K.sessie() || {}).beheerToken) return;
    K.api('/api/bedrijf/mijnwerk', {}).then(function (r) {
      var o = r.body && r.body.openstaand;
      if (!o || !actueel()) return;
      var gedaan = (r.body.laatstGedaan || []).slice(0, 3);
      $('wMijnKaart').hidden = false;
      $('wMijn').innerHTML = (o.taken.map(function (x) { return rij('taak', x, x.teLaat ? 'te laat, ' + x.deadline : x.deadline || 'taak'); })
        .concat(o.tickets.map(function (x) { return rij('ticket', x, 'ticket · ' + x.prioriteit); }))
        .concat(o.projecten.map(function (x) { return rij('project', x, 'uw project'); }))
        .concat(o.kansen.map(function (x) { return rij('kans', x, x.klant + ' · ' + x.fase); }))
        .join('') || '<p class="stil">Er staat niets open op uw naam.</p>') +
        (gedaan.length ? '<details><summary>Wat u het laatst deed</summary>' + gedaan.map(function (x) {
          return K.rij(K.esc(String(x.wat).replace(/-/g, ' ')), K.esc(String(x.at).slice(0, 10)));
        }).join('') + '</details>' : '') +
        (r.body.gevonden && r.body.gevonden.opNaam ? '<p class="stil">' + K.esc(r.body.gevonden.let) + '</p>' : '');
    }).catch(function () {});
  }
  window.RTGWerkMijn = { laad: laad };
})();
