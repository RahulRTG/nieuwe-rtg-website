/* Afgebakende opdracht naast het vrije coachgesprek, in dezelfde owner/bundel. */
  function coachDossier(opts, s, zelfdeProfiel) {
    var vak = document.createElement('details'); vak.id = 'coachDossier'; vak.className = 'ds-sectie ds-foundation-categorie';
    vak.innerHTML = '<summary>Gespreksdossier maken · zonder AI</summary>' +
      '<p>Orden je eigen waarnemingen en vragen. De inhoud wordt niet beoordeeld. Geen advies of urgentiebeoordeling; een bevoegde mens beoordeelt apart. Niets wordt automatisch bewaard of gedeeld.</p>' +
      '<p>Maximaal 10 regels per lijst en 300 tekens per regel. Deel alleen wat nodig is.</p>' +
      '<label class="ds-veld">Eigen waarnemingen (één per regel, verplicht)<textarea id="dossierWaarnemingen" class="ds-invoer" rows="3" maxlength="3009"></textarea></label>' +
      '<label class="ds-veld">Eigen vragen (één per regel, optioneel)<textarea id="dossierVragen" class="ds-invoer" rows="3" maxlength="3009"></textarea></label>' +
      '<label class="ds-veld">Zelf gekozen stap (optioneel)<input id="dossierStap" class="ds-invoer" maxlength="300"></label>' +
      '<button id="dossierMaak" class="ds-knop" type="button">Dossier ordenen</button>' +
      '<p id="dossierStatus" role="status" aria-live="polite"></p>' +
      '<div id="dossierUit" aria-label="Eigen gespreksdossier" data-user-content translate="no"></div>' +
      '<p>Een download kan persoonlijke informatie bevatten. Bewaar en deel die alleen bewust op een veilig toestel.</p>' +
      '<button id="dossierBewaar" class="ds-knop" type="button" disabled>Download mijn dossier (.txt)</button>';
    opts.chat.parentNode.insertBefore(vak, opts.chat);
    var waar = vak.querySelector('#dossierWaarnemingen'), vragen = vak.querySelector('#dossierVragen'), stap = vak.querySelector('#dossierStap');
    var maak = vak.querySelector('#dossierMaak'), bewaar = vak.querySelector('#dossierBewaar');
    var status = vak.querySelector('#dossierStatus'), uit = vak.querySelector('#dossierUit'), versie = 0, tekst = '';
    function ongeldig() { versie++; tekst = ''; uit.textContent = ''; bewaar.disabled = true; maak.disabled = !zelfdeProfiel(); }
    function profiel() {
      if (zelfdeProfiel()) return;
      ongeldig(); [waar, vragen, stap].forEach(function (el) { el.value = ''; el.disabled = true; });
      status.textContent = 'Je profiel is gewijzigd. Open deze ruimte opnieuw.';
    }
    vak.addEventListener('input', function () { ongeldig(); status.textContent = 'Invoer gewijzigd. Orden het dossier opnieuw.'; profiel(); });
    w.addEventListener('rtf-session-changed', profiel); w.addEventListener('storage', profiel);
    w.addEventListener('pageshow', profiel); w.addEventListener('focus', profiel);
    function regels(el) { return el.value.split(/\r?\n/).map(function (r) { return r.trim(); }).filter(Boolean); }
    maak.addEventListener('click', function () {
      if (!zelfdeProfiel()) { profiel(); return; }
      ongeldig(); var ronde = versie; maak.disabled = true; status.textContent = 'Je opgaven ordenen…';
      api('/hulp/ai', { code: s.code, token: s.token, kind: opts.kind, opdracht: 'gespreksdossier',
        waarnemingen: regels(waar), vragen: regels(vragen), eigenStap: stap.value })
        .then(function (d) {
          if (!zelfdeProfiel()) { profiel(); return; } if (ronde !== versie) return;
          if (!d || d.ai !== false || d.handmatig !== false || d.bron !== 'foundation-gespreksdossier-v1' || typeof d.text !== 'string' || !d.text) throw new Error('Geen geldig dossier ontvangen.');
          tekst = d.text;
          tekst.split('\n').forEach(function (regel) { var p = document.createElement('p'); p.textContent = regel; uit.appendChild(p); });
          bewaar.disabled = false; status.textContent = 'Dossier geordend. Alleen veldcontrole, geen inhoudelijke beoordeling.';
        }).catch(function (e) {
          if (!zelfdeProfiel()) { profiel(); return; } if (ronde !== versie) return;
          status.textContent = (e.message || 'Dat lukte niet.') + ' Je invoer blijft staan; probeer opnieuw.';
        }).finally(function () { if (ronde === versie) maak.disabled = !zelfdeProfiel(); });
    });
    bewaar.addEventListener('click', function () {
      if (!zelfdeProfiel()) { profiel(); return; } if (!tekst) return;
      var dossierDownload = document.createElement('a');
      dossierDownload.href = URL.createObjectURL(new Blob([tekst], { type: 'text/plain;charset=utf-8' }));
      dossierDownload.download = 'mijn-gespreksdossier.txt'; document.body.appendChild(dossierDownload); dossierDownload.click();
      setTimeout(function () { URL.revokeObjectURL(dossierDownload.href); dossierDownload.remove(); }, 1000);
    });
  }
