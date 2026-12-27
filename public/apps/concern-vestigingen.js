(function () {
  'use strict';
  function vak(vestigingen, zaken, esc) {
    return (vestigingen || []).filter(function (v) { return v.open; }).map(function (v) {
      return '<section class="vak" data-vestiging-beheer="' + esc(v.id) + '" data-profiel-versie="' + esc(v.bedrijfsprofiel.versie) + '">' +
        '<h3>Activiteiten bij ' + esc(v.naam) + '</h3><p class="stil">Koppelen wijst een bestaande zaak aan. Er worden geen klantgegevens gekopieerd of extra rechten verleend. Losmaken verwijdert alleen de koppeling; personeel en lopende verplichtingen vragen aparte beoordeling.</p>' +
        '<label class="veld">Bestaande zaak<select data-zaak-keuze><option value="">Kies uw zaak</option>' +
        (zaken || []).map(function (z) { return '<option value="' + esc(z.code) + '">' + esc(z.naam || z.code) + '</option>'; }).join('') +
        '</select></label><button class="knop" type="button" data-zaak-koppel>Deze zaak koppelen</button>' +
        (v.units || []).map(function (z) { return '<p>' + esc(z.naam || z.code) + ' <button class="knop" type="button" data-zaak-los="' + esc(z.code) + '">Koppeling losmaken</button></p>' +
          (z.vervallen ? '<p class="stil">' + esc(z.vervallen.uitleg) + ' ' + esc(z.vervallen.hoe) + '</p>' : ''); }).join('') +
        '<div data-zaak-bevestiging role="status" aria-live="polite"></div></section>';
    }).join('');
  }
  function knopen(h) {
    document.querySelectorAll('[data-vestiging-beheer]').forEach(function (root) {
      var paneel = root.querySelector('[data-zaak-bevestiging]'), keuze = root.querySelector('[data-zaak-keuze]');
      var versie = root.getAttribute('data-profiel-versie'), vestiging = root.getAttribute('data-vestiging-beheer');
      var token = localStorage.getItem('rtg_member_token'), bezig = false, ronde = 0;
      keuze.addEventListener('change', function () { ++ronde; paneel.replaceChildren(); });
      async function voorstel(code, los) {
        if (bezig) return;
        if (!code) { h.meld('Kies eerst een bestaande zaak waarvan u beheerder bent.'); return; }
        var generatie = ++ronde, p;
        function actueel() { return generatie === ronde && root.isConnected && token === localStorage.getItem('rtg_member_token'); }
        paneel.textContent = 'Gevolgen vergelijken…';
        try {
          p = await h.api('vestiging/zaakvoorstel', { vestiging: vestiging, code: code,
            actie: los ? 'losmaken' : 'koppelen', profielVersie: versie });
        } catch (fout) {
          if (actueel()) paneel.textContent = fout.message + ' Vernieuw de vestigingen en probeer opnieuw.';
          return;
        }
        if (!actueel()) return;
        paneel.innerHTML = '<p>' + (los ? 'Alleen de koppeling losmaken? De zaak en haar gegevens blijven bestaan.' : 'Deze bestaande zaak aan deze vestiging koppelen?') +
          '</p><button class="knop" type="button" data-zaak-bevestig>Bevestigen</button> <button class="knop" type="button" data-zaak-annuleer>Annuleren</button>';
        var impact = document.createElement('p'); impact.setAttribute('data-zaak-impact', '');
        var d = p.verschil;
        impact.textContent = 'Activiteiten erbij: ' + (d.activiteitenToegevoegd.map(function (a) { return a.label; }).join(', ') || 'geen') +
          '. Activiteiten eraf: ' + (d.activiteitenVerwijderd.map(function (a) { return a.label; }).join(', ') || 'geen') +
          '. Mogelijke functies: ' + d.capabilitiesToegevoegd.length + ' erbij, ' + d.capabilitiesVerwijderd.length + ' eraf. Geen extra toegangsrechten.';
        paneel.prepend(impact);
        var grens = document.createElement('p');
        grens.textContent = 'Apart te beoordelen: ' + p.nietBeoordeeld.join(', ') + '.'; paneel.prepend(grens);
        paneel.querySelector('[data-zaak-annuleer]').addEventListener('click', function () { ++ronde; paneel.replaceChildren(); });
        paneel.querySelector('[data-zaak-bevestig]').addEventListener('click', async function (e) {
          if (bezig || !root.isConnected || token !== localStorage.getItem('rtg_member_token')) return;
          bezig = true; e.target.disabled = true;
          try {
            await h.api(los ? 'vestiging/zaaklos' : 'vestiging/zaak', { vestiging: vestiging, code: code,
              profielVersie: versie, voorstelVersie: p.voorstel.versie });
            if (!root.isConnected || token !== localStorage.getItem('rtg_member_token')) return;
            h.meld(los ? 'Koppeling losgemaakt. De zaak blijft bestaan.' : 'Zaak gekoppeld.');
            await h.herlaad();
          } catch (fout) {
            if (root.isConnected && token === localStorage.getItem('rtg_member_token')) {
              paneel.textContent = fout.message + ' Vernieuw de vestigingen voordat u opnieuw probeert.';
              // Geen automatisch herhalen bij een onzekere uitkomst.
              var ververs = document.createElement('button'); ververs.className = 'knop'; ververs.type = 'button';
              ververs.textContent = 'Vestigingen vernieuwen';
              ververs.addEventListener('click', function () { h.herlaad().catch(function (err) { h.meld(err.message); }); });
              paneel.append(ververs);
            }
          }
        });
      }
      root.querySelector('[data-zaak-koppel]').addEventListener('click', function () { voorstel(keuze.value, false); });
      root.querySelectorAll('[data-zaak-los]').forEach(function (b) {
        b.addEventListener('click', function () { voorstel(b.getAttribute('data-zaak-los'), true); });
      });
    });
  }
  window.ConcernVestigingen = { vak: vak, knopen: knopen };
})();
