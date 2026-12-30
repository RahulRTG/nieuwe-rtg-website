/* Het gekozen Servicegesprek blijft in de bestaande gids en bij de ledenbron.
   Rauw vervolg van basis-02b; geen eigen opslag of tweede zaakschrijver. */
    function zaakGesprek(blok, id) {
      var gesprek = el('section', 'bss-zaak'); gesprek.dataset.serviceGesprek = id;
      gesprek.setAttribute('aria-label', 'Gesprek over deze zaak');
      gesprek.appendChild(el('h3', null, 'Uw gesprek'));
      var lijst = el('div'), melding = el('p'), formulier = el('div');
      melding.setAttribute('role', 'status');
      var veld = el('textarea', 'bss-veld'); veld.rows = 3; veld.maxLength = 4000;
      veld.setAttribute('aria-label', 'Uw reactie op deze zaak');
      veld.placeholder = 'Schrijf uw reactie op deze zaak.';
      var bezig = false, beschikbaar = false, lezing = 0;
      function actueel() { return hulpActueel(blok) && gesprek.isConnected; }
      function bediening() { stuur.disabled = bezig || !beschikbaar; }
      var stuur = knop('bss-ja', 'Reactie versturen', function () {
        if (!actueel() || bezig || !beschikbaar) return;
        var invoer = veld.value, tekst = invoer.trim();
        if (tekst.length < 2) { melding.textContent = 'Schrijf uw reactie voordat u verstuurt.'; veld.focus(); return; }
        bezig = true; bediening(); melding.textContent = 'Reactie wordt verstuurd…';
        svc('/api/service/bericht', { id: id, tekst: tekst }, blok).then(function (r) {
          if (!actueel()) return;
          if (!r.zaak || r.zaak.id !== id) throw new Error('andere zaak');
          if (veld.value === invoer) veld.value = '';
          melding.textContent = 'Reactie ontvangen.';
          return laad();
        }).catch(function () {
          if (actueel()) melding.textContent = 'Geen bevestiging ontvangen. Controleer het gesprek voordat u opnieuw verstuurt.';
        }).finally(function () { bezig = false; if (actueel()) bediening(); });
      });
      formulier.appendChild(veld); formulier.appendChild(stuur); formulier.hidden = true;
      gesprek.appendChild(lijst);
      gesprek.appendChild(knop(null, 'Gesprek verversen', laad));
      gesprek.appendChild(formulier); gesprek.appendChild(melding); blok.appendChild(gesprek);
      function laad() {
        var beurt = ++lezing; beschikbaar = false; bediening();
        lijst.textContent = 'Gesprek ophalen…';
        return svc('/api/service/zaak', { id: id }, blok).then(function (r) {
          if (!actueel() || beurt !== lezing) return;
          var zaak = r.zaak;
          if (r.ok !== true || !zaak || zaak.id !== id || !Array.isArray(zaak.tijdlijn) || typeof zaak.stand !== 'string')
            throw new Error('geen geldig gesprek');
          var berichten = zaak.tijdlijn.filter(function (regel) { return regel.wat === 'bericht' && typeof regel.tekst === 'string'; });
          lijst.textContent = '';
          berichten.forEach(function (regel) {
            var rij = el('div');
            rij.appendChild(el('b', null, ({ melder: 'U', mens: 'Medewerker', ai: 'Rahul AI', systeem: 'RTG' })[regel.van] || 'RTG'));
            rij.appendChild(el('p', null, regel.tekst)); lijst.appendChild(rij);
          });
          if (!berichten.length) lijst.appendChild(el('p', null, 'Nog geen berichten in deze zaak.'));
          beschikbaar = zaak.stand !== 'gesloten' && zaak.stand !== 'opgelost';
          formulier.hidden = false; bediening();
          if (!beschikbaar) melding.textContent = 'Deze zaak is afgerond.';
        }).catch(function () {
          if (!actueel() || beurt !== lezing) return;
          lijst.textContent = 'Het gesprek is nu niet beschikbaar. Probeer opnieuw.';
          beschikbaar = false; bediening();
        });
      }
      laad();
    }

    window.RTGGids = { open: openGids, sluit: sluit };
    document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') sluit(); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
