/* Het gekozen Servicegesprek blijft in de bestaande gids en bij de ledenbron.
   Rauw vervolg van basis-02b; geen eigen opslag of tweede zaakschrijver. */
    function afgerond(z) { return z.stand === 'opgelost' || z.stand === 'gesloten'; }

    /* DE EIGEN ZAKEN, MET EEN WEG NAAR HET GESPREK. Elke rij is een knop: tot
       hiertoe stond er alleen een nummer, en dan kon een lid het antwoord van RTG
       nergens lezen. Afgeronde zaken staan achter "Alle zaken": opgelost is geen
       einde als het lid het er niet mee eens is. Geeft terug wat er nog loopt. */
    function zaakRijen(blok, zaken) {
      var lopend = zaken.filter(function (z) { return !afgerond(z); });
      function rij(z) {
        var r = el('div', 'bss-zaak');
        r.appendChild(el('i', null, z.id + ' / ' + z.standNaam));
        r.appendChild(el('p', null, z.titel));
        if (!blok._zaak) r.appendChild(knop(null, 'Gesprek openen', function () { openGids({ zaak: z.id }); }));
        return r;
      }
      if (blok._zaak) {
        var mijne = zaken.filter(function (z) { return z.id === blok._zaak; });
        mijne.slice(0, 1).forEach(function (z) { blok.appendChild(rij(z)); });
        if (mijne.length) zaakGesprek(blok, blok._zaak);
        else blok.appendChild(el('p', null, 'Deze zaak is niet beschikbaar.'));
        return lopend.filter(function (z) { return z.id === blok._zaak; });
      }
      var eerst = lopend.slice(0, 3), rest = zaken.filter(function (z) { return eerst.indexOf(z) < 0; });
      eerst.forEach(function (z) { blok.appendChild(rij(z)); });
      if (rest.length) {
        var meer = knop(null, 'Alle zaken (' + zaken.length + ')', function () {
          rest.forEach(function (z) { blok.insertBefore(rij(z), meer); });
          meer.remove();
        });
        blok.appendChild(meer);
      }
      return lopend;
    }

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
          // ook na het einde: de reactie komt terug in de rij van het kantoor (kern/service/zaak.js)
          beschikbaar = true;
          formulier.hidden = false; bediening();
          if (afgerond(zaak)) melding.textContent = 'Deze zaak is afgerond. Klopt dat niet, schrijf het hier. Een medewerker leest het.';
        }).catch(function () {
          if (!actueel() || beurt !== lezing) return;
          lijst.textContent = 'Het gesprek is nu niet beschikbaar. Probeer opnieuw.';
          beschikbaar = false; bediening();
        });
      }
      laad();
    }

    window.RTGGids = { open: openGids, sluit: sluit };
    /* Een melding over een hulpvraag wijst naar `#hulp=<zaak>` (server/lib/meldingsdoel.js). */
    function uitAdres() {
      var b = /^#bezwaar=([a-z]+)\.([A-Za-z0-9_%-]{1,60})$/.exec(location.hash);
      if (b && tok()) { sluit(); besluitGids(b[1], decodeURIComponent(b[2])); return; }
      var m = /^#hulp=([A-Za-z0-9-]{4,40})$/.exec(location.hash);
      if (!m || !tok()) return;
      try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* dan blijft het adres staan */ }
      openGids({ zaak: m[1].toUpperCase() });
    }
    window.addEventListener('hashchange', uitAdres);
    // pas als de pagina staat: de wereldschil verhuist bij het opbouwen alles wat dan al in de body hangt
    if (document.readyState === 'complete') uitAdres(); else window.addEventListener('load', uitAdres);
    document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') sluit(); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
