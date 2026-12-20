(function () {
  'use strict';
  var K = window.RTGWerk, C = window.RTGWerkModuleContext;
  if (!K || !C) return;
  var esc = K.esc;
  function rij(u) {
    return (u.contractId ? '<p>Contract: ' + esc(u.contractId) + '</p>' : '') + '<p>Factuur: ' + esc(u.factuur || 'niet ingevuld') + ' · IBAN: ' + esc(u.iban || 'niet ingevuld') + '</p>' +
      '<button class="knop" type="button" data-uitgave-beoordeling="' + esc(u.id) + '">Goedkeuringen bekijken</button><div data-uitgave-dossier></div>';
  }
  function bind(root) {
    var geldig = C.binding();
    root.querySelectorAll('[data-uitgave-beoordeling]').forEach(function (b) {
      var vak = b.nextElementSibling;
      b.addEventListener('click', function () {
        b.disabled = true;
        C.api('/uitgave/beoordeling', { id: b.dataset.uitgaveBeoordeling }).then(function (r) {
          if (!geldig() || !b.isConnected) return;
          if (r.body.error) { vak.textContent = r.body.error; return; }
          toon(vak, r.body, geldig);
        }).catch(function () { if (geldig() && b.isConnected) vak.textContent = 'De goedkeuringen zijn niet geladen. Probeer opnieuw.'; })
          .finally(function () { if (b.isConnected) b.disabled = false; });
      });
    });
  }
  function toon(vak, d, geldig) {
    var u = d.uitgave, keuzes = d.goedkeuringen.filter(function (k) { return k.magIntrekken; });
    vak.innerHTML = '<p><b>' + esc(u.stand) + '</b> · EUR ' + esc(u.bedrag) + '</p>' +
      '<ul>' + d.goedkeuringen.map(function (k) { return '<li>' + esc(k.naam) + ' · ' + esc(k.recht) + ' · ' +
        esc(k.onbruikbaar || 'Telt mee') + (k.ingetrokken ? ' · ingetrokken door ' + esc(k.ingetrokken.naam) + ' op ' + esc(k.ingetrokken.at) : '') + '</li>'; }).join('') + '</ul>' +
      (keuzes.length ? '<form data-uitgave-intrekken><div class="ds-on-velden"><label>Goedkeuring<select class="veld" name="goedkeuringId">' +
        keuzes.map(function (k) { return '<option value="' + esc(k.id) + '">' + esc(k.naam + ' · ' + k.recht) + '</option>'; }).join('') +
        '</select></label><label>Reden voor intrekking<textarea class="veld" name="reden" required maxlength="500"></textarea></label>' +
        '<label><input type="checkbox" name="akkoord" required> Ik trek deze goedkeuring in; de uitgave moet opnieuw worden beoordeeld.</label>' +
        '</div><button class="knop" type="submit">Goedkeuring intrekken</button><p role="status" data-uitgave-melding></p></form>' :
        '<p>Geen goedkeuring die u hier kunt intrekken.</p>') +
      '<p>Intrekken verwijdert de uitgave niet en draait geen betaling terug. Vernieuw het dossier als gegevens gewijzigd zijn.</p>';
    var form = vak.querySelector('form'); if (!form) return;
    var idem = null;
    form.addEventListener('input', function () { idem = null; });
    form.addEventListener('submit', function (e) {
      e.preventDefault(); if (!geldig() || !form.isConnected) return;
      var knop = form.querySelector('button'), melding = form.querySelector('[data-uitgave-melding]');
      if (knop.disabled || !form.reportValidity()) return;
      idem = idem || crypto.randomUUID(); knop.disabled = true;
      C.api('/uitgave/goedkeuring/intrekken', { id: u.id, versie: d.versie, goedkeuringId: form.elements.goedkeuringId.value,
        reden: form.elements.reden.value, akkoord: form.elements.akkoord.checked, idem: idem }).then(function (r) {
        if (!geldig() || !form.isConnected) return;
        if (r.body.error) { melding.textContent = r.body.error; return; }
        toon(vak, r.body, geldig); K.meld('Goedkeuring ingetrokken. De betaalvoorwaarden worden opnieuw gecontroleerd.');
      }).catch(function () { if (geldig() && form.isConnected) melding.textContent = 'Geen bevestiging ontvangen. Herhaal met dezelfde invoer of vernieuw het dossier.'; })
        .finally(function () { if (form.isConnected) knop.disabled = false; });
    });
  }
  window.RTGUitgaveBeoordeling = { rij: rij, bind: bind };
})();
