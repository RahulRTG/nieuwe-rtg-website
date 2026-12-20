(function () {
  'use strict';
  var K = window.RTGWerk, C = window.RTGWerkModuleContext;
  if (!K || !C) return;
  var esc = K.esc;
  function laad() {
    var geldig = C.binding(), lijst = document.getElementById('mLijst');
    C.api('/contracten', {}).then(function (r) {
      if (!geldig()) return;
      if (r.body.error) { K.meld(r.body.error); return; }
      K.lijst(lijst, (r.body.contracten || []).map(function (c) {
        return '<details class="kaart" data-contract="' + esc(c.id) + '"><summary>' + esc(c.titel) + ' · ' + esc(c.status) + '</summary>' +
          '<p>' + esc(c.wederpartij) + ' · ' + esc(c.stand) + (c.laatsteOpzegdag ? ' · laatste opzegdag ' + esc(c.laatsteOpzegdag) : '') + '</p>' +
          '<button class="knop" type="button" data-contract-open>Contractbeheer openen</button><div data-contract-beheer></div></details>';
      }), 'Nog geen contracten.');
      K.lijst(document.getElementById('mExtra'), (r.body.opzegdagVoorbij || []).map(function (c) {
        return K.rij('Opzegdag voorbij: ' + esc(c.titel), esc(c.laatsteOpzegdag));
      }), 'Geen contract waarvan de opzegdag voorbij is.');
      document.getElementById('mLet').textContent = r.body.let || '';
      lijst.querySelectorAll('[data-contract-open]').forEach(function (b) {
        b.addEventListener('click', function () {
          var kaart = b.closest('[data-contract]'), vak = kaart.querySelector('[data-contract-beheer]'); b.disabled = true;
          C.api('/contract/beheer/beeld', { contractId: kaart.dataset.contract }).then(function (r) {
            if (!geldig() || !b.isConnected) return;
            if (r.body.error) { vak.textContent = r.body.error; return; }
            toon(vak, r.body, geldig);
          }).catch(function () { if (geldig() && b.isConnected) vak.textContent = 'Contractbeheer kon niet worden geladen. Probeer opnieuw.'; })
            .finally(function () { if (b.isConnected) b.disabled = false; });
        });
      });
    });
  }
  function opties(rijen, waarde) { return rijen.map(function (r) { return '<option value="' + esc(r[0]) + '"' + (r[0] === waarde ? ' selected' : '') + '>' + esc(r[1]) + '</option>'; }).join(''); }
  function toon(vak, d, geldig) {
    var b = d.beheer, l = d.licentie, teLaat = d.klok.dagenTotOpzegdag < 0;
    vak.innerHTML = '<p>Eigenaar: ' + esc(d.eigenaar ? d.eigenaar.naam + (d.eigenaar.actief ? '' : ' (niet meer actief)') : 'nog niet toegewezen') + '</p>' +
      '<p>' + esc(d.klok.laatsteOpzegdag ? 'Laatste opzegdag: ' + d.klok.laatsteOpzegdag : 'Opzegdag niet vast te stellen uit de opgeslagen voorwaarden.') + '</p>' +
      (d.voorwaardenGewijzigd ? '<p role="status">De contractvoorwaarden zijn gewijzigd sinds de laatste beheerbeoordeling.</p>' : '') +
      (l ? '<p>Licentie ' + esc(l.product) + ': ' + esc(l.gekocht) + ' gekocht · ' + esc(l.toegewezen) + ' toegewezen · ' + esc(l.vrij) + ' vrij · ' +
        esc(l.teVeel) + ' te veel · ' + esc(l.vertrokkenToewijzingen) + ' bij niet-actieve leden. Jaarprijs volgens opgave: EUR ' + esc((l.kostenPerJaarCenten / 100).toFixed(2)) + '.</p>' :
        '<p>' + esc(d.licentieOntbreekt ? 'De gekoppelde licentie is niet meer beschikbaar.' : d.licentieInzage ? 'Geen licentie gekoppeld.' : 'Licentie-inzage vraagt IT-rechten.') + '</p>') +
      '<form data-contract-beheer-form><div class="ds-on-velden"><label>Contracteigenaar<select class="veld" name="eigenaarId" required>' + opties([['', 'Kies een eigenaar']].concat(d.eigenaren.map(function (x) { return [x.id, x.naam]; })), b.eigenaarId) + '</select></label>' +
      (d.licentieInzage ? '<label>Gekoppelde licentie<select class="veld" name="licentieProduct">' + opties([['', 'Geen licentie']].concat(d.licenties.map(function (x) { return [x, x]; })), b.licentieProduct || '') + '</select></label>' : '') +
      '<label>Beheerbesluit<select class="veld" name="besluit">' + opties([['onderzoeken', 'Onderzoeken'], ['behouden', 'Behouden'], ['opzegging-voorbereiden', 'Opzegging voorbereiden']], b.besluit || 'onderzoeken') + '</select></label>' +
      '<label>Onderbouwing<textarea class="veld" name="notitie" maxlength="1000" required>' + esc(b.notitie || '') + '</textarea></label>' +
      (teLaat ? '<label><input type="checkbox" name="termijnOverschredenAkkoord"> De opzegdag is verstreken; tijdige opzegging is niet aangetoond.</label>' : '') +
      '</div><button class="knop" type="submit">Contractbeheer opslaan</button><p role="status" data-contract-melding></p></form>' +
      '<p>' + esc(d.let) + ' Een beheerbesluit verandert de voorwaarden niet en verzendt geen opzegging.</p>' +
      '<details><summary>Beheerhistorie (' + d.historie.length + ')</summary>' + d.historie.map(function (h) { return '<p>' + esc(h.gecontroleerdOp) + ' · ' + esc(h.besluit) + ' · ' + esc(h.notitie) + '</p>'; }).join('') + '</details>' +
      (d.magUitgave ? '<details><summary>Uitgave bij dit contract indienen</summary><form data-contract-uitgave><div class="ds-on-velden">' +
        '<label>Omschrijving<input class="veld" name="omschrijving" maxlength="160" required></label><label>Factuurnummer<input class="veld" name="factuur" maxlength="40" required></label>' +
        '<label>Factuurbedrag in EUR<input class="veld" name="bedrag" type="number" min="0.01" step="0.01" required></label><label>IBAN op de factuur<input class="veld" name="iban" maxlength="40" required></label>' +
        '</div><button class="knop" type="submit">Uitgave indienen</button><p role="status" data-contract-melding></p></form></details>' : '');
    if (!d.magBeheren) vak.querySelectorAll('form input, form select, form textarea, form button').forEach(function (el) { el.disabled = true; });
    verbind(vak.querySelector('[data-contract-beheer-form]'), function (f) {
      var body = { contractId: d.contract.id, versie: d.versie, eigenaarId: f.elements.eigenaarId.value, besluit: f.elements.besluit.value,
        notitie: f.elements.notitie.value, termijnOverschredenAkkoord: !!f.elements.termijnOverschredenAkkoord?.checked };
      if (f.elements.licentieProduct) body.licentieProduct = f.elements.licentieProduct.value;
      return { pad: '/contract/beheer/zet', body: body };
    }, function () { return C.api('/contract/beheer/beeld', { contractId: d.contract.id }).then(function (r) {
      if (!geldig() || !vak.isConnected) return;
      if (r.body.error) { K.meld(r.body.error); return; }
      toon(vak, r.body, geldig); K.meld('Contractbeheer opgeslagen.');
    }); }, geldig);
    var factuur = vak.querySelector('[data-contract-uitgave]');
    if (factuur) verbind(factuur, function (f) {
      return { pad: '/uitgave/maak', body: { contractId: d.contract.id, contractVersie: d.contract.voorwaardenVersie,
        begunstigde: d.contract.wederpartij, omschrijving: f.elements.omschrijving.value, factuur: f.elements.factuur.value,
        bedrag: Number(f.elements.bedrag.value), iban: f.elements.iban.value } };
    }, function (r) { factuur.querySelector('[data-contract-melding]').textContent = 'Uitgave ' + r.body.uitgave.id + ' ingediend. Afzonderlijke goedkeuring blijft nodig; er is niets betaald.'; }, geldig);
  }
  function verbind(form, invoer, klaar, geldig) {
    var idem = null;
    form.addEventListener('input', function () { idem = null; });
    form.addEventListener('submit', function (e) {
      e.preventDefault(); var knop = form.querySelector('button'), melding = form.querySelector('[data-contract-melding]');
      if (!geldig() || !form.isConnected || knop.disabled || !form.reportValidity()) return;
      var x = invoer(form); idem = idem || crypto.randomUUID(); x.body.idem = idem; knop.disabled = true;
      C.api(x.pad, x.body).then(function (r) {
        if (!geldig() || !form.isConnected) return;
        if (r.body.error) { melding.textContent = r.body.error; return; }
        return klaar(r);
      }).catch(function () { if (geldig() && form.isConnected) melding.textContent = 'Geen bevestiging ontvangen. Herhaal met dezelfde invoer of vernieuw het dossier.'; })
        .finally(function () { if (form.isConnected) knop.disabled = false; });
    });
  }
  window.RTGContractBeheer = { laad: laad };
})();
